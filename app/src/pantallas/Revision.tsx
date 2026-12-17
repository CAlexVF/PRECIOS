import React, { useMemo, useState } from "react";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";

import { OPCIONES_REDONDEO, calcularRenglon, recalcularRenglon, type Redondeo } from "../dominio/precios";
import { piezasPorDescripcion } from "../dominio/piezas";
import type { Factura, IdProveedor, Renglon } from "../dominio/tipos";
import { validarFactura } from "../dominio/validacion";
import { colores, estilos } from "../ui/estilos";

interface Props {
  factura: Factura;
  margenes: number[];
  redondeo: Redondeo;
  origen: IdProveedor;
  avisosExtraccion: string[];
  onCambiarRenglon: (i: number, r: Renglon) => void;
  onCambiarMargen: (i: number, margen: number) => void;
  onAplicarMargenGeneral: (margen: number) => void;
  onCambiarRedondeo: (r: Redondeo) => void;
  onIrALista: () => void;
}

function numeroDeTexto(texto: string): number | null {
  const n = Number(texto.replace(",", "."));
  return Number.isFinite(n) && n >= 0 ? n : null;
}

function dinero(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return "-";
  return `$${n.toFixed(2)}`;
}

/** Campo de agregado fijo: acepta decimales y guarda en cada cambio. */
function CampoAgregado({ valor, onCambiar }: { valor: number; onCambiar: (n: number) => void }) {
  const [texto, setTexto] = useState(valor > 0 ? String(valor) : "0");
  const cambiar = (t: string) => {
    const limpio = t.replace(",", ".").replace(/[^0-9.]/g, "");
    setTexto(limpio);
    if (limpio.trim() === "") {
      onCambiar(0);
      return;
    }
    const n = Number(limpio);
    if (Number.isFinite(n) && n >= 0) onCambiar(Math.round(n * 100) / 100);
  };
  const terminar = () => {
    if (texto.trim() === "") {
      setTexto("0");
      onCambiar(0);
      return;
    }
    const n = Number(texto);
    if (!Number.isFinite(n) || n < 0) {
      setTexto("0");
      onCambiar(0);
      return;
    }
    const redondeado = Math.round(n * 100) / 100;
    setTexto(redondeado > 0 ? String(redondeado) : "0");
  };
  return (
    <TextInput
      style={estilos.input}
      value={texto}
      onChangeText={cambiar}
      onBlur={terminar}
      keyboardType="decimal-pad"
      placeholder="0"
    />
  );
}

