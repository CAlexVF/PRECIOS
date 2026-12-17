/**
 * Reglas de piezas por caja de la tienda (confirmadas por Alex).
 * piezas_por_caja = cuantas unidades de venta trae UNA unidad del ticket.
 */

export interface ReglaPiezas {
  piezas: number;
  regla: string;
  dudoso: boolean;
}

function normalizar(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/\s+/g, " ")
    .trim();
}

// El formato A/B puede venir con unidad (UD, PZ, GR...) o solo como "12/80".
const PATRON = /(\d+)\s*\/\s*(\d+)(?:\s*(UD|PZ|GR|G|KG|ML|LT|L)\b)?/;
const UNIDADES_PESO_VOLUMEN = new Set(["GR", "G", "KG", "ML", "LT", "L"]);

export function piezasPorDescripcion(descripcion: string, unidad = ""): ReglaPiezas {
  const desc = normalizar(descripcion);
  const uni = normalizar(unidad);
  const m = PATRON.exec(desc);
  if (!m) {
    return { piezas: 1, regla: "sin patron", dudoso: true };
  }
  const a = Number(m[1]);
  const b = Number(m[2]);
  const tamano = m[3] ?? "UD";

  // 1) Peso o volumen: "N/TAMANO" = N piezas por caja/unidad.
  if (UNIDADES_PESO_VOLUMEN.has(tamano)) {
    return { piezas: a, regla: `a/tamano = a piezas (${a})`, dudoso: false };
  }

  // 2) Reglas por producto confirmadas por Alex.
  if (/CHAROLA|PLATO/.test(desc)) {
    return {
      piezas: a,
      regla: `charola/plato a/b UD: a paquetes por unidad; paquete de ${b} platos (${a})`,
      dudoso: false,
    };
  }
  if (/NESCAFE|CAFE/.test(desc)) {
    return {
      piezas: a * b,
      regla: `cafe a/b UD: a cajitas x b sobres = ${a} x ${b} = ${a * b} sobres`,
      dudoso: false,
    };
  }
  if (/PANAL/.test(desc)) {
    return {
      piezas: a,
      regla: `panal a/b UD: se vende por paquete; a = ${a} paquetes por caja`,
      dudoso: false,
    };
  }
  if (/PAPEL HIGIENICO|PAPEL/.test(desc)) {
    return {
      piezas: a,
      regla: `papel a/b UD: se vende por subpaquete de ${b} rollos; a = ${a} subpaquetes`,
      dudoso: false,
    };
  }
  if (/JABON/.test(desc) && tamano === "PZ") {
    return {
      piezas: a * b,
      regla: `jabon a/b PZ: pieza individual = ${a} x ${b} = ${a * b}`,
      dudoso: false,
    };
  }

  // 3) Presentacion "A/1 PZ" o "A/1 UD": A piezas individuales (ej. veladoras 20/1 PZ).
  if (b === 1) {
    return { piezas: a, regla: `${a}/1 ${tamano} = ${a} piezas`, dudoso: false };
  }

  // 4) Cigarros y similares "1/10 UD" = b piezas.
  if (a === 1) {
    return { piezas: b, regla: `1/${b} ${tamano} = ${b} piezas`, dudoso: false };
  }

  // 5) Producto nuevo con patron no reconocido (ej. toallitas 12/80 UD):
  //    no se multiplica A x B. Se asume que se vende por paquete/unidad de venta
  //    y que A es la cantidad de paquetes por caja. Queda dudoso y editable.
  return {
    piezas: a,
    regla: `patron ${a}/${b} ${tamano} no reconocido; se asume ${a} paquetes por caja, revisar`,
    dudoso: true,
  };
}
