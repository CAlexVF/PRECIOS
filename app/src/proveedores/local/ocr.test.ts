import { describe, expect, test } from "bun:test";

import { ErrorExtraccion } from "../tipos";

import { lineasDesdeResultado, reconocerTexto, requiereConversion } from "./ocr";

describe("OCR local con expo-mlkit-ocr", () => {
  test("adapta blocks/lines con boundingBox a lineas con coordenadas", () => {
    const res = {
      text: "A\nB",
      blocks: [
        {
          text: "A B",
          boundingBox: { x: 0, y: 0, width: 100, height: 50 },
          lines: [
            { text: "A", boundingBox: { x: 10, y: 20, width: 30, height: 12 }, elements: [] },
            { text: " B ", boundingBox: { x: 50, y: 40, width: 25, height: 11 }, elements: [] },
          ],
        },
      ],
    };
    const l = lineasDesdeResultado(res);
    expect(l.length).toBe(2);
    expect(l[0]).toEqual({ texto: "A", x: 10, y: 20, ancho: 30, alto: 12 });
    expect(l[1].texto).toBe("B");
    expect(l[1].x).toBe(50);
  });

  test("detecta formatos que ML Kit no lee o rutas sin extension", () => {
    expect(requiereConversion("file:///foto.jpg", "image/jpeg")).toBe(false);
    expect(requiereConversion("file:///foto.png", "image/png")).toBe(false);
    expect(requiereConversion("file:///foto.jpg")).toBe(false);
    expect(requiereConversion("file:///foto.heic", "image/heic")).toBe(true);
    expect(requiereConversion("file:///foto.webp", "image/webp")).toBe(true);
    expect(requiereConversion("content://media/external/images/1", "")).toBe(true);
  });

  test("convierte HEIC a JPEG temporal antes de llamar al OCR", async () => {
    const llamadas: string[] = [];
    const plugin = {
      async recognizeText(uri: string) {
        llamadas.push(uri);
        return {
          text: "HOLA",
          blocks: [
            {
              text: "HOLA",
              boundingBox: { x: 0, y: 0, width: 50, height: 20 },
              lines: [{ text: "HOLA", boundingBox: { x: 1, y: 2, width: 3, height: 4 }, elements: [] }],
            },
          ],
        };
      },
    };
    const r = await reconocerTexto("file:///foto.heic", {
      mime: "image/heic",
      plugin,
      convertir: async () => "file:///cache/foto.jpg",
    });
    expect(llamadas).toEqual(["file:///cache/foto.jpg"]);
    expect(r.texto).toBe("HOLA");
    expect(r.lineas.length).toBe(1);
  });

  test("foto JPG se pasa tal cual al OCR", async () => {
    const llamadas: string[] = [];
    const plugin = {
      async recognizeText(uri: string) {
        llamadas.push(uri);
        return { text: "", blocks: [] };
      },
    };
    await reconocerTexto("file:///foto.jpg", {
      mime: "image/jpeg",
      plugin,
      convertir: async () => {
        throw new Error("no se debe convertir");
      },
    });
    expect(llamadas).toEqual(["file:///foto.jpg"]);
  });

  test("si el OCR falla da un mensaje claro con sugerencias", async () => {
    const plugin = {
      async recognizeText() {
        throw new Error("HostFunction null reference");
      },
    };
    await expect(
      reconocerTexto("file:///foto.jpg", { mime: "image/jpeg", plugin })
    ).rejects.toThrow(/OCR local no pudo leer la foto.*Reintenta.*Gemini/);
    try {
      await reconocerTexto("file:///foto.jpg", { mime: "image/jpeg", plugin });
    } catch (e) {
      expect(e).toBeInstanceOf(ErrorExtraccion);
      expect((e as ErrorExtraccion).codigo).toBe("local");
    }
  });

  test("si falla la conversion avisa claro y no llama al OCR", async () => {
    let llamado = false;
    const plugin = {
      async recognizeText() {
        llamado = true;
        return { text: "", blocks: [] };
      },
    };
    await expect(
      reconocerTexto("file:///foto.heic", {
        mime: "image/heic",
        plugin,
        convertir: async () => {
          throw new Error("formato no soportado");
        },
      })
    ).rejects.toThrow(/No se pudo preparar la foto.*Gemini/);
    expect(llamado).toBe(false);
  });
});
