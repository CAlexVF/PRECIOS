import type { Factura, Renglon } from "./tipos";

/**
 * Correcciones que Alex guarda por producto.
 * Se reutilizan en facturas futuras y mandan sobre la sugerencia automatica.
 */
export interface AprendidoProducto {
  /** Ultima descripcion confirmada por Alex. */
  descripcion?: string;
  /** Ultima unidad confirmada por Alex. */
  unidad?: string;
  /** Piezas por caja confirmadas por Alex. */
  piezas_por_caja?: number;
  /** Ultima tasa de IVA confirmada por Alex (16 o 0). */
  tasa_iva?: number;
  /** Agregado fijo en pesos al precio de venta de este producto (0 = sin agregado). */
  agregado_fijo?: number;
}

/** Mapa de productos aprendidos. La llave es el codigo o la descripcion normalizada. */
export type Aprendizaje = Record<string, AprendidoProducto>;

export const REGLA_APRENDIDA = "aprendido de factura anterior";

function normalizar(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/\s+/g, " ")
    .trim();
}

/** Llave del producto: su codigo si existe; si no, la descripcion normalizada. */
export function claveProducto(r: Pick<Renglon, "codigo" | "descripcion">): string {
  const codigo = (r.codigo ?? "").trim();
  if (codigo) return `C:${codigo}`;
  const desc = normalizar(r.descripcion ?? "");
  return desc ? `D:${desc}` : "";
}

function buscar(mapa: Aprendizaje, r: Pick<Renglon, "codigo" | "descripcion">): AprendidoProducto | undefined {
  const k = claveProducto(r);
  if (k && mapa[k]) return mapa[k];
  const desc = normalizar(r.descripcion ?? "");
  return desc ? mapa[`D:${desc}`] : undefined;
}

/**
 * Aplica lo aprendido a la factura extraida.
 * Manda sobre la regla automatica (local y Gemini).
 */
export function aplicarAprendizaje(factura: Factura, mapa: Aprendizaje): Factura {
  if (!mapa || Object.keys(mapa).length === 0) return factura;
  const renglones = factura.renglones.map((r) => {
    const a = buscar(mapa, r);
    if (!a) return r;
    const nuevo: Renglon = { ...r };
    if (a.descripcion) nuevo.descripcion = a.descripcion;
    if (a.unidad) nuevo.unidad = a.unidad;
    if (typeof a.piezas_por_caja === "number" && a.piezas_por_caja > 0) {
      nuevo.piezas_por_caja = a.piezas_por_caja;
      nuevo.piezas_regla = REGLA_APRENDIDA;
      nuevo.piezas_dudoso = undefined;
      if (nuevo.confianza === "baja" && r.piezas_dudoso) nuevo.confianza = "media";
    }
    if (a.tasa_iva === 16 || a.tasa_iva === 0) nuevo.tasa_iva = a.tasa_iva;
    if (typeof a.agregado_fijo === "number" && Number.isFinite(a.agregado_fijo) && a.agregado_fijo >= 0) {
      nuevo.agregado_fijo = Math.round(a.agregado_fijo * 100) / 100;
    }
    return nuevo;
  });
  return { ...factura, renglones };
}

/**
 * Guarda en el mapa los campos que Alex cambio en un renglon.
 * No borra lo aprendido antes del mismo producto.
 */
export function aprenderCambios(mapa: Aprendizaje, antes: Renglon, despues: Renglon): Aprendizaje {
  const clave = claveProducto(despues) || claveProducto(antes);
  if (!clave) return mapa;
  const cambios: AprendidoProducto = {};
  if (despues.descripcion !== antes.descripcion && despues.descripcion.trim()) {
    cambios.descripcion = despues.descripcion.trim();
  }
  if (despues.unidad !== antes.unidad && despues.unidad.trim()) {
    cambios.unidad = despues.unidad.trim();
  }
  // Guarda si Alex cambia las piezas o si confirma las que estaban por confirmar.
  if (
    (despues.piezas_por_caja !== antes.piezas_por_caja || (antes.piezas_dudoso && !despues.piezas_dudoso)) &&
    despues.piezas_por_caja > 0
  ) {
    cambios.piezas_por_caja = Math.round(despues.piezas_por_caja);
  }
  if (despues.tasa_iva !== antes.tasa_iva) {
    cambios.tasa_iva = despues.tasa_iva;
  }
  const agregadoAntes = antes.agregado_fijo ?? 0;
  const agregadoDespues = despues.agregado_fijo ?? 0;
  if (agregadoDespues !== agregadoAntes && Number.isFinite(agregadoDespues) && agregadoDespues >= 0) {
    cambios.agregado_fijo = Math.round(agregadoDespues * 100) / 100;
  }
  if (Object.keys(cambios).length === 0) return mapa;
  const previo = mapa[clave] ?? {};
  const actualizado: AprendidoProducto = { ...previo, ...cambios };
  // Si la descripcion ya no tiene patron, se pierde el codigo viejo: guardar tambien por descripcion.
  return { ...mapa, [clave]: actualizado };
}
