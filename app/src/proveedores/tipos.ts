import type { Aprendizaje } from "../dominio/aprendizaje";
import type { Factura, FotoFactura, IdProveedor, ResultadoExtraccion } from "../dominio/tipos";

export class ErrorExtraccion extends Error {
  constructor(mensaje: string, public codigo?: string) {
    super(mensaje);
    this.name = "ErrorExtraccion";
  }
}

export interface EstadoProveedor {
  ok: boolean;
  motivo?: string;
}

export interface OpcionesExtraccion {
  /** Correcciones guardadas por producto; mandan sobre la sugerencia automatica. */
  aprendizaje?: Aprendizaje;
}

/** Interfaz comun para extraer la factura: local (ML Kit) o Gemini. */
export interface ProveedorExtraccion {
  id: IdProveedor;
  nombre: string;
  disponible(): Promise<EstadoProveedor>;
  extraer(fotos: FotoFactura[], opciones?: OpcionesExtraccion): Promise<ResultadoExtraccion>;
}

export function facturaVacia(): Factura {
  return {
    proveedor: "",
    fecha: "",
    folio: "",
    totales: { subtotal: 0, iva: 0, total: 0 },
    renglones: [],
  };
}
