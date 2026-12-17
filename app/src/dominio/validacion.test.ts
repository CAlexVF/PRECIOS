import { describe, expect, test } from "bun:test";

import factura1Cruda from "../pruebas/factura1.json";
import factura2Cruda from "../pruebas/factura2.json";

import type { Factura, Renglon } from "./tipos";
import { validarFactura } from "./validacion";

function cargarReferencia(crudo: unknown): Factura {
  const c = crudo as {
    proveedor: string; fecha: string; folio: string;
    totales_impresos: { subtotal_sin_descuento: number; iva: number; total: number; cantidad: number };
    renglones: Renglon[];
  };
  return {
    proveedor: c.proveedor,
    fecha: c.fecha,
    folio: c.folio,
    totales: {
      subtotal: c.totales_impresos.subtotal_sin_descuento,
      iva: c.totales_impresos.iva,
      total: c.totales_impresos.total,
      cantidad: c.totales_impresos.cantidad,
    },
    renglones: c.renglones,
  };
}

const factura1 = cargarReferencia(factura1Cruda);
const factura2 = cargarReferencia(factura2Cruda);

describe("validacion aritmetica de las facturas de ejemplo", () => {
  test("factura 1 cuadra sin errores", () => {
    const r = validarFactura(factura1);
    expect(r.renglonesConError).toEqual([]);
    expect(r.totalesOk).toBe(true);
  });

  test("factura 2 cuadra sin errores (solo avisos de redondeo impreso)", () => {
    const r = validarFactura(factura2);
    expect(r.renglonesConError).toEqual([]);
    expect(r.totalesOk).toBe(true);
  });

  test("un total mal editado se detecta como error", () => {
    const roto: Factura = {
      ...factura1,
      renglones: factura1.renglones.map((x: Renglon, i: number) =>
        i === 0 ? { ...x, total: x.total + 10 } : x
      ),
    };
    const r = validarFactura(roto);
    expect(r.renglonesConError).toContain(1);
    expect(r.totalesOk).toBe(false);
  });

  test("agregado fijo negativo se detecta como error", () => {
    const roto: Factura = {
      ...factura1,
      renglones: factura1.renglones.map((x: Renglon, i: number) =>
        i === 0 ? { ...x, agregado_fijo: -1 } : x
      ),
    };
    expect(validarFactura(roto).renglonesConError).toContain(1);
  });

  test("piezas en cero se detectan", () => {
    const roto: Factura = {
      ...factura1,
      renglones: factura1.renglones.map((x: Renglon, i: number) =>
        i === 0 ? { ...x, piezas_por_caja: 0 } : x
      ),
    };
    expect(validarFactura(roto).renglonesConError).toContain(1);
  });
});
