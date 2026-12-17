import { aplicarAprendizaje, type Aprendizaje } from "../dominio/aprendizaje";
import { piezasPorDescripcion } from "../dominio/piezas";
import type { Factura, FotoFactura, Renglon, ResultadoExtraccion } from "../dominio/tipos";

import { ErrorExtraccion, type EstadoProveedor, type ProveedorExtraccion } from "./tipos";

export const MODELO_PRINCIPAL = "gemini-3.5-flash-lite";
export const MODELO_RESPALDO = "gemini-3.8-flash";
const API = "https://generativelanguage.googleapis.com/v1beta";

export const ESPERAS_PRINCIPAL_MS = [0, 4000, 8000, 16000, 24000];
export const ESPERAS_RESPALDO_MS = [0, 6000];

export const ESQUEMA = {
  type: "OBJECT",
  properties: {
    proveedor: { type: "STRING" },
    fecha: { type: "STRING" },
    folio: { type: "STRING" },
    totales: {
      type: "OBJECT",
      properties: {
        subtotal: { type: "NUMBER" },
        iva: { type: "NUMBER" },
        total: { type: "NUMBER" },
        cantidad: { type: "NUMBER" },
      },
      required: ["subtotal", "iva", "total", "cantidad"],
    },
    renglones: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          codigo: { type: "STRING" },
          descripcion: { type: "STRING" },
          unidad: { type: "STRING" },
          cant: { type: "NUMBER" },
          precio_unitario: { type: "NUMBER" },
          importe: { type: "NUMBER" },
          descuento: { type: "NUMBER" },
          subtotal: { type: "NUMBER" },
          tasa_iva: { type: "NUMBER" },
          iva: { type: "NUMBER" },
          total: { type: "NUMBER" },
          piezas_por_caja: { type: "INTEGER" },
          piezas_regla: { type: "STRING" },
          confianza: { type: "STRING" },
          nota: { type: "STRING" },
        },
        required: [
          "codigo", "descripcion", "unidad", "cant", "precio_unitario",
          "importe", "descuento", "subtotal", "tasa_iva", "iva", "total",
          "piezas_por_caja", "piezas_regla", "confianza",
        ],
      },
    },
  },
  required: ["proveedor", "fecha", "folio", "totales", "renglones"],
};

