import { describe, expect, test } from "bun:test";

import { extraerConGemini, normalizarFactura, probarGemini } from "./gemini";
import { ErrorExtraccion } from "./tipos";

const respuestaOk = (renglonParcial: Record<string, unknown> = {}) => ({
  candidates: [
    {
      content: {
        parts: [
          {
            text: JSON.stringify({
              proveedor: "PRODUCTOS DE CONSUMO Z",
              fecha: "2026-11-26T13:19:41",
              folio: "25854752",
              totales: { subtotal: 9350.04, iva: 1004.31, total: 10354.35, cantidad: 25 },
              renglones: [
                {
                  codigo: "040091",
                  descripcion: "CHAROLA JAGUAR TERMICA #6 55 10/50 UD",
                  unidad: "XPK-Paquete",
                  cant: 2,
                  precio_unitario: 96.58,
                  importe: 193.16,
                  descuento: 0,
                  subtotal: 193.16,
                  tasa_iva: 16,
                  iva: 30.9,
                  total: 224.06,
                  piezas_por_caja: 10,
                  piezas_regla: "charola a/b = a paquetes (10)",
                  confianza: "alta",
                  ...renglonParcial,
                },
              ],
            }),
          },
        ],
      },
    },
  ],
});

const fotos = [{ uri: "file:///x.jpg", base64: "AAAA", mime: "image/jpeg" }];

describe("proveedor Gemini", () => {
  test("normaliza la respuesta y corrige tasa 0.16 a 16", () => {
    const f = normalizarFactura({
      proveedor: "X",
      totales: { subtotal: 1, iva: 0.16, total: 1.16 },
      renglones: [{ codigo: "1", descripcion: "JABON 8/8 PZ", unidad: "XBX-Caja", cant: 1, precio_unitario: 1, importe: 1, subtotal: 1, tasa_iva: 0.16, iva: 0.16, total: 1.16, piezas_por_caja: 64, piezas_regla: "x", confianza: "alta" }],
    });
    expect(f.renglones[0].tasa_iva).toBe(16);
    expect(f.renglones[0].piezas_por_caja).toBe(64);
  });

  test("las reglas de piezas de la tienda mandan sobre el modelo", () => {
    const f = normalizarFactura({
      proveedor: "X",
      totales: { subtotal: 138.55, iva: 0, total: 138.55 },
      renglones: [
        {
          codigo: "500014",
          descripcion: "PASTA LA MODERNA LETRA 20/200 GR",
          unidad: "C62-Uno",
          cant: 1,
          precio_unitario: 138.55,
          importe: 138.55,
          descuento: 0,
          subtotal: 138.55,
          tasa_iva: 0,
          iva: 0,
          total: 138.55,
          piezas_por_caja: 1,
          piezas_regla: "sin patron",
          confianza: "alta",
        },
      ],
    });
    expect(f.renglones[0].piezas_por_caja).toBe(20);
    expect(f.renglones[0].nota).toContain("recalculadas");
  });

  test("exito al primer intento usa el modelo principal", async () => {
    const llamadas: string[] = [];
    const fetchFalso = (async (url: string) => {
      llamadas.push(url);
      return new Response(JSON.stringify(respuestaOk()), { status: 200 });
    }) as unknown as typeof fetch;
    const r = await extraerConGemini(fotos, {
      apiKey: "llave-prueba",
      fetchImpl: fetchFalso,
      dormir: async () => {},
    });
    expect(r.proveedor).toBe("gemini");
    expect(r.factura.renglones.length).toBe(1);
    expect(r.factura.totales.total).toBe(10354.35);
    expect(llamadas.length).toBe(1);
    expect(llamadas[0]).toContain("gemini-3.5-flash-lite");
  });

  test("reintenta 503 en el principal y luego responde", async () => {
    let n = 0;
    const esperas: number[] = [];
    const fetchFalso = (async () => {
      n++;
      if (n <= 2) return new Response("saturado", { status: 503 });
      return new Response(JSON.stringify(respuestaOk()), { status: 200 });
    }) as unknown as typeof fetch;
    const r = await extraerConGemini(fotos, {
      apiKey: "k",
      fetchImpl: fetchFalso,
      dormir: async (ms) => {
        esperas.push(ms);
      },
    });
    expect(n).toBe(3);
    expect(esperas).toEqual([4000, 8000]);
    expect(r.factura.renglones.length).toBe(1);
  });

  test("si el principal se agota, usa el respaldo", async () => {
    const modelos: string[] = [];
    const fetchFalso = (async (url: string) => {
      if (url.includes("gemini-3.5-flash-lite")) {
        modelos.push("principal");
        return new Response("saturado", { status: 503 });
      }
      modelos.push("respaldo");
      return new Response(JSON.stringify(respuestaOk()), { status: 200 });
    }) as unknown as typeof fetch;
    const r = await extraerConGemini(fotos, {
      apiKey: "k",
      fetchImpl: fetchFalso,
      dormir: async () => {},
    });
    expect(modelos.filter((m) => m === "principal").length).toBe(5);
    expect(modelos).toContain("respaldo");
    expect(r.avisos[0]).toContain("respaldo");
  });

  test("llave invalida no reintenta y avisa claro", async () => {
    let n = 0;
    const fetchFalso = (async () => {
      n++;
      return new Response("no autorizado", { status: 401 });
    }) as unknown as typeof fetch;
    await expect(
      extraerConGemini(fotos, { apiKey: "mala", fetchImpl: fetchFalso, dormir: async () => {} })
    ).rejects.toThrow(/llave de Gemini no es valida/);
    expect(n).toBe(1);
  });

  test("sin llave lanza ErrorExtraccion", async () => {
    await expect(extraerConGemini(fotos, { apiKey: "" })).rejects.toBeInstanceOf(ErrorExtraccion);
  });

  test("probarGemini con 403 devuelve motivo", async () => {
    const fetchFalso = (async () => new Response("x", { status: 403 })) as unknown as typeof fetch;
    const r = await probarGemini("k", fetchFalso);
    expect(r.ok).toBe(false);
    expect(r.motivo).toContain("no es valida");
  });
});
