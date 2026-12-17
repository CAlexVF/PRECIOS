import { describe, expect, test } from "bun:test";

import { calcularRenglon } from "../dominio/precios";
import type { Factura, Renglon } from "../dominio/tipos";

import { generarHtmlPdf, nombreArchivoPdf } from "./pdf";

const factura: Factura = {
  proveedor: "PROVEEDOR <PRUEBA>",
  fecha: "2026-11-26T13:19:41",
  folio: "123",
  totales: { subtotal: 100, iva: 16, total: 116 },
  renglones: [],
};

function renglon(n: number): Renglon {
  return {
    codigo: `04000${n}`,
    descripcion: `PRODUCTO ${n} <script>alert(1)</script>`,
    unidad: "XBX-Caja",
    cant: 1,
    precio_unitario: 100,
    importe: 100,
    descuento: 0,
    subtotal: 100,
    tasa_iva: 16,
    iva: 16,
    total: 116,
    piezas_por_caja: 10,
    piezas_regla: "x",
  };
}

const renglones = [renglon(1), renglon(2)].map((r) => calcularRenglon(r, 25, "0.50"));

describe("Nombre del archivo PDF", () => {
  test("usa dia sin cero, mes con letra minuscula y anio de 4 digitos", () => {
    expect(nombreArchivoPdf(new Date(2026, 11, 16))).toBe("precios abarrotera 16-diciembre-2026.pdf");
  });

  test("el dia 5 no lleva cero a la izquierda", () => {
    expect(nombreArchivoPdf(new Date(2026, 0, 5))).toBe("precios abarrotera 5-enero-2026.pdf");
  });

  test("todos los meses van en minusculas y sin acentos", () => {
    const meses = [
      "enero",
      "febrero",
      "marzo",
      "abril",
      "mayo",
      "junio",
      "julio",
      "agosto",
      "septiembre",
      "octubre",
      "noviembre",
      "diciembre",
    ];
    meses.forEach((mes, i) => {
      expect(nombreArchivoPdf(new Date(2026, i, 1))).toBe(`precios abarrotera 1-${mes}-2026.pdf`);
    });
  });
});

describe("HTML del PDF", () => {
  test("incluye titulo, renglones, columna de costo caja y pie", () => {
    const html = generarHtmlPdf({
      titulo: "Precios de venta",
      tienda: "Mi tienda",
      pie: "Precios sujetos a cambio",
      fecha: "16/12/2026",
      factura,
      renglones,
      incluirCostoCaja: true,
    });
    expect(html).toContain("Precios de venta");
    expect(html).toContain("Mi tienda");
    expect(html).toContain("Costo caja");
    expect(html).toContain("$116.00");
    expect(html).toContain("$14.50");
    expect(html).toContain('class="par"');
    expect(html).toContain("Precios sujetos a cambio");
    expect(html).toContain("16/12/2026");
  });

  test("muestra el agregado fijo y usa el precio final de venta", () => {
    const conAgregado = [renglon(1)].map((r) =>
      calcularRenglon({ ...r, total: 72, piezas_por_caja: 10, agregado_fijo: 4 }, 25, "0.50")
    );
    const html = generarHtmlPdf({
      titulo: "Lista",
      tienda: "",
      pie: "",
      fecha: "17/12/2026",
      factura,
      renglones: conAgregado,
      incluirCostoCaja: false,
    });
    expect(html).toContain("Agregado fijo");
    expect(html).toContain("$4.00");
    expect(html).toContain("$13.00");
  });

  test("sin costo caja quita la columna", () => {
    const html = generarHtmlPdf({
      titulo: "Lista",
      tienda: "",
      pie: "",
      fecha: "16/12/2026",
      factura,
      renglones,
      incluirCostoCaja: false,
    });
    expect(html).not.toContain("Costo caja");
  });

  test("escapa caracteres peligrosos", () => {
    const html = generarHtmlPdf({
      titulo: "A <b>",
      tienda: "",
      pie: "",
      fecha: "16/12/2026",
      factura,
      renglones,
      incluirCostoCaja: true,
    });
    expect(html).not.toContain("<script>alert(1)</script>");
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain("A &lt;b&gt;");
  });
});