export const PROMPT = `Extrae los datos de esta factura impresa de un proveedor mayorista mexicano.
Devuelve SOLO el JSON que cumple el esquema.

Reglas:
1. Cada producto impreso ocupa dos lineas: (a) la descripcion, que puede empezar con un prefijo como "(101)", y (b) una linea con Codigo, Prod. Serv, Unidad (XBX-Caja, XPK-Paquete, H87-Pieza, C62-Uno, XSA-Saco, A75-Tonelada de carga, MLT-Mililitro, XYK-Empaque...), Cant., P.Unitario, Importe, Descuento, Subtotal, Tasa 002 (IVA), IVA y TOTAL.
2. Devuelve un objeto por cada producto. No juntes ni dividas renglones. No inventes productos. Si recibes varias fotos, son partes de la misma factura: junta todos los renglones sin repetir.
3. Quita el prefijo "(101)" de la descripcion. Conserva el resto del texto tal como esta impreso, en mayusculas.
4. Copia los numeros exactamente como estan impresos. Revisa bien digitos que se confunden (3/8, 6/8, 5/6, 1/7, 0/8) y el punto decimal. Usa punto decimal.
5. IGNORA por completo: anotaciones escritas a mano con pluma o lapiz (numeros, palomas, firmas en los margenes o encima de las lineas), sellos digitales, cadena original, codigos QR, UUID, folios electronicos y textos legales. Esos numeros a mano NO son cantidades ni precios.
6. Unidad: copia la clave y el nombre tal como aparecen (ejemplo: "XBX-Caja", "XPK-Paquete", "H87-Pieza").
7. piezas_por_caja: es la cantidad de unidades que la tienda vende por cada unidad del ticket (columna Und). La tienda vende asi:
   - Charolas y platos Jaguar (descripcion "A/B UD", unidad XPK-Paquete): se vende por paquete de B platos. piezas_por_caja = A (ejemplo "10/50 UD" = 10 paquetes de 50 platos; "20/25 UD" = 20 paquetes de 25 platos).
   - Cafe Nescafe (descripcion "A/B UD", unidad H87-Pieza): se vende por sobre. piezas_por_caja = A x B (ejemplo "6/16 UD" = 6 cajitas de 16 sobres = 96 sobres).
   - Panales (descripcion "A/B UD", unidad XBX-Caja): se vende por paquete. piezas_por_caja = A (ejemplo "4/44 UD" = 4 paquetes de 44 panales).
   - Papel higienico (descripcion "A/B UD", unidad XBX-Caja): se vende por subpaquete de 6 rollos. piezas_por_caja = A (ejemplo "8/6 UD" = 8 subpaquetes de 6 rollos).
   - Jabon (descripcion "A/B PZ", unidad XBX-Caja): se vende por pieza individual. piezas_por_caja = A x B (ejemplo "8/8 PZ" = 64 piezas).
   - Demas productos:
     - Si aparece "N/TAMANO" con unidad de peso o volumen (GR, G, KG, ML, LT): piezas_por_caja = N.
     - Si aparece "1/10 UD" (por ejemplo "20S 1/10 UD"): piezas_por_caja = 10.
     - Si aparece otro "A/B UD", "A/B PZ" o solo "A/B" que no este en la lista de arriba: es un producto nuevo sin patron reconocido. NO multipliques A x B. Asume que se vende por paquete o unidad de venta: piezas_por_caja = A (ejemplo "12/80" = 12 paquetes por caja), piezas_regla = "patron A/B no reconocido; se asume A paquetes por caja, revisar" y confianza "media". Explica en nota que las piezas estan por confirmar.
     - Si no hay patron: piezas_por_caja = 1 y piezas_regla = "sin patron".
   - Si hay varios patrones, usa el ultimo que aplique. Explica la regla en piezas_regla (texto corto, ejemplo "a/tamano = a piezas (24)" o "charola a/b = a paquetes (10)").
8. confianza: "alta" si todos los datos del renglon se leen claros; "media" si hay duda en digitos o en piezas; "baja" si un dato no se puede leer con seguridad. Si dudas de las piezas, explica en nota.
9. tasa_iva: numero 16 o 0. NUNCA escribas 0.16 ni fracciones: el IVA se imprime como porcentaje (16 o 0).
10. totales: copia los totales impresos al pie de la tabla (subtotal, IVA trasladado, total y cantidad total). Si la factura imprime dos subtotales, usa el SEGUNDO (el que va despues del descuento), no el primero.
11. proveedor: razon social o nombre comercial del emisor (arriba de la factura). fecha: fecha y hora impresa en formato ISO si se puede; si no, tal cual. folio: folio o numero de control impreso.
`;

interface UsoGemini {
  promptTokenCount?: number;
  candidatesTokenCount?: number;
}

interface OpcionesGemini {
  apiKey: string;
  modeloPrincipal?: string;
  modeloRespaldo?: string;
  fetchImpl?: typeof fetch;
  dormir?: (ms: number) => Promise<void>;
  /** Correcciones guardadas por producto; mandan sobre la regla automatica. */
  aprendizaje?: Aprendizaje;
}

class ErrorHttp extends Error {
  constructor(public status: number, public detalle: string) {
    super(`HTTP ${status}: ${detalle}`);
    this.name = "ErrorHttp";
  }
}

function esReintentable(status: number): boolean {
  return status === 429 || status === 500 || status === 502 || status === 503 || status === 504;
}

function num(v: unknown, porOmision = 0): number {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : porOmision;
}

function texto(v: unknown): string {
  return typeof v === "string" ? v : v === undefined || v === null ? "" : String(v);
}

