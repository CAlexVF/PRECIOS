import { aplicarAprendizaje } from "../../dominio/aprendizaje";
import type { Factura, ResultadoExtraccion, Renglon } from "../../dominio/tipos";
import { ErrorExtraccion, type ProveedorExtraccion } from "../tipos";

import { ocrLocalDisponible, reconocerTexto } from "./ocr";
import { parsearFactura } from "./parsear";

/** Proveedor local: ML Kit OCR en el telefono + lector de filas. */
export function crearProveedorLocal(): ProveedorExtraccion {
  return {
    id: "local",
    nombre: "Local (ML Kit, gratis)",
    async disponible() {
      return ocrLocalDisponible();
    },
    async extraer(fotos, opciones): Promise<ResultadoExtraccion> {
      if (fotos.length === 0) {
        throw new ErrorExtraccion("Agrega al menos una foto de la factura.", "fotos");
      }
      const avisos: string[] = [];
      const renglones: Renglon[] = [];
      const textos: string[] = [];
      let proveedor = "";
      let fecha = "";
      let folio = "";
      let totales: Factura["totales"] | null = null;

      for (let i = 0; i < fotos.length; i++) {
        const { lineas, texto } = await reconocerTexto(fotos[i].uri, { mime: fotos[i].mime });
        textos.push(texto);
        const r = parsearFactura(lineas);
        const prefijo = fotos.length > 1 ? `Foto ${i + 1}: ` : "";
        for (const a of r.avisos) avisos.push(prefijo + a);
        for (const renglon of r.factura.renglones) {
          renglones.push({ ...renglon, n: renglones.length + 1 });
        }
        if (!proveedor && r.factura.proveedor && r.factura.proveedor !== "Proveedor no identificado") {
          proveedor = r.factura.proveedor;
        }
        if (!fecha && r.factura.fecha) fecha = r.factura.fecha;
        if (!folio && r.factura.folio) folio = r.factura.folio;
        if (r.factura.renglones.length > 0) totales = r.factura.totales;
      }

      if (renglones.length === 0) {
        avisos.push("No se encontro ningun renglon. Prueba con una foto mas derecha, con mas luz o cambia a Gemini.");
      }
      const sumaSubtotal = renglones.reduce((s, r) => s + r.subtotal, 0);
      const sumaIva = renglones.reduce((s, r) => s + r.iva, 0);
      const sumaTotal = renglones.reduce((s, r) => s + r.total, 0);
      const factura: Factura = {
        proveedor: proveedor || "Proveedor no identificado",
        fecha,
        folio,
        totales: totales ?? {
          subtotal: Math.round(sumaSubtotal * 100) / 100,
          iva: Math.round(sumaIva * 100) / 100,
          total: Math.round(sumaTotal * 100) / 100,
        },
        renglones,
      };
      return {
        factura: aplicarAprendizaje(factura, opciones?.aprendizaje ?? {}),
        proveedor: "local",
        avisos,
        texto_ocr: textos.join("\n\n"),
      };
    },
  };
}
