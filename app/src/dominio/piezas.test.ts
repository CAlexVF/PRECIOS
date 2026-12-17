import { describe, expect, test } from "bun:test";

import { piezasPorDescripcion } from "./piezas";

describe("piezas por caja segun las reglas de Alex", () => {
  test("charolas Jaguar 10/50: 10 paquetes por unidad", () => {
    const r = piezasPorDescripcion("CHAROLA JAGUAR TERMICA #6 55 10/50 UD", "XPK-Paquete");
    expect(r.piezas).toBe(10);
    expect(r.dudoso).toBe(false);
  });

  test("plato pozolero 20/25: 20 paquetes por unidad", () => {
    const r = piezasPorDescripcion("PLATO JAGUAR POZOLERO P18 20/25 UD", "XPK-Paquete");
    expect(r.piezas).toBe(20);
    expect(r.dudoso).toBe(false);
  });

  test("cafe Nescafe 6/16: 96 sobres", () => {
    const r = piezasPorDescripcion(
      "CAFE NESCAFE CLASICO STICK 14GR + 2GR GRATIS 6/16 UD",
      "H87-Pieza"
    );
    expect(r.piezas).toBe(96);
    expect(r.dudoso).toBe(false);
  });

  test("panales 4/44: 4 paquetes por caja", () => {
    const r = piezasPorDescripcion("PANAL K8 SUAVELASTIC GRANDE 4/44 UD", "XBX-Caja");
    expect(r.piezas).toBe(4);
    expect(r.dudoso).toBe(false);
  });

  test("papel higienico 8/6: 8 subpaquetes de 6 rollos", () => {
    const r = piezasPorDescripcion(
      "PAPEL HIGIENICO BIG FACIALQUALITY 600+50 HD 8/6 UD",
      "XBX-Caja"
    );
    expect(r.piezas).toBe(8);
    expect(r.dudoso).toBe(false);
  });

  test("jabon 8/8 PZ: 64 piezas individuales", () => {
    const r = piezasPorDescripcion(
      "JABON TOCADOR PALMOLIVE NATURALS ALOE Y OLIVA 120GR 8/8 PZ",
      "XBX-Caja"
    );
    expect(r.piezas).toBe(64);
    expect(r.dudoso).toBe(false);
  });

  test("N/tamano de peso o volumen usa N", () => {
    expect(piezasPorDescripcion("SUSTITUTO CREMA COFFEE MATE 12/160 GR").piezas).toBe(12);
    expect(piezasPorDescripcion("SUAVIZANTE ENSUENO MAX 12/1 LT").piezas).toBe(12);
    expect(piezasPorDescripcion("BEBIDA JUMEX 24/355 ML").piezas).toBe(24);
    expect(piezasPorDescripcion("SAL PEGASO MOLIDA YODADA 12/1 KG").piezas).toBe(12);
  });

  test("cigarros 1/10 UD: 10 piezas", () => {
    const r = piezasPorDescripcion("CIGARROS FAROS CON FILTRO 20S 1/10 UD", "XBX-Caja");
    expect(r.piezas).toBe(10);
    expect(r.dudoso).toBe(false);
  });

  test("toallitas Doddys 12/80: 12 paquetes por caja, dudoso, no 12 x 80", () => {
    const conUnidad = piezasPorDescripcion("TOALLITAS HUMEDAS DODDYS 12/80 UD", "XBX-Caja");
    expect(conUnidad.piezas).toBe(12);
    expect(conUnidad.dudoso).toBe(true);
    const soloNumero = piezasPorDescripcion("TOALLITAS HUMEDAS DODDYS 12/80", "XBX-Caja");
    expect(soloNumero.piezas).toBe(12);
    expect(soloNumero.dudoso).toBe(true);
  });

  test("producto nuevo con patron desconocido asume A paquetes y se marca dudoso", () => {
    const r = piezasPorDescripcion("PRODUCTO RARO 7/3 UD", "XBX-Caja");
    expect(r.piezas).toBe(7);
    expect(r.dudoso).toBe(true);
  });

  test("sin patron deja 1 y dudoso", () => {
    const r = piezasPorDescripcion("SALSA CHAMOY CHILERITO", "MLT-Mililitro");
    expect(r.piezas).toBe(1);
    expect(r.dudoso).toBe(true);
  });
});