export function normalizarFactura(datos: unknown): Factura {
  const d = (datos ?? {}) as Record<string, unknown>;
  const t = (d.totales ?? {}) as Record<string, unknown>;
  const crudos = Array.isArray(d.renglones) ? d.renglones : [];
  const renglones: Renglon[] = crudos.map((x) => {
    const r = (x ?? {}) as Record<string, unknown>;
    const descripcion = texto(r.descripcion);
    const unidad = texto(r.unidad);
    let piezas = Math.round(num(r.piezas_por_caja, 0));
    let regla = texto(r.piezas_regla);
    let dudoso = texto(r.confianza).toLowerCase() === "media" || texto(r.confianza).toLowerCase() === "baja";
    let nota = texto(r.nota);
    // Las reglas de piezas de la tienda son deterministas: mandan sobre el modelo.
    const reglaApp = piezasPorDescripcion(descripcion, unidad);
    if (!reglaApp.dudoso) {
      if (piezas !== reglaApp.piezas && piezas > 0) {
        nota = nota || `Piezas recalculadas con la regla de la tienda (el modelo dio ${piezas}).`;
      }
      piezas = reglaApp.piezas;
      regla = reglaApp.regla;
      dudoso = false;
    } else {
      // Producto nuevo sin patron reconocido: se usa la regla de la app (A paquetes
      // por caja, o 1 si no hay patron), aunque el modelo haya adivinado otra cosa.
      if (piezas !== reglaApp.piezas && piezas > 0) {
        nota = nota || `El modelo dio ${piezas} piezas; se asume ${reglaApp.piezas} hasta confirmarlo.`;
      }
      piezas = reglaApp.piezas;
      regla = reglaApp.regla;
      dudoso = true;
    }
    const tasa = num(r.tasa_iva, 0);
    const renglon: Renglon = {
      codigo: texto(r.codigo).trim(),
      descripcion,
      unidad,
      cant: num(r.cant),
      precio_unitario: num(r.precio_unitario),
      importe: num(r.importe),
      descuento: num(r.descuento),
      subtotal: num(r.subtotal),
      tasa_iva: tasa > 0 && tasa <= 1 ? Math.round(tasa * 100) : tasa,
      iva: num(r.iva),
      total: num(r.total),
      piezas_por_caja: piezas,
      piezas_regla: regla,
      piezas_dudoso: dudoso || undefined,
      agregado_fijo: 0,
      confianza: texto(r.confianza) === "alta" || texto(r.confianza) === "baja" ? (texto(r.confianza) as "alta" | "baja") : "media",
      nota: nota || undefined,
    };
    return renglon;
  });
  return {
    proveedor: texto(d.proveedor),
    fecha: texto(d.fecha),
    folio: texto(d.folio),
    totales: {
      subtotal: num(t.subtotal),
      iva: num(t.iva),
      total: num(t.total),
      cantidad: t.cantidad === undefined ? undefined : num(t.cantidad),
    },
    renglones,
  };
}

