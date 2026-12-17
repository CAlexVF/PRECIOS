import type { Factura, RenglonCalculado } from "../dominio/tipos";

export interface DatosPdf {
  titulo: string;
  tienda: string;
  pie: string;
  fecha: string;
  factura: Factura;
  renglones: RenglonCalculado[];
  incluirCostoCaja: boolean;
}

const MESES = [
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

/** Nombre del archivo PDF: "precios abarrotera 16-diciembre-2026.pdf". */
export function nombreArchivoPdf(fecha: Date = new Date()): string {
  const dia = fecha.getDate();
  const mes = MESES[fecha.getMonth()] ?? "enero";
  const anio = fecha.getFullYear();
  return `precios abarrotera ${dia}-${mes}-${anio}.pdf`;
}

function escapar(texto: string): string {
  return String(texto ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function dinero(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return "-";
  return `$${n.toFixed(2)}`;
}

/** Costo de la caja/unidad del ticket con IVA: TOTAL del renglon / cant. */
function costoPorCaja(r: RenglonCalculado): number | null {
  if (!(r.cant > 0)) return null;
  return r.total / r.cant;
}

export function generarHtmlPdf(d: DatosPdf): string {
  const hayAgregado = d.renglones.some((r) => (r.agregado_fijo ?? 0) > 0);
  const filas = d.renglones
    .map((r, i) => {
      const clase = i % 2 === 1 ? ' class="par"' : "";
      const costo = d.incluirCostoCaja
        ? `<td class="num">${escapar(dinero(costoPorCaja(r)))}</td>`
        : "";
      const agregado = hayAgregado
        ? `<td class="num">${escapar(dinero(r.agregado_fijo ?? 0))}</td>`
        : "";
      return (
        `<tr${clase}>` +
        `<td>${escapar(r.codigo)}</td>` +
        `<td>${escapar(r.descripcion)}</td>` +
        `<td class="num">${escapar(String(r.piezas_por_caja))}</td>` +
        costo +
        agregado +
        `<td class="num fuerte">${escapar(dinero(r.precio_venta))}</td>` +
        `</tr>`
      );
    })
    .join("\n");

  const encabezadoCosto = d.incluirCostoCaja ? '<th class="num">Costo caja</th>' : "";
  const encabezadoAgregado = hayAgregado ? '<th class="num">Agregado fijo</th>' : "";
  const tienda = d.tienda.trim() ? `<p class="tienda">${escapar(d.tienda.trim())}</p>` : "";
  const pie = d.pie.trim() ? `<p class="pie">${escapar(d.pie.trim())}</p>` : "";
  const subtitulo = [
    d.factura.proveedor ? escapar(d.factura.proveedor) : "",
    d.factura.folio ? `Folio ${escapar(d.factura.folio)}` : "",
    d.factura.fecha ? `Fecha factura ${escapar(d.factura.fecha)}` : "",
  ]
    .filter(Boolean)
    .join(" · ");

  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<title>${escapar(d.titulo || "Precios de venta")}</title>
<style>
  @page { size: letter; margin: 14mm; }
  body { font-family: Arial, Helvetica, sans-serif; color: #111; font-size: 11px; margin: 0; }
  h1 { font-size: 22px; margin: 0 0 4px 0; }
  .tienda { font-size: 15px; margin: 0 0 4px 0; font-weight: bold; }
  .subtitulo { color: #444; font-size: 10px; margin: 0 0 10px 0; }
  .fecha { color: #444; font-size: 10px; margin: 0 0 12px 0; }
  table { width: 100%; border-collapse: collapse; }
  th { background: #333; color: #fff; text-align: left; padding: 5px 6px; font-size: 11px; }
  td { padding: 4px 6px; border-bottom: 1px solid #ccc; vertical-align: top; }
  th.num, td.num { text-align: right; white-space: nowrap; }
  tr.par td { background: #eeeeee; }
  td.fuerte { font-weight: bold; }
  .pie { margin-top: 14px; font-size: 10px; color: #333; border-top: 1px solid #999; padding-top: 6px; }
  .generado { margin-top: 6px; font-size: 9px; color: #666; }
</style>
</head>
<body>
  <h1>${escapar(d.titulo || "Precios de venta")}</h1>
  ${tienda}
  ${subtitulo ? `<p class="subtitulo">${subtitulo}</p>` : ""}
  <table>
    <thead>
      <tr>
        <th>Código</th>
        <th>Descripción</th>
        <th class="num">Piezas</th>
        ${encabezadoCosto}
        ${encabezadoAgregado}
        <th class="num">Precio venta</th>
      </tr>
    </thead>
    <tbody>
${filas}
    </tbody>
  </table>
  ${pie}
  <p class="generado">Generado el ${escapar(d.fecha)}</p>
</body>
</html>`;
}
