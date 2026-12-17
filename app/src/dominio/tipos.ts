export type Confianza = "alta" | "media" | "baja";

/** Un renglon de la factura tal como se imprime (con IVA incluido en total). */
export interface Renglon {
  n?: number;
  codigo: string;
  descripcion: string;
  unidad: string;
  cant: number;
  /** Cantidad del ticket: puede ser lotes o cajas, no piezas individuales. */
  precio_unitario: number;
  importe: number;
  descuento: number;
  subtotal: number;
  /** 16 o 0. */
  tasa_iva: number;
  iva: number;
  /** TOTAL del renglon con IVA. */
  total: number;
  /** Unidades de venta que trae UNA unidad del ticket (ej. 10 paquetes). */
  piezas_por_caja: number;
  piezas_regla: string;
  piezas_dudoso?: boolean;
  /** Monto fijo en pesos que se suma al precio calculado (despues del margen y redondeo). */
  agregado_fijo?: number;
  nota?: string;
  confianza?: Confianza;
}

export interface Totales {
  subtotal: number;
  iva: number;
  total: number;
  cantidad?: number;
}

export interface Factura {
  proveedor: string;
  fecha: string;
  folio: string;
  totales: Totales;
  renglones: Renglon[];
}

/** Renglon con los precios de venta ya calculados para la lista. */
export interface RenglonCalculado extends Renglon {
  /** TOTAL / (cant x piezas_por_caja). */
  costo_unidad_venta: number | null;
  margen: number;
  /** Precio con margen y redondeo, sin el agregado fijo. */
  precio_calculado: number | null;
  /** Agregado fijo aplicado (0 si no hay). */
  agregado_fijo: number;
  /** Precio final de venta: precio_calculado + agregado_fijo. */
  precio_venta: number | null;
  avisos: string[];
}

export interface FotoFactura {
  uri: string;
  base64?: string;
  mime: string;
}

export type IdProveedor = "local" | "gemini";

export interface ResultadoExtraccion {
  factura: Factura;
  proveedor: IdProveedor;
  avisos: string[];
  texto_ocr?: string;
}