async function pedirUnaVez(
  modelo: string,
  fotos: FotoFactura[],
  apiKey: string,
  fetchImpl: typeof fetch
): Promise<unknown> {
  const url = `${API}/models/${encodeURIComponent(modelo)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const body = {
    contents: [
      {
        role: "user",
        parts: [
          { text: PROMPT },
          ...fotos.map((f) => ({
            inlineData: { mimeType: f.mime || "image/jpeg", data: f.base64 ?? "" },
          })),
        ],
      },
    ],
    generationConfig: {
      temperature: 0,
      responseMimeType: "application/json",
      responseSchema: ESQUEMA,
    },
  };
  let resp: Response;
  try {
    resp = await fetchImpl(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch (e) {
    throw new ErrorHttp(0, `Error de red: ${String((e as Error)?.message ?? e)}`);
  }
  if (!resp.ok) {
    let detalle = "";
    try {
      detalle = (await resp.text()).slice(0, 400);
    } catch {
      detalle = "";
    }
    throw new ErrorHttp(resp.status, detalle);
  }
  const json = (await resp.json()) as {
    candidates?: { content?: { parts?: { text?: string }[] } }[];
    usageMetadata?: UsoGemini;
  };
  let salida = "";
  for (const c of json.candidates ?? []) {
    for (const p of c.content?.parts ?? []) salida += p.text ?? "";
  }
  if (!salida.trim()) throw new ErrorHttp(0, "La respuesta de Gemini vino vacia");
  try {
    return JSON.parse(salida);
  } catch {
    throw new ErrorHttp(0, "La respuesta de Gemini no es JSON valido");
  }
}

async function llamarConReintentos(
  modelo: string,
  fotos: FotoFactura[],
  apiKey: string,
  fetchImpl: typeof fetch,
  dormir: (ms: number) => Promise<void>,
  esperas: number[]
): Promise<unknown> {
  let ultimoError: unknown;
  for (let intento = 0; intento < esperas.length; intento++) {
    if (esperas[intento] > 0) await dormir(esperas[intento]);
    try {
      return await pedirUnaVez(modelo, fotos, apiKey, fetchImpl);
    } catch (e) {
      ultimoError = e;
      if (e instanceof ErrorHttp) {
        if (e.status === 401 || e.status === 403) {
          throw new ErrorExtraccion("La llave de Gemini no es valida o no tiene permiso.", "llave");
        }
        if (e.status === 400) {
          throw new ErrorExtraccion(`Gemini rechazo la solicitud: ${e.detalle}`, "solicitud");
        }
        if (esReintentable(e.status) || e.status === 0) {
          continue;
        }
        throw new ErrorExtraccion(`Gemini respondio HTTP ${e.status}: ${e.detalle}`, "http");
      }
      throw e;
    }
  }
  throw ultimoError;
}

export async function extraerConGemini(
  fotos: FotoFactura[],
  opciones: OpcionesGemini
): Promise<ResultadoExtraccion> {
  const apiKey = (opciones.apiKey ?? "").trim();
  if (!apiKey) {
    throw new ErrorExtraccion("Falta la llave de Gemini. Escribela en Configuración.", "llave");
  }
  if (fotos.length === 0) {
    throw new ErrorExtraccion("Agrega al menos una foto de la factura.", "fotos");
  }
  if (fotos.some((f) => !f.base64)) {
    throw new ErrorExtraccion("No se pudo leer la foto en base64. Intenta de nuevo.", "fotos");
  }
  const fetchImpl = opciones.fetchImpl ?? fetch;
  const dormir = opciones.dormir ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const principal = opciones.modeloPrincipal ?? MODELO_PRINCIPAL;
  const respaldo = opciones.modeloRespaldo ?? MODELO_RESPALDO;
  const avisos: string[] = [];
  let datos: unknown;
  let modeloUsado = principal;

  try {
    datos = await llamarConReintentos(
      principal,
      fotos,
      apiKey,
      fetchImpl,
      dormir,
      ESPERAS_PRINCIPAL_MS
    );
  } catch (e) {
    if (e instanceof ErrorExtraccion && (e.codigo === "llave" || e.codigo === "solicitud")) throw e;
    avisos.push(`El modelo principal (${principal}) no respondio; se uso el respaldo (${respaldo}).`);
    try {
      datos = await llamarConReintentos(respaldo, fotos, apiKey, fetchImpl, dormir, ESPERAS_RESPALDO_MS);
      modeloUsado = respaldo;
    } catch (e2) {
      if (e2 instanceof ErrorExtraccion) throw e2;
      throw new ErrorExtraccion(
        "Gemini no respondio despues de varios intentos. Revisa tu internet e intenta de nuevo.",
        "red"
      );
    }
  }

  const factura = aplicarAprendizaje(normalizarFactura(datos), opciones.aprendizaje ?? {});
  if (factura.renglones.length === 0) {
    avisos.push("Gemini no devolvio renglones. Revisa la foto o intenta con otra.");
  }
  return { factura, proveedor: "gemini", avisos, texto_ocr: `modelo: ${modeloUsado}` };
}

export async function probarGemini(
  apiKey: string,
  fetchImpl: typeof fetch = fetch
): Promise<EstadoProveedor> {
  const k = apiKey.trim();
  if (!k) return { ok: false, motivo: "Falta escribir la llave de Gemini." };
  try {
    const resp = await fetchImpl(`${API}/models?pageSize=1&key=${encodeURIComponent(k)}`);
    if (resp.ok) return { ok: true };
    if (resp.status === 401 || resp.status === 403) {
      return { ok: false, motivo: "La llave no es valida o no tiene permiso." };
    }
    return { ok: false, motivo: `Gemini respondio HTTP ${resp.status}.` };
  } catch (e) {
    return { ok: false, motivo: `Sin conexion: ${String((e as Error)?.message ?? e)}` };
  }
}

/** Proveedor Gemini con la interfaz comun. */
export function crearProveedorGemini(apiKey: string): ProveedorExtraccion {
  return {
    id: "gemini",
    nombre: "Gemini",
    async disponible() {
      if (!apiKey.trim()) {
        return { ok: false, motivo: "Falta la llave de Gemini. Escribela en Configuración." };
      }
      return { ok: true };
    },
    async extraer(fotos, opciones) {
      return extraerConGemini(fotos, { apiKey, aprendizaje: opciones?.aprendizaje });
    },
  };
}
