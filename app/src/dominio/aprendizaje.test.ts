import { describe, expect, test } from "bun:test";

import { extraerConGemini } from "../proveedores/gemini";
import { parsearFactura, type LineaOcr } from "../proveedores/local/parsear";
import { aplicarAprendizaje, aprenderCambios, claveProducto, REGLA_APRENDIDA, type Aprendizaje } from "./aprendizaje";
import { calcularRenglon } from "./precios";
import type { Factura, Renglon } from "./tipos";

function renglon(parcial: Partial<Renglon> = {}): Renglon {
  return {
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
    piezas_por_caja: 20,
    piezas_regla: "a/tamano = a piezas (20)",
    ...parcial,
  };
}

function facturaCon(r: Renglon): Factura {
  return {
    proveedor: "X",
    fecha: "",
    folio: "1",
    totales: { subtotal: r.subtotal, iva: r.iva, total: r.total, cantidad: r.cant },
    renglones: [r],
  };
}

const fotos = [{ uri: "file:///x.jpg", base64: "AAAA", mime: "image/jpeg" }];

function respuestaGemini(r: Record<string, unknown> = {}) {
  return {
    candidates: [
      {
        content: {
          parts: [
            {
              text: JSON.stringify({
                proveedor: "X",
                fecha: "",
                folio: "1",
                totales: { subtotal: 100, iva: 0, total: 100, cantidad: 1 },
                renglones: [
                  {
                    codigo: "777001",
                    descripcion: "PRODUCTO NUEVO 6/12 UD",
                    unidad: "XBX-Caja",
                    cant: 1,
                    precio_unitario: 100,
                    importe: 100,
                    descuento: 0,
                    subtotal: 100,
                    tasa_iva: 16,
                    iva: 0,
                    total: 100,
                    piezas_por_caja: 72,
                    piezas_regla: "a/b = a x b (6 x 12)",
                    confianza: "alta",
                    ...r,
                  },
                ],
              }),
            },
          ],
        },
      },
    ],
  };
}

