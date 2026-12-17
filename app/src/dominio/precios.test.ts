import { describe, expect, test } from "bun:test";

import { calcularRenglon, costoUnidadVenta, precioVenta, redondearHaciaArriba } from "./precios";
import type { Renglon } from "./tipos";

function renglon(parcial: Partial<Renglon>): Renglon {
  return {
    codigo: "040091",
    descripcion: "CHAROLA",
    unidad: "XPK-Paquete",
    cant: 1,
    precio_unitario: 100,
    importe: 100,
    descuento: 0,
    subtotal: 100,
    tasa_iva: 16,
    iva: 16,
    total: 116,
    piezas_por_caja: 10,
    piezas_regla: "charola",
    ...parcial,
  };
}

describe("costo por unidad de venta", () => {
  test("charola: TOTAL / (cant x piezas)", () => {
    expect(costoUnidadVenta({ total: 224.06, cant: 2, piezas_por_caja: 10 })).toBeCloseTo(11.203, 5);
  });

  test("panal: TOTAL / 4", () => {
    expect(costoUnidadVenta({ total: 721.59, cant: 1, piezas_por_caja: 4 })).toBeCloseTo(180.3975, 4);
  });

  test("toallitas Doddys 12/80: precio por paquete, no por caja ni por toallita", () => {
    // Caja con 12 paquetes de 80 toallitas, total 1200.00.
    const costo = costoUnidadVenta({ total: 1200, cant: 1, piezas_por_caja: 12 });
    expect(costo).toBeCloseTo(100, 5);
    const c = calcularRenglon(
      renglon({ descripcion: "TOALLITAS HUMEDAS DODDYS 12/80 UD", total: 1200, piezas_por_caja: 12 }),
      25,
      "0.50"
    );
    expect(c.precio_venta).toBe(125);
  });

  test("datos invalidos devuelven null", () => {
    expect(costoUnidadVenta({ total: 100, cant: 0, piezas_por_caja: 4 })).toBeNull();
    expect(costoUnidadVenta({ total: 100, cant: 1, piezas_por_caja: 0 })).toBeNull();
  });
});

describe("margen y redondeo hacia arriba", () => {
  test("margen 25 % sobre 11.20 da 14.00 y no cambia al redondear a 0.50", () => {
    expect(precioVenta(11.2, 25, "0.50")).toBe(14);
  });

  test("redondea hacia arriba al siguiente 0.50", () => {
    expect(redondearHaciaArriba(14.01, "0.50")).toBe(14.5);
    expect(redondearHaciaArriba(14.5, "0.50")).toBe(14.5);
    expect(redondearHaciaArriba(14.51, "0.50")).toBe(15);
  });

  test("redondea hacia arriba al siguiente 1.00", () => {
    expect(redondearHaciaArriba(14.01, "1.00")).toBe(15);
    expect(redondearHaciaArriba(14, "1.00")).toBe(14);
  });

  test("sin redondeo conserva centavos", () => {
    expect(redondearHaciaArriba(14.013, "ninguno")).toBe(14.01);
  });

  test("agregado fijo se suma despues del margen y redondeo (9+4=13 y 7+4=11)", () => {
    const c = calcularRenglon(
      renglon({ cant: 1, piezas_por_caja: 10, total: 72, agregado_fijo: 4 }),
      25,
      "0.50"
    );
    expect(c.precio_calculado).toBe(9);
    expect(c.agregado_fijo).toBe(4);
    expect(c.precio_venta).toBe(13);
    const c2 = calcularRenglon(
      renglon({ cant: 1, piezas_por_caja: 10, total: 56, agregado_fijo: 4 }),
      25,
      "0.50"
    );
    expect(c2.precio_calculado).toBe(7);
    expect(c2.precio_venta).toBe(11);
  });

  test("agregado fijo 0 o vacio deja el precio calculado igual", () => {
    const c = calcularRenglon(
      renglon({ cant: 1, piezas_por_caja: 10, total: 72, agregado_fijo: 0 }),
      25,
      "0.50"
    );
    expect(c.precio_venta).toBe(9);
    const sinCampo = calcularRenglon(
      renglon({ cant: 1, piezas_por_caja: 10, total: 72 }),
      25,
      "0.50"
    );
    expect(sinCampo.agregado_fijo).toBe(0);
    expect(sinCampo.precio_venta).toBe(9);
  });

  test("agregado fijo negativo avisa", () => {
    const c = calcularRenglon(
      renglon({ cant: 1, piezas_por_caja: 10, total: 72, agregado_fijo: -2 }),
      25,
      "0.50"
    );
    expect(c.avisos).toContain("Agregado fijo invalido");
  });

  test("calcularRenglon aplica margen y marca dudas", () => {
    const c = calcularRenglon(
      renglon({ total: 224.06, cant: 2, piezas_por_caja: 10, piezas_dudoso: true }),
      25,
      "0.50"
    );
    expect(c.costo_unidad_venta).toBeCloseTo(11.203, 5);
    expect(c.precio_venta).toBe(14);
    expect(c.avisos).toContain("Piezas por caja por confirmar");
  });
});
