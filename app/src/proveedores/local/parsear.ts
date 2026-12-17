import { piezasPorDescripcion } from "../../dominio/piezas";
import type { Factura, Renglon, Totales } from "../../dominio/tipos";

export interface LineaOcr {
  texto: string;
  /** Coordenadas en pixeles de la foto. */
  x: number;
  y: number;
  ancho: number;
  alto: number;
}

export interface ResultadoParser {
  factura: Factura;
  avisos: string[];
}

const RE_CODIGO = /^\d{6}$/;
const RE_UNIDAD = /^[A-Z0-9]{3}-[A-Za-z]+$/;
const RE_UNIDAD_TEXTO = /([A-Z0-9]{3})\s*-\s*([A-Za-zÁÉÍÓÚÑáéíóúñ]+)(?:\s+([a-záéíóúñ]+))?/;
const RE_FECHA = /(\d{1,2}[\/-]\d{1,2}[\/-]\d{2,4})(?:\s+\d{1,2}:\d{2}(?::\d{2})?)?/;
const PALABRAS_ENCABEZADO = [
  "CODIGO", "DESCRIPCION", "PROD", "CANT", "PRECIO", "UNITARIO", "IMPORTE", "DESCUENTO",
  "SUBTOTAL", "IVA", "TOTAL", "TASA", "UNIDAD", "FOLIO", "FECHA", "RFC", "CLIENTE",
  "CANTIDAD", "PAGINA", "TELEFONO", "SELLO", "UUID", "CADENA", "REGIMEN", "ARTICULOS",
];

interface Cifras {
  cant: number;
  precio_unitario: number;
  importe: number;
  descuento: number;
  subtotal: number;
  iva: number;
  total: number;
}

interface LineaNumerica {
  linea: LineaOcr;
  codigo: string;
  unidad: string;
  decimales: number[];
}

function norm(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase();
}

function tokens(texto: string): string[] {
  return texto.trim().split(/\s+/).filter(Boolean);
}

