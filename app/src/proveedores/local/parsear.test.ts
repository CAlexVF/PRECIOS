import { describe, expect, test } from "bun:test";

import factura1Cruda from "../../pruebas/factura1.json";
import factura2Cruda from "../../pruebas/factura2.json";
import { validarFactura } from "../../dominio/validacion";
import type { Factura, Renglon } from "../../dominio/tipos";

import { lineasDesdeResultado } from "./ocr";
import { parsearFactura, type LineaOcr } from "./parsear";

const factura1 = factura1Cruda as unknown as Factura;
const factura2 = factura2Cruda as unknown as Factura;

/** Arma lineas de OCR sinteticas con la misma forma que la factura impresa. */
function lineasDeFactura(fac: Factura, impreso?: { subtotal: number; iva: number; total: number; cantidad?: number }): LineaOcr[] {
  const lineas: LineaOcr[] = [];
  let y = 20;
  lineas.push({ texto: fac.proveedor, x: 30, y, ancho: 300, alto: 24 });
  y += 30;
  lineas.push({ texto: "RFC: XAXX010101000", x: 30, y, ancho: 260, alto: 18 });
  y += 26;
  lineas.push({ texto: `FOLIO: ${fac.folio}  FECHA: 26/11/2026 13:19:41`, x: 30, y, ancho: 460, alto: 18 });
  y += 30;
  lineas.push({
    texto: "Codigo Prod.Serv Und Cant. P.Unitario Importe Descuento Subtotal Tasa 002 IVA TOTAL",
    x: 22, y, ancho: 720, alto: 18,
  });
  y += 40;
  for (const r of fac.renglones) {
    const renglon = r as Renglon;
    lineas.push({ texto: `(101) ${renglon.descripcion}`, x: 24, y, ancho: 520, alto: 18 });
    lineas.push({
      texto:
        `${renglon.codigo} 52151502 ${renglon.unidad} ${renglon.cant.toFixed(2)} ` +
        `${renglon.precio_unitario.toFixed(2)} ${renglon.importe.toFixed(2)} ` +
        `${renglon.descuento.toFixed(2)} ${renglon.subtotal.toFixed(2)} 002 ` +
        `${renglon.tasa_iva} ${renglon.iva.toFixed(2)} ${renglon.total.toFixed(2)}`,
      x: 24, y: y + 22, ancho: 700, alto: 18,
    });
    y += 70;
  }
  // Ruido de pluma que debe ignorarse.
  lineas.push({ texto: "17 - 5%", x: 60, y: 300, ancho: 60, alto: 20 });
  lineas.push({ texto: "2.5", x: 860, y: 180, ancho: 30, alto: 20 });
  lineas.push({ texto: "65", x: 900, y: 500, ancho: 30, alto: 20 });
  const t =
    impreso ??
    (fac as unknown as { totales_impresos?: typeof fac.totales }).totales_impresos ??
    fac.totales;
  y += 24;
  lineas.push({ texto: `SUBTOTAL ${t.subtotal.toFixed(2)}`, x: 480, y, ancho: 160, alto: 18 });
  lineas.push({ texto: `IVA ${t.iva.toFixed(2)}`, x: 560, y: y + 22, ancho: 120, alto: 18 });
  lineas.push({ texto: `TOTAL ${t.total.toFixed(2)}`, x: 560, y: y + 44, ancho: 140, alto: 18 });
  return lineas;
}

function totalesImp(fac: Factura) {
  const x = (fac as unknown as { totales_impresos?: { subtotal: number; iva: number; total: number; cantidad: number } }).totales_impresos;
  return x ? { subtotal: x.subtotal, iva: x.iva, total: x.total, cantidad: x.cantidad } : undefined;
}

describe("lector local de filas con coordenadas", () => {
  test("factura 1: 19 renglones, precios, piezas y totales contra la referencia", () => {
    const { factura, avisos } = parsearFactura(lineasDeFactura(factura1));
    expect(avisos).toEqual([]);
    expect(factura.renglones.length).toBe(19);
    factura.renglones.forEach((r, i) => {
      const ref = factura1.renglones[i] as Renglon;
      expect(r.codigo).toBe(ref.codigo);
      expect(r.descripcion).toBe(ref.descripcion);
      expect(r.unidad).toBe(ref.unidad);
      expect(r.cant).toBe(ref.cant);
      expect(r.precio_unitario).toBe(ref.precio_unitario);
      expect(r.importe).toBe(ref.importe);
      expect(r.tasa_iva).toBe(ref.tasa_iva);
      expect(r.iva).toBe(ref.iva);
      expect(r.total).toBe(ref.total);
      expect(r.piezas_por_caja).toBe(ref.piezas_por_caja);
    });
    expect(factura.totales.subtotal).toBe(17836.12);
    expect(factura.totales.iva).toBe(1164.73);
    expect(factura.totales.total).toBe(19000.85);
    expect(factura.proveedor).toBe("PROVEEDOR MAYORISTA EJEMPLO");
    expect(factura.folio).toBe("EJ-0001");
    const val = validarFactura(factura);
    expect(val.renglonesConError).toEqual([]);
    expect(val.totalesOk).toBe(true);
  });

  test("factura 2: 19 renglones y totales impresos con subtotal 11,931.43", () => {
    const { factura, avisos } = parsearFactura(lineasDeFactura(factura2, totalesImp(factura2)));
    expect(avisos).toEqual([]);
    expect(factura.renglones.length).toBe(19);
    factura.renglones.forEach((r, i) => {
      const ref = factura2.renglones[i] as Renglon;
      expect(r.codigo).toBe(ref.codigo);
      expect(r.descripcion).toBe(ref.descripcion);
      expect(r.precio_unitario).toBe(ref.precio_unitario);
      expect(r.total).toBe(ref.total);
      expect(r.piezas_por_caja).toBe(ref.piezas_por_caja);
    });
    expect(factura.totales.total).toBe(12977.89);
    const val = validarFactura(factura);
    expect(val.renglonesConError).toEqual([]);
    expect(val.totalesOk).toBe(true);
  });

  test("foto sin renglones avisa claro", () => {
    const { factura, avisos } = parsearFactura([{ texto: "hola mundo", x: 0, y: 0, ancho: 100, alto: 20 }]);
    expect(factura.renglones.length).toBe(0);
    expect(avisos.length).toBeGreaterThan(0);
  });

  test("linea numerica con cifras cambiadas se marca para revisar", () => {
    const lineas = lineasDeFactura(factura1);
    const idx = lineas.findIndex((l) => l.texto.startsWith("100001"));
    lineas[idx] = { ...lineas[idx], texto: lineas[idx].texto.replace("52.78", "52.87") };
    const { factura, avisos } = parsearFactura(lineas);
    expect(avisos.some((a) => a.includes("100001"))).toBe(true);
    expect(factura.renglones[0].confianza).toBe("baja");
  });

  test("adaptador de ML Kit conserva texto y coordenadas", () => {
    const res = {
      text: "A\nB",
      blocks: [
        {
          lines: [
            { text: "A", frame: { left: 10, top: 20, width: 30, height: 12 } },
            { text: " B ", frame: { left: 50, top: 40, width: 30, height: 12 } },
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
});
