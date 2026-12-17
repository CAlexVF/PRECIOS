import type { Renglon, RenglonCalculado } from "./tipos";

export type Redondeo = "ninguno" | "0.50" | "1.00";

export const OPCIONES_REDONDEO: { valor: Redondeo; etiqueta: string }[] = [
  { valor: "ninguno", etiqueta: "Sin redondeo" },
  { valor: "0.50", etiqueta: "Hacia arriba a $0.50" },
  { valor: "1.00", etiqueta: "Hacia arriba a $1.00" },
];

export function redondearHaciaArriba(precio: number, redondeo: Redondeo): number {
  if (!Number.isFinite(precio)) return 0;
  const cent = Math.round(precio * 100);
  if (redondeo === "ninguno") return cent / 100;
  const paso = redondeo === "0.50" ? 50 : 100;
  return (Math.ceil(cent / paso) * paso) / 100;
}

/** Costo de compra por unidad de venta: TOTAL del renglon / (cant x piezas). */
export function costoUnidadVenta(
  renglon: Pick<Renglon, "total" | "cant" | "piezas_por_caja">
): number | null {
  if (!(renglon.cant > 0) || !(renglon.piezas_por_caja > 0)) return null;
  if (!Number.isFinite(renglon.total)) return null;
  return renglon.total / (renglon.cant * renglon.piezas_por_caja);
}

export function precioVenta(
  costo: number | null,
  margenPct: number,
  redondeo: Redondeo
): number | null {
  if (costo === null) return null;
  return redondearHaciaArriba(costo * (1 + margenPct / 100), redondeo);
}

export function calcularRenglon(
  renglon: Renglon,
  margenPct: number,
  redondeo: Redondeo
): RenglonCalculado {
  const avisos: string[] = [];
  const costo = costoUnidadVenta(renglon);
  if (costo === null) {
    avisos.push("Falta cantidad o piezas por caja");
  }
  if (!(margenPct >= 0)) {
    avisos.push("Margen invalido");
  }
  if (renglon.piezas_dudoso) {
    avisos.push("Piezas por caja por confirmar");
  }
  const agregado = Number.isFinite(renglon.agregado_fijo) && (renglon.agregado_fijo ?? 0) > 0
    ? Math.round((renglon.agregado_fijo ?? 0) * 100) / 100
    : 0;
  if (renglon.agregado_fijo !== undefined && (!Number.isFinite(renglon.agregado_fijo) || renglon.agregado_fijo < 0)) {
    avisos.push("Agregado fijo invalido");
  }
  const base = costo === null || !(margenPct >= 0) ? null : precioVenta(costo, margenPct, redondeo);
  const final = base === null ? null : Math.round((base + agregado) * 100) / 100;
  return {
    ...renglon,
    costo_unidad_venta: costo,
    margen: margenPct,
    precio_calculado: base,
    agregado_fijo: agregado,
    precio_venta: final,
    avisos,
  };
}

/** Recalcula importe, subtotal, IVA y total de un renglon tras editar cant o precio. */
export function recalcularRenglon(r: Renglon): Renglon {
  const importe = Math.round(r.cant * r.precio_unitario * 100) / 100;
  const subtotal = Math.round((importe - r.descuento) * 100) / 100;
  const iva = Math.round(subtotal * (r.tasa_iva / 100) * 100) / 100;
  return { ...r, importe, subtotal, iva, total: Math.round((subtotal + iva) * 100) / 100 };
}