export function Revision({
  factura,
  margenes,
  redondeo,
  origen,
  avisosExtraccion,
  onCambiarRenglon,
  onCambiarMargen,
  onAplicarMargenGeneral,
  onCambiarRedondeo,
  onIrALista,
}: Props) {
  const validacion = useMemo(() => validarFactura(factura), [factura]);
  const [margenGeneral, setMargenGeneral] = useState("25");

  const erroresPorRenglon = useMemo(() => {
    const mapa = new Map<number, string[]>();
    for (const a of validacion.avisos) {
      if (a.renglon === undefined) continue;
      const lista = mapa.get(a.renglon) ?? [];
      lista.push(a.mensaje);
      mapa.set(a.renglon, lista);
    }
    return mapa;
  }, [validacion]);

  const avisosGenerales = validacion.avisos.filter((a) => a.renglon === undefined);
  const hayError = validacion.renglonesConError.length > 0 || !validacion.totalesOk;

  const aplicarMargenGeneral = () => {
    const n = numeroDeTexto(margenGeneral);
    if (n !== null) onAplicarMargenGeneral(n);
  };

  const editarNumero = (i: number, campo: "cant" | "precio_unitario" | "total", texto: string) => {
    const v = numeroDeTexto(texto);
    if (v === null) return;
    const r = factura.renglones[i];
    if (campo === "cant") {
      onCambiarRenglon(i, recalcularRenglon({ ...r, cant: v }));
    } else if (campo === "precio_unitario") {
      onCambiarRenglon(i, recalcularRenglon({ ...r, precio_unitario: v }));
    } else {
      const subtotal = r.tasa_iva > 0 ? Math.round((v / (1 + r.tasa_iva / 100)) * 100) / 100 : v;
      const iva = Math.round((v - subtotal) * 100) / 100;
      const importe = Math.round((subtotal + r.descuento) * 100) / 100;
      onCambiarRenglon(i, { ...r, total: v, subtotal, iva, importe });
    }
  };

  const cambiarPiezas = (i: number, texto: string) => {
    const v = numeroDeTexto(texto);
    if (v === null) return;
    const r = factura.renglones[i];
    onCambiarRenglon(i, {
      ...r,
      piezas_por_caja: Math.max(0, Math.round(v)),
      piezas_regla: "manual",
      piezas_dudoso: undefined,
    });
  };

  const autoPiezas = (i: number) => {
    const r = factura.renglones[i];
    const pz = piezasPorDescripcion(r.descripcion, r.unidad);
    onCambiarRenglon(i, {
      ...r,
      piezas_por_caja: pz.piezas,
      piezas_regla: pz.regla,
      piezas_dudoso: pz.dudoso || undefined,
    });
  };

  const confirmarPiezas = (i: number) => {
    const r = factura.renglones[i];
    onCambiarRenglon(i, {
      ...r,
      piezas_regla: "confirmado",
      piezas_dudoso: undefined,
    });
  };

  const cambiarTasa = (i: number) => {
    const r = factura.renglones[i];
    onCambiarRenglon(i, recalcularRenglon({ ...r, tasa_iva: r.tasa_iva === 16 ? 0 : 16 }));
  };

  return (
    <ScrollView contentContainerStyle={estilos.contenido}>
      <Text style={estilos.titulo}>Revisión</Text>
      <Text style={estilos.subtitulo}>
        {origen === "local" ? "Extraida con OCR local (ML Kit)" : "Extraida con Gemini"} ·{" "}
        {factura.proveedor || "Proveedor sin nombre"}
        {factura.folio ? ` · Folio ${factura.folio}` : ""}
      </Text>

      {avisosExtraccion.length > 0 && (
        <View style={estilos.avisoCaja}>
          {avisosExtraccion.map((a, i) => (
            <Text key={i} style={estilos.texto}>
              • {a}
            </Text>
          ))}
        </View>
      )}

      {hayError ? (
        <View style={estilos.errorCaja}>
          <Text style={estilos.errorTexto}>
            Hay {validacion.renglonesConError.length || "varias"} cifras que no cuadran. Revisa los renglones marcados.
          </Text>
        </View>
      ) : (
        <View style={estilos.okCaja}>
          <Text style={estilos.texto}>
            La aritmetica cuadra con los totales impresos (tolera redondeos de centavos).
          </Text>
        </View>
      )}
      {avisosGenerales.map((a, i) => (
        <Text key={i} style={[estilos.texto, { marginBottom: 4, color: a.nivel === "error" ? colores.errorTexto : colores.suave }]}>
          • {a.mensaje}
        </Text>
      ))}

      <View style={estilos.tarjeta}>
        <Text style={estilos.etiqueta}>Margen general (%)</Text>
        <View style={estilos.fila}>
          <TextInput
            style={[estilos.input, estilos.inputChico, { marginRight: 8 }]}
            value={margenGeneral}
            onChangeText={setMargenGeneral}
            keyboardType="decimal-pad"
          />
          <Pressable style={[estilos.botonSecundario, { marginTop: 0 }]} onPress={aplicarMargenGeneral}>
            <Text style={estilos.botonSecundarioTexto}>Aplicar a todos</Text>
          </Pressable>
        </View>
        <Text style={estilos.etiqueta}>Redondeo</Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
          {OPCIONES_REDONDEO.map((o) => (
            <Pressable
              key={o.valor}
              style={[
                estilos.botonChico,
                { marginBottom: 6 },
                redondeo === o.valor && { borderColor: colores.primario, backgroundColor: "#eaf1ff" },
              ]}
              onPress={() => onCambiarRedondeo(o.valor)}
            >
              <Text style={estilos.botonChicoTexto}>{o.etiqueta}</Text>
            </Pressable>
          ))}
        </View>
      </View>

      {factura.renglones.map((r, i) => {
        const margen = margenes[i] ?? 25;
        const c = calcularRenglon(r, margen, redondeo);
        const n = r.n ?? i + 1;
        const errores = erroresPorRenglon.get(n) ?? [];
        const conError = validacion.renglonesConError.includes(n);
        return (
          <View
            key={`${factura.folio}-${n}-${r.codigo}-${i}`}
            style={[estilos.tarjeta, conError && { borderColor: colores.errorBorde }]}
          >
            <View style={[estilos.fila, { justifyContent: "space-between", marginBottom: 6 }]}>
              <Text style={{ fontWeight: "700", fontSize: 15, color: colores.texto }}>Renglón {n}</Text>
              {conError ? (
                <Text style={{ color: colores.errorTexto, fontWeight: "700" }}>REVISAR</Text>
              ) : r.piezas_dudoso ? (
                <Text style={{ color: colores.avisoBorde, fontWeight: "700" }}>PIEZAS POR CONFIRMAR</Text>
              ) : null}
            </View>

            <Text style={estilos.etiqueta}>Código</Text>
            <TextInput
              style={estilos.input}
              value={r.codigo}
              onChangeText={(v) => onCambiarRenglon(i, { ...r, codigo: v })}
              autoCapitalize="none"
            />
            <Text style={estilos.etiqueta}>Descripción</Text>
            <TextInput
              style={estilos.input}
              value={r.descripcion}
              onChangeText={(v) => onCambiarRenglon(i, { ...r, descripcion: v })}
              multiline
            />

            <View style={[estilos.fila, { marginTop: 8 }]}>
              <View style={{ flex: 1, marginRight: 8 }}>
                <Text style={estilos.etiqueta}>Cantidad (lotes/cajas)</Text>
                <TextInput
                  style={estilos.input}
                  value={String(r.cant)}
                  onChangeText={(v) => editarNumero(i, "cant", v)}
                  keyboardType="decimal-pad"
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={estilos.etiqueta}>Precio unitario</Text>
                <TextInput
                  style={estilos.input}
                  value={String(r.precio_unitario)}
                  onChangeText={(v) => editarNumero(i, "precio_unitario", v)}
                  keyboardType="decimal-pad"
                />
              </View>
            </View>

            <View style={[estilos.fila, { marginTop: 8 }]}>
              <View style={{ flex: 1, marginRight: 8 }}>
                <Text style={estilos.etiqueta}>Total del renglón (con IVA)</Text>
                <TextInput
                  style={estilos.input}
                  value={String(r.total)}
                  onChangeText={(v) => editarNumero(i, "total", v)}
                  keyboardType="decimal-pad"
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={estilos.etiqueta}>Piezas por caja</Text>
                <View style={estilos.fila}>
                  <TextInput
                    style={[estilos.input, { flex: 1, marginRight: 6 }]}
                    value={String(r.piezas_por_caja)}
                    onChangeText={(v) => cambiarPiezas(i, v)}
                    keyboardType="number-pad"
                  />
                  <Pressable style={[estilos.botonChico, { marginRight: 0 }]} onPress={() => autoPiezas(i)}>
                    <Text style={estilos.botonChicoTexto}>Auto</Text>
                  </Pressable>
                </View>
              </View>
            </View>
            <Text style={{ color: colores.suave, fontSize: 12, marginTop: 4 }}>
              Regla: {r.piezas_regla}
              {r.unidad ? ` · Unidad: ${r.unidad}` : ""}
            </Text>
            {r.piezas_dudoso && (
              <Pressable style={[estilos.botonChico, { marginTop: 6 }]} onPress={() => confirmarPiezas(i)}>
                <Text style={estilos.botonChicoTexto}>Confirmar {r.piezas_por_caja} piezas por caja</Text>
              </Pressable>
            )}

            <View style={[estilos.fila, { marginTop: 8, flexWrap: "wrap" }]}>
              <Pressable style={[estilos.botonChico, { marginBottom: 6 }]} onPress={() => cambiarTasa(i)}>
                <Text style={estilos.botonChicoTexto}>
                  {"IVA "}
                  {r.tasa_iva}% (toca para cambiar)
                </Text>
              </Pressable>
            </View>

            <Text style={{ color: colores.suave, fontSize: 12, marginTop: 2 }}>
              Importe {dinero(r.importe)} · Subtotal {dinero(r.subtotal)} · IVA {dinero(r.iva)} · Descuento {dinero(r.descuento)}
            </Text>

            <View style={[estilos.fila, { marginTop: 8 }]}>
              <View style={{ flex: 1, marginRight: 8 }}>
                <Text style={estilos.etiqueta}>Costo por unidad de venta</Text>
                <Text style={[estilos.texto, { fontWeight: "600" }]}>{dinero(c.costo_unidad_venta)}</Text>
              </View>
              <View style={{ width: 110 }}>
                <Text style={estilos.etiqueta}>Margen %</Text>
                <TextInput
                  style={estilos.input}
                  value={String(margen)}
                  onChangeText={(v) => {
                    const m = numeroDeTexto(v);
                    if (m !== null) onCambiarMargen(i, m);
                  }}
                  keyboardType="decimal-pad"
                />
              </View>
            </View>
            <View style={{ marginTop: 8 }}>
              <Text style={estilos.etiqueta}>Agregado fijo ($)</Text>
              <CampoAgregado
                valor={r.agregado_fijo ?? 0}
                onCambiar={(v) => onCambiarRenglon(i, { ...r, agregado_fijo: v })}
              />
              <Text style={{ color: colores.suave, fontSize: 12, marginTop: 4 }}>
                Monto fijo que se suma al precio calculado. Pon 0 para quitarlo.
              </Text>
            </View>
            <Text style={{ marginTop: 8, fontSize: 14, color: colores.texto }}>
              Precio calculado: {dinero(c.precio_calculado)} · Agregado fijo: {dinero(c.agregado_fijo)}
            </Text>
            <Text style={{ marginTop: 4, fontSize: 17, fontWeight: "800", color: colores.primario }}>
              Precio final de venta: {dinero(c.precio_venta)}
            </Text>

            {(errores.length > 0 || c.avisos.length > 0) && (
              <View style={[estilos.avisoCaja, { marginTop: 8, marginBottom: 0 }]}>
                {[...errores, ...c.avisos].map((m, k) => (
                  <Text key={k} style={[estilos.texto, { color: errores.length > 0 ? colores.errorTexto : colores.texto }]}>
                    • {m}
                  </Text>
                ))}
              </View>
            )}
          </View>
        );
      })}

      <Pressable style={estilos.boton} onPress={onIrALista}>
        <Text style={estilos.botonTexto}>Ver lista y PDF</Text>
      </Pressable>
    </ScrollView>
  );
}