describe("productos nuevos y aprendizaje por producto", () => {
  test("producto nuevo sin patron reconocido: 1 pieza, dudoso, editable", () => {
    const r = renglon({ descripcion: "PRODUCTO NUEVO 6/12 UD", piezas_por_caja: 1, piezas_dudoso: true });
    expect(r.piezas_por_caja).toBe(1);
    expect(r.piezas_dudoso).toBe(true);
    expect(claveProducto(r)).toBe("C:500014");
  });

  test("lector local: toallitas Doddys 12/80 deja 12 paquetes por caja y dudoso", () => {
    const lineas: LineaOcr[] = [
      { texto: "TOALLITAS HUMEDAS DODDYS 12/80 UD", x: 24, y: 20, ancho: 400, alto: 18 },
      {
        texto: "777001 52151502 XBX-Caja 1.00 100.00 100.00 0.00 100.00 002 16 16.00 116.00",
        x: 24, y: 42, ancho: 700, alto: 18,
      },
      { texto: "TOTAL 116.00", x: 560, y: 100, ancho: 140, alto: 18 },
    ];
    const { factura } = parsearFactura(lineas);
    expect(factura.renglones.length).toBe(1);
    expect(factura.renglones[0].piezas_por_caja).toBe(12);
    expect(factura.renglones[0].piezas_dudoso).toBe(true);
  });

  test("Gemini: producto nuevo 6/12 no multiplica; usa 6 y lo marca dudoso", () => {
    const f = extraerConGemini(fotos, {
      apiKey: "k",
      fetchImpl: (async () => new Response(JSON.stringify(respuestaGemini()), { status: 200 })) as unknown as typeof fetch,
      dormir: async () => {},
    });
    return f.then((r) => {
      expect(r.factura.renglones[0].piezas_por_caja).toBe(6);
      expect(r.factura.renglones[0].piezas_dudoso).toBe(true);
      expect(r.factura.renglones[0].nota).toContain("72");
    });
  });

  test("confirmar piezas de Doddys (12) guarda el aprendizaje aunque no cambie el numero", () => {
    const antes = renglon({ descripcion: "TOALLITAS HUMEDAS DODDYS 12/80 UD", piezas_por_caja: 12, piezas_dudoso: true });
    const despues = { ...antes, piezas_dudoso: undefined, piezas_regla: "confirmado" };
    const mapa = aprenderCambios({}, antes, despues);
    expect(mapa["C:500014"].piezas_por_caja).toBe(12);
    const futura = aplicarAprendizaje(facturaCon(antes), mapa);
    expect(futura.renglones[0].piezas_por_caja).toBe(12);
    expect(futura.renglones[0].piezas_dudoso).toBeUndefined();
  });

  test("aprender cambios guarda piezas, descripcion y tasa", () => {
    const antes = renglon();
    const despues = renglon({
      piezas_por_caja: 10,
      descripcion: "PASTA LA MODERNA LETRA (CORREGIDA)",
      tasa_iva: 16,
    });
    const mapa = aprenderCambios({}, antes, despues);
    expect(mapa["C:500014"]).toEqual({
      piezas_por_caja: 10,
      descripcion: "PASTA LA MODERNA LETRA (CORREGIDA)",
      tasa_iva: 16,
    });
  });

  test("aprender cambios no guarda nada si no hubo cambio", () => {
    const r = renglon();
    const mapa: Aprendizaje = { "C:500014": { piezas_por_caja: 10 } };
    expect(aprenderCambios(mapa, r, { ...r })).toBe(mapa);
  });

  test("aprender cambios conserva lo guardado antes y solo agrega lo nuevo", () => {
    const mapa: Aprendizaje = { "C:500014": { piezas_por_caja: 10 } };
    const antes = renglon();
    const despues = renglon({ descripcion: "PASTA NUEVA", piezas_por_caja: 20 });
    const nuevo = aprenderCambios(mapa, antes, despues);
    expect(nuevo["C:500014"]).toEqual({ piezas_por_caja: 10, descripcion: "PASTA NUEVA" });
  });

  test("aplicar lo aprendido manda sobre la sugerencia automatica", () => {
    const r = renglon({ descripcion: "PRODUCTO NUEVO 6/12 UD", piezas_por_caja: 1, piezas_dudoso: true });
    const mapa: Aprendizaje = {
      "C:500014": {
        piezas_por_caja: 12,
        descripcion: "PRODUCTO NUEVO CONFIRMADO",
        tasa_iva: 16,
      },
    };
    const f = aplicarAprendizaje(facturaCon(r), mapa);
    const x = f.renglones[0];
    expect(x.piezas_por_caja).toBe(12);
    expect(x.piezas_regla).toBe(REGLA_APRENDIDA);
    expect(x.piezas_dudoso).toBeUndefined();
    expect(x.descripcion).toBe("PRODUCTO NUEVO CONFIRMADO");
    expect(x.tasa_iva).toBe(16);
    // El renglon original no se modifica.
    expect(r.piezas_por_caja).toBe(1);
  });

  test("Gemini recibe el aprendizaje y lo aplica con prioridad", async () => {
    const mapa: Aprendizaje = {
      "C:777001": { piezas_por_caja: 8, descripcion: "PRODUCTO NUEVO OK", tasa_iva: 0 },
    };
    const r = await extraerConGemini(fotos, {
      apiKey: "k",
      aprendizaje: mapa,
      fetchImpl: (async () => new Response(JSON.stringify(respuestaGemini()), { status: 200 })) as unknown as typeof fetch,
      dormir: async () => {},
    });
    const x = r.factura.renglones[0];
    expect(x.piezas_por_caja).toBe(8);
    expect(x.piezas_regla).toBe(REGLA_APRENDIDA);
    expect(x.descripcion).toBe("PRODUCTO NUEVO OK");
    expect(x.tasa_iva).toBe(0);
  });

  test("agregado fijo se guarda por producto y se aplica en la siguiente factura (9+4=13)", () => {
    const antes = renglon({ descripcion: "SERVILLETAS BLANCAS", piezas_por_caja: 10, total: 72 });
    const despues = { ...antes, agregado_fijo: 4 };
    const mapa = aprenderCambios({}, antes, despues);
    expect(mapa["C:500014"].agregado_fijo).toBe(4);
    // El mismo producto en otra factura con precio calculado de 9.
    const futura = aplicarAprendizaje(facturaCon(renglon({ descripcion: "SERVILLETAS BLANCAS", piezas_por_caja: 10, total: 72 })), mapa);
    const c = calcularRenglon(futura.renglones[0], 25, "0.50");
    expect(c.precio_calculado).toBe(9);
    expect(c.precio_venta).toBe(13);
    // Si el precio calculado baja a 7, el resultado es 7 + 4 = 11.
    const otra = aplicarAprendizaje(facturaCon(renglon({ descripcion: "SERVILLETAS BLANCAS", piezas_por_caja: 10, total: 56 })), mapa);
    const c2 = calcularRenglon(otra.renglones[0], 25, "0.50");
    expect(c2.precio_calculado).toBe(7);
    expect(c2.precio_venta).toBe(11);
  });

  test("agregado fijo 0 o quitado deja el precio calculado sin cambio", () => {
    const antes = renglon({ descripcion: "SERVILLETAS BLANCAS", piezas_por_caja: 10, total: 72, agregado_fijo: 4 });
    const conCero = aprenderCambios({}, antes, { ...antes, agregado_fijo: 0 });
    expect(conCero["C:500014"].agregado_fijo).toBe(0);
    const quitado = { ...antes } as Renglon;
    delete quitado.agregado_fijo;
    const sinCampo = aprenderCambios({}, antes, quitado);
    expect(sinCampo["C:500014"].agregado_fijo).toBe(0);
    const futura = aplicarAprendizaje(facturaCon(renglon({ descripcion: "SERVILLETAS BLANCAS", piezas_por_caja: 10, total: 72 })), conCero);
    const c = calcularRenglon(futura.renglones[0], 25, "0.50");
    expect(c.precio_calculado).toBe(9);
    expect(c.precio_venta).toBe(9);
  });

  test("agregado fijo no se mezcla con las piezas aprendidas", () => {
    const antes = renglon({ descripcion: "PLATOS JAGUAR", piezas_por_caja: 1, total: 72 });
    const despues = { ...antes, piezas_por_caja: 10, agregado_fijo: 4 };
    const mapa = aprenderCambios({}, antes, despues);
    expect(mapa["C:500014"]).toEqual({ piezas_por_caja: 10, agregado_fijo: 4 });
    const futura = aplicarAprendizaje(facturaCon(renglon({ descripcion: "PLATOS JAGUAR", piezas_por_caja: 1, total: 72 })), mapa);
    expect(futura.renglones[0].piezas_por_caja).toBe(10);
    expect(futura.renglones[0].agregado_fijo).toBe(4);
    // Guardar solo piezas no borra ni agrega agregado fijo.
    const mapaPiezas = aprenderCambios(mapa, { ...antes, piezas_por_caja: 10, agregado_fijo: 4 }, { ...antes, piezas_por_caja: 12, agregado_fijo: 4 });
    expect(mapaPiezas["C:500014"]).toEqual({ piezas_por_caja: 12, agregado_fijo: 4 });
  });

  test("aprendizaje tambien funciona por descripcion si el codigo cambio", () => {
    const r = renglon({ codigo: "999999", descripcion: "PRODUCTO SIN CODIGO ESTABLE 6/12 UD", piezas_por_caja: 1 });
    const mapa: Aprendizaje = { "D:PRODUCTO SIN CODIGO ESTABLE 6/12 UD": { piezas_por_caja: 6 } };
    const f = aplicarAprendizaje(facturaCon(r), mapa);
    expect(f.renglones[0].piezas_por_caja).toBe(6);
  });
});
