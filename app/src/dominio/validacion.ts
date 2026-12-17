import type { Factura } from "./tipos";

export interface AvisoValidacion {
  nivel: "error" | "aviso";
  mensaje: string;
  renglon?: number;
}

export interface ResultadoValidacion {
  avisos: AvisoValidacion[];
  renglonesConError: number[];
  totalesOk: boolean;
}

const TOL_EXACTA = 0.005;
const TOL_REDONDEO = 0.02;

function r2(x: number): number {
  return Math.round((x + Number.EPSILON) * 100) / 100;
}

function dif(a: number, b: number): number {
  return r2(Math.abs(a - b));
}

/**
 * Revisa la aritmetica de la factura. Diferencias de 1 o 2 centavos se marcan
 * como aviso de redondeo impreso; diferencias mayores son error.
 */
export function validarFactura(factura: Factura): ResultadoValidacion {
  const avisos: AvisoValidacion[] = [];
  const renglonesConError: number[] = [];
  let totalesOk = true;

  const sumas = { cant: 0, subtotal: 0, iva: 0, total: 0 };

  factura.renglones.forEach((r, i) => {
    const n = r.n ?? i + 1;
    const errorRenglon = (mensaje: string) => {
      avisos.push({ nivel: "error", mensaje, renglon: n });
      renglonesConError.push(n);
    };
    const avisoRenglon = (mensaje: string) => avisos.push({ nivel: "aviso", mensaje, renglon: n });

    sumas.cant += r.cant;
    sumas.subtotal += r.subtotal;
    sumas.iva += r.iva;
    sumas.total += r.total;

    if (!(r.cant > 0)) errorRenglon("La cantidad debe ser mayor que cero");
    if (!(r.piezas_por_caja > 0)) errorRenglon("Las piezas por caja deben ser mayores que cero");
    if (r.agregado_fijo !== undefined && (!Number.isFinite(r.agregado_fijo) || r.agregado_fijo < 0)) {
      errorRenglon("El agregado fijo debe ser 0 o mayor");
    }
    if (!(r.tasa_iva === 0 || r.tasa_iva === 16)) errorRenglon(`Tasa de IVA rara: ${r.tasa_iva}`);

    const importeEsperado = r2(r.cant * r.precio_unitario);
    const dImporte = dif(importeEsperado, r.importe);
    if (dImporte > TOL_REDONDEO) {
      errorRenglon(`Importe ${r.importe.toFixed(2)} no cuadra con cant x precio (${importeEsperado.toFixed(2)})`);
    } else if (dImporte > TOL_EXACTA) {
      avisoRenglon(`Redondeo impreso en el importe (${r.importe.toFixed(2)} vs ${importeEsperado.toFixed(2)})`);
    }

    if (dif(r.importe - r.descuento, r.subtotal) > TOL_REDONDEO) {
      errorRenglon("El subtotal no cuadra con importe menos descuento");
    }
    const ivaEsperado = r2(r.subtotal * (r.tasa_iva / 100));
    const dIva = dif(ivaEsperado, r.iva);
    if (dIva > TOL_REDONDEO) {
      errorRenglon(`IVA ${r.iva.toFixed(2)} no cuadra con ${r.tasa_iva}% (${ivaEsperado.toFixed(2)})`);
    } else if (dIva > TOL_EXACTA) {
      avisoRenglon(`Redondeo impreso en el IVA (${r.iva.toFixed(2)} vs ${ivaEsperado.toFixed(2)})`);
    }
    if (dif(r.subtotal + r.iva, r.total) > TOL_REDONDEO) {
      errorRenglon("El total no cuadra con subtotal mas IVA");
    }
    if (r.piezas_dudoso) {
      avisoRenglon("Piezas por caja por confirmar");
    }
  });

  const compararTotal = (nombre: string, calculado: number, impreso: number | undefined) => {
    if (impreso === undefined || !Number.isFinite(impreso)) {
      avisos.push({ nivel: "aviso", mensaje: `La factura no trae ${nombre} impreso; se usa la suma de renglones` });
      totalesOk = false;
      return;
    }
    const d = dif(calculado, impreso);
    if (d > TOL_REDONDEO) {
      avisos.push({ nivel: "error", mensaje: `${nombre}: suma ${calculado.toFixed(2)} vs impreso ${impreso.toFixed(2)}` });
      totalesOk = false;
    } else if (d > TOL_EXACTA) {
      avisos.push({ nivel: "aviso", mensaje: `Redondeo impreso en ${nombre} (${impreso.toFixed(2)} vs ${calculado.toFixed(2)})` });
    }
  };

  compararTotal("subtotal", r2(sumas.subtotal), factura.totales.subtotal);
  compararTotal("IVA", r2(sumas.iva), factura.totales.iva);
  compararTotal("total", r2(sumas.total), factura.totales.total);
  if (factura.totales.cantidad !== undefined) {
    compararTotal("cantidad", r2(sumas.cant), factura.totales.cantidad);
  }

  return { avisos, renglonesConError, totalesOk };
}
