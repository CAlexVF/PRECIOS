import { ErrorExtraccion } from "../tipos";

import type { LineaOcr } from "./parsear";

declare const require: (id: string) => any;

export interface MarcoMlKit {
  width: number;
  height: number;
  top?: number;
  left?: number;
  x?: number;
  y?: number;
}

interface LineaMlKit {
  text?: string;
  frame?: MarcoMlKit;
  boundingBox?: MarcoMlKit;
  elements?: { text?: string; frame?: MarcoMlKit; boundingBox?: MarcoMlKit }[];
}

interface BloqueMlKit {
  text?: string;
  frame?: MarcoMlKit;
  boundingBox?: MarcoMlKit;
  lines?: LineaMlKit[];
}

export interface ResultadoMlKit {
  text?: string;
  blocks?: BloqueMlKit[];
}

export interface PluginOcr {
  recognizeText: (uri: string) => Promise<ResultadoMlKit>;
  isSupported?: () => boolean;
}

export interface OpcionesOcr {
  mime?: string;
  plugin?: PluginOcr;
  convertir?: (uri: string) => Promise<string>;
}

const MENSAJE_NO_DISPONIBLE =
  "El OCR local (ML Kit) no esta disponible en esta app. Cambia a Gemini en Configuración.";

const LOG_OCR = "[PRECIOS][OCR]";
let ultimoErrorModulo = "";

function motivoNoDisponible(): string {
  if (!ultimoErrorModulo) return MENSAJE_NO_DISPONIBLE;
  return `${MENSAJE_NO_DISPONIBLE} Detalle: ${ultimoErrorModulo}`;
}

function detalleError(e: unknown): string {
  const msg = String((e as Error)?.message ?? e);
  const codigo = (e as { code?: string })?.code;
  return codigo ? `${codigo}: ${msg}` : msg;
}

function marcoAlLinea(f: MarcoMlKit | undefined, indice: number): { x: number; y: number; ancho: number; alto: number } {
  if (!f) return { x: 0, y: indice * 10, ancho: 0, alto: 10 };
  return {
    x: f.left ?? f.x ?? 0,
    y: f.top ?? f.y ?? 0,
    ancho: f.width ?? 0,
    alto: f.height ?? 10,
  };
}

/** Convierte la salida de ML Kit en lineas con coordenadas. */
export function lineasDesdeResultado(res: ResultadoMlKit | null | undefined): LineaOcr[] {
  const lineas: LineaOcr[] = [];
  const bloques = res?.blocks ?? [];
  for (const b of bloques) {
    for (const l of b.lines ?? []) {
      const texto = (l.text ?? "").trim();
      if (!texto) continue;
      const m = marcoAlLinea(l.boundingBox ?? l.frame, lineas.length);
      lineas.push({ texto, x: m.x, y: m.y, ancho: m.ancho, alto: m.alto });
    }
  }
  return lineas;
}

function extensionDe(uri: string): string {
  const sinQuery = (uri.split(/[?#]/)[0] ?? "").toLowerCase();
  const m = /\.([a-z0-9]+)$/.exec(sinQuery);
  return m ? m[1] : "";
}

/**
 * Indica si la foto se debe convertir a JPEG antes del OCR.
 * ML Kit lee bien JPG y PNG; HEIC, WEBP, BMP, GIF o rutas sin extension conocida se convierten.
 */
export function requiereConversion(uri: string, mime?: string): boolean {
  const m = (mime ?? "").trim().toLowerCase();
  if (m === "image/jpeg" || m === "image/jpg" || m === "image/png") return false;
  if (m) return true;
  const ext = extensionDe(uri);
  return !(ext === "jpg" || ext === "jpeg" || ext === "png");
}

function moduloMlKit(): PluginOcr | null {
  try {
    const m = require("expo-mlkit-ocr");
    if (m && typeof m.recognizeText === "function") return m as PluginOcr;
    ultimoErrorModulo = "el modulo no exporta recognizeText";
    return null;
  } catch (e) {
    ultimoErrorModulo = detalleError(e);
    console.log(LOG_OCR, "no se pudo cargar expo-mlkit-ocr:", ultimoErrorModulo);
    return null;
  }
}

async function convertirAJpeg(uri: string): Promise<string> {
  const m = require("expo-image-manipulator");
  const r = await m.manipulateAsync(uri, [], { compress: 0.9, format: m.SaveFormat.JPEG });
  if (!r?.uri) throw new Error("sin archivo temporal");
  return r.uri as string;
}

export async function ocrLocalDisponible(): Promise<{ ok: boolean; motivo?: string }> {
  try {
    const plugin = moduloMlKit();
    if (!plugin) return { ok: false, motivo: motivoNoDisponible() };
    if (typeof plugin.isSupported === "function" && !plugin.isSupported()) {
      ultimoErrorModulo = "isSupported devolvio false";
      return { ok: false, motivo: motivoNoDisponible() };
    }
    return { ok: true };
  } catch (e) {
    ultimoErrorModulo = detalleError(e);
    console.log(LOG_OCR, "error al revisar disponibilidad:", ultimoErrorModulo);
    return { ok: false, motivo: motivoNoDisponible() };
  }
}

export async function reconocerTexto(
  uri: string,
  opciones: OpcionesOcr = {}
): Promise<{ lineas: LineaOcr[]; texto: string }> {
  const plugin = opciones.plugin ?? moduloMlKit();
  if (!plugin || typeof plugin.recognizeText !== "function") {
    throw new ErrorExtraccion(motivoNoDisponible(), "local");
  }
  let uriOcr = uri;
  console.log(LOG_OCR, "inicio", uri, opciones.mime ?? "");
  if (requiereConversion(uri, opciones.mime)) {
    try {
      const convertir = opciones.convertir ?? convertirAJpeg;
      uriOcr = await convertir(uri);
      console.log(LOG_OCR, "convertida a JPEG", uriOcr);
    } catch (e) {
      const msg = detalleError(e);
      console.log(LOG_OCR, "error al convertir la foto:", msg);
      throw new ErrorExtraccion(
        `No se pudo preparar la foto para el OCR local: ${msg}. Intenta con otra foto o cambia a Gemini en Configuración.`,
        "local"
      );
    }
  }
  try {
    const res = await plugin.recognizeText(uriOcr);
    const lineas = lineasDesdeResultado(res);
    console.log(LOG_OCR, "listo: lineas", lineas.length, "texto", (res?.text ?? "").length);
    return { lineas, texto: res?.text ?? "" };
  } catch (e) {
    const msg = detalleError(e);
    console.log(LOG_OCR, "error de reconocimiento:", msg);
    throw new ErrorExtraccion(
      `El OCR local no pudo leer la foto: ${msg}. Reintenta con otra foto o cambia a Gemini en Configuración.`,
      "local"
    );
  }
}