function limpiarNumero(t: string): number | null {
  const s = t.replace(/^\$/, "").replace(/,/g, "");
  if (!/^\d+(?:\.\d{1,2})?$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

function r2(x: number): number {
  return Math.round((x + Number.EPSILON) * 100) / 100;
}

function detectarNumerica(l: LineaOcr): LineaNumerica | null {
  const tk = tokens(l.texto);
  if (tk.length < 6) return null;
  const idxCodigo = tk.findIndex((t) => RE_CODIGO.test(t));
  if (idxCodigo < 0 || idxCodigo > 3) return null;

  let unidad = "";
  for (let i = 0; i < tk.length; i++) {
    const t = tk[i].replace(/[,;]+$/, "");
    if (RE_UNIDAD.test(t)) {
      unidad = t;
      const sig = tk[i + 1];
      if (sig && /^[a-záéíóúñ]+$/.test(sig)) unidad += " " + sig;
      break;
    }
  }
  if (!unidad) {
    const m = RE_UNIDAD_TEXTO.exec(l.texto);
    if (m) unidad = `${m[1]}-${m[2]}${m[3] ? " " + m[3] : ""}`;
  }
  if (!unidad) return null;

  const decimales: number[] = [];
  for (const t of tk) {
    if (!t.includes(".")) continue;
    const n = limpiarNumero(t);
    if (n !== null) decimales.push(n);
  }
  if (decimales.length < 5) return null;
  return { linea: l, codigo: tk[idxCodigo], unidad, decimales };
}

function asignarCifras(decimales: number[]): Cifras | null {
  const d = decimales.slice();
  if (d.length === 8) {
    // Puede venir la tasa impresa como decimal (16.00 o 0.00) antes del TOTAL.
    if (d[5] === 0 || d[5] === 16) d.splice(5, 1);
    else if (d[6] === 0 || d[6] === 16) d.splice(6, 1);
  }
  if (d.length === 7) {
    return {
      cant: d[0], precio_unitario: d[1], importe: d[2], descuento: d[3],
      subtotal: d[4], iva: d[5], total: d[6],
    };
  }
  if (d.length === 6) {
    return {
      cant: d[0], precio_unitario: d[1], importe: d[2], descuento: 0,
      subtotal: d[3], iva: d[4], total: d[5],
    };
  }
  if (d.length === 5) {
    return {
      cant: d[0], precio_unitario: d[1], importe: d[2], descuento: 0,
      subtotal: d[2], iva: d[3], total: d[4],
    };
  }
  return null;
}

function esEncabezado(texto: string): boolean {
  const n = norm(texto);
  return PALABRAS_ENCABEZADO.some((p) => new RegExp(`\\b${p}\\b`).test(n));
}

function tieneLetras(texto: string): boolean {
  return /[A-Za-zÁÉÍÓÚÑáéíóúñ]{4,}/.test(texto) && !/^\s*\(?\d+\)?\s*$/.test(texto);
}

function extraerTotales(lineas: LineaOcr[]): { totales: Partial<Totales>; avisos: string[] } {
  const totales: Partial<Totales> = {};
  const avisos: string[] = [];
  for (const l of lineas) {
    const t = norm(l.texto);
    const nums: number[] = [];
    for (const tk of tokens(l.texto)) {
      if (tk.includes(".") || tk.includes(",")) {
        const n = limpiarNumero(tk);
        if (n !== null) nums.push(n);
      }
    }
    if (nums.length === 0) continue;
    const ultimo = nums[nums.length - 1];
    if (/\bSUBTOTAL\b/.test(t)) {
      totales.subtotal = ultimo;
    } else if (/\bTOTAL\b/.test(t)) {
      totales.total = ultimo;
    } else if (/\bIVA\b/.test(t)) {
      totales.iva = ultimo;
    } else if (/\bCANTIDAD\b/.test(t) || /\bARTICULOS\b/.test(t)) {
      totales.cantidad = ultimo;
    }
  }
  return { totales, avisos };
}

function extraerEncabezado(lineas: LineaOcr[]): { proveedor: string; fecha: string; folio: string } {
  let proveedor = "";
  let fecha = "";
  let folio = "";
  for (const l of lineas) {
    const t = l.texto.trim();
    const n = norm(t);
    if (!fecha) {
      const m = RE_FECHA.exec(t);
      if (m) fecha = m[1];
    }
    if (!folio) {
      const m = /FOLIO[^0-9A-Z]{0,6}([A-Za-z0-9-]{3,})/i.exec(t);
      if (m) folio = m[1];
    }
    if (!proveedor && tieneLetras(t) && !esEncabezado(t) && !/RFC|FACTURA|REGIMEN|DOMICILIO|CLIENTE/i.test(n) && t.length >= 6) {
      if (!/\b\d{6}\b/.test(t)) proveedor = t;
    }
  }
  return { proveedor: proveedor || "Proveedor no identificado", fecha, folio };
}

function describirErrorRenglon(codigo: string): string {
  return `Renglon ${codigo}: las cifras no cuadran, revisar`;
}

/**
 * Convierte las lineas de OCR (con coordenadas) en una Factura.
 * No adivina: lo que no cuadra se reporta en avisos.
 */
export function parsearFactura(lineasEntrada: LineaOcr[]): ResultadoParser {
  const avisos: string[] = [];
  const lineas = lineasEntrada
    .filter((l) => l.texto && l.texto.trim().length > 0)
    .slice()
    .sort((a, b) => a.y - b.y || a.x - b.x);

  const numericas: LineaNumerica[] = [];
  for (const l of lineas) {
    const n = detectarNumerica(l);
    if (n) numericas.push(n);
  }
  numericas.sort((a, b) => a.linea.y - b.linea.y);

  if (numericas.length === 0) {
    avisos.push("No encontre renglones numericos en la foto. Toma otra foto mas derecha y con mas luz.");
  }

  const usadas = new Set<number>();
  const renglones: Renglon[] = [];
  numericas.forEach((num, i) => {
    const alto = Math.max(8, num.linea.alto || 16);
    const maxGap = Math.max(50, alto * 3.5);
    let mejor = -1;
    let mejorY = -Infinity;
    lineas.forEach((l, idx) => {
      if (usadas.has(idx)) return;
      if (l === num.linea) return;
      if (detectarNumerica(l)) return;
      if (!tieneLetras(l.texto) || esEncabezado(l.texto)) return;
      const finL = l.y + (l.alto || alto);
      const gap = num.linea.y - finL;
      if (gap < -alto || gap > maxGap) return;
      const dx = Math.abs(l.x - num.linea.x);
      if (dx > Math.max(350, alto * 16)) return;
      if (l.y > mejorY) {
        mejor = idx;
        mejorY = l.y;
      }
    });
    let descripcion = "";
    if (mejor >= 0) {
      usadas.add(mejor);
      descripcion = lineas[mejor].texto.trim().replace(/^\(\d+\)\s*/, "").trim();
    } else {
      avisos.push(`Renglon ${num.codigo}: no encontre su descripcion`);
    }

    const cifras = asignarCifras(num.decimales);
    let r: Renglon;
    if (!cifras) {
      avisos.push(describirErrorRenglon(num.codigo));
      r = {
        n: i + 1, codigo: num.codigo, descripcion, unidad: num.unidad,
        cant: 0, precio_unitario: 0, importe: 0, descuento: 0, subtotal: 0,
        tasa_iva: 0, iva: 0, total: 0,
        piezas_por_caja: 1, piezas_regla: "sin patron", piezas_dudoso: true,
        agregado_fijo: 0,
        confianza: "baja",
      };
    } else {
      const tasa = cifras.iva > 0.005 ? 16 : 0;
      const piezas = piezasPorDescripcion(descripcion, num.unidad);
      r = {
        n: i + 1,
        codigo: num.codigo,
        descripcion,
        unidad: num.unidad,
        cant: cifras.cant,
        precio_unitario: cifras.precio_unitario,
        importe: cifras.importe,
        descuento: cifras.descuento,
        subtotal: cifras.subtotal,
        tasa_iva: tasa,
        iva: cifras.iva,
        total: cifras.total,
        piezas_por_caja: piezas.piezas,
        piezas_regla: piezas.regla,
        piezas_dudoso: piezas.dudoso || undefined,
        agregado_fijo: 0,
        confianza: "media",
      };
      const dImporte = Math.abs(r2(r.cant * r.precio_unitario) - r.importe);
      const dTotal = Math.abs(r2(r.subtotal + r.iva) - r.total);
      if (dImporte > 0.02 || dTotal > 0.02) {
        avisos.push(describirErrorRenglon(num.codigo));
        r.confianza = "baja";
      }
    }
    renglones.push(r);
  });

  const enc = extraerEncabezado(lineas);
  const ext = extraerTotales(lineas);
  const sumaSubtotal = r2(renglones.reduce((s, r) => s + r.subtotal, 0));
  const sumaIva = r2(renglones.reduce((s, r) => s + r.iva, 0));
  const sumaTotal = r2(renglones.reduce((s, r) => s + r.total, 0));
  const sumaCant = r2(renglones.reduce((s, r) => s + r.cant, 0));
  const totales: Totales = {
    subtotal: ext.totales.subtotal ?? sumaSubtotal,
    iva: ext.totales.iva ?? sumaIva,
    total: ext.totales.total ?? sumaTotal,
    cantidad: ext.totales.cantidad ?? sumaCant,
  };
  if (ext.totales.subtotal === undefined || ext.totales.iva === undefined || ext.totales.total === undefined) {
    avisos.push("No encontre todos los totales impresos; use la suma de renglones.");
  }

  const factura: Factura = {
    proveedor: enc.proveedor,
    fecha: enc.fecha,
    folio: enc.folio,
    totales,
    renglones,
  };
  return { factura, avisos };
}
