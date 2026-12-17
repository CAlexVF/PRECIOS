import { File, Paths } from "expo-file-system";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import React, { useState } from "react";
import { Alert, Pressable, ScrollView, Text, View } from "react-native";

import type { Factura, RenglonCalculado } from "../dominio/tipos";
import type { Ajustes } from "../servicios/ajustes";
import { generarHtmlPdf, nombreArchivoPdf } from "../servicios/pdf";
import { colores, estilos } from "../ui/estilos";

interface Props {
  factura: Factura;
  renglones: RenglonCalculado[];
  ajustes: Ajustes;
  hayErrores: boolean;
  onVolverRevision: () => void;
}

function fechaCorta(d: Date = new Date()): string {
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
}

function dinero(n: number | null): string {
  if (n === null || !Number.isFinite(n)) return "-";
  return `$${n.toFixed(2)}`;
}

export function Lista({ factura, renglones, ajustes, hayErrores, onVolverRevision }: Props) {
  const [trabajando, setTrabajando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const compartirPdf = async () => {
    setTrabajando(true);
    setError(null);
    try {
      const ahora = new Date();
      const nombre = nombreArchivoPdf(ahora);
      const html = generarHtmlPdf({
        titulo: ajustes.pdfTitulo,
        tienda: ajustes.pdfTienda,
        pie: ajustes.pdfPie,
        fecha: fechaCorta(ahora),
        factura,
        renglones,
        incluirCostoCaja: ajustes.incluirCostoCaja,
      });
      const { uri } = await Print.printToFileAsync({ html });
      const archivo = new File(Paths.cache, nombre);
      if (archivo.exists) archivo.delete();
      await new File(uri).copy(archivo);
      const uriPdf = archivo.uri;
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uriPdf, {
          mimeType: "application/pdf",
          dialogTitle: "Lista de precios",
          UTI: "com.adobe.pdf",
        });
      } else {
        Alert.alert("PDF generado", `Se guardo en: ${uriPdf}`);
      }
    } catch (e) {
      setError(`No se pudo generar el PDF: ${String((e as Error)?.message ?? e)}`);
    } finally {
      setTrabajando(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={estilos.contenido}>
      <Text style={estilos.titulo}>{ajustes.pdfTitulo || "Precios de venta"}</Text>
      {ajustes.pdfTienda.trim() ? <Text style={estilos.subtitulo}>{ajustes.pdfTienda.trim()}</Text> : null}
      <Text style={estilos.subtitulo}>
        {renglones.length} renglones · Generado el {fechaCorta()}
      </Text>

      {hayErrores ? (
        <View style={estilos.errorCaja}>
          <Text style={estilos.errorTexto}>
            La factura todavía tiene cifras que no cuadran. Puedes generar el PDF, pero conviene corregirlas en Revisión.
          </Text>
        </View>
      ) : null}

      <View style={[estilos.tarjeta, { padding: 0 }]}>
        <View style={[estilos.filaTabla, { backgroundColor: "#333" }]}>
          <Text style={{ color: "#fff", width: 62, fontWeight: "700", fontSize: 12 }}>Código</Text>
          <Text style={{ color: "#fff", flex: 1, fontWeight: "700", fontSize: 12 }}>Descripción</Text>
          {ajustes.incluirCostoCaja ? (
            <Text style={{ color: "#fff", width: 66, fontWeight: "700", fontSize: 12, textAlign: "right" }}>Costo caja</Text>
          ) : null}
          <Text style={{ color: "#fff", width: 70, fontWeight: "700", fontSize: 12, textAlign: "right" }}>Precio</Text>
        </View>
        {renglones.map((r, i) => (
          <View key={`${r.codigo}-${i}`} style={[estilos.filaTabla, i % 2 === 1 && estilos.filaTablaPar]}>
            <Text style={{ width: 62, fontSize: 12, color: colores.texto }}>{r.codigo}</Text>
            <Text style={{ flex: 1, fontSize: 12, color: colores.texto }}>
              {r.descripcion}
              <Text style={{ color: colores.suave }}> · {r.piezas_por_caja} pz</Text>
              {r.agregado_fijo > 0 ? (
                <Text style={{ color: colores.suave }}> · +{dinero(r.agregado_fijo)} fijo</Text>
              ) : null}
            </Text>
            {ajustes.incluirCostoCaja ? (
              <Text style={{ width: 66, fontSize: 12, textAlign: "right", color: colores.texto }}>
                {r.cant > 0 ? dinero(r.total / r.cant) : "-"}
              </Text>
            ) : null}
            <Text style={{ width: 70, fontSize: 12, textAlign: "right", fontWeight: "700", color: colores.texto }}>
              {dinero(r.precio_venta)}
            </Text>
          </View>
        ))}
      </View>

      {error ? (
        <View style={estilos.errorCaja}>
          <Text style={estilos.errorTexto}>{error}</Text>
        </View>
      ) : null}

      <Text style={estilos.subtitulo}>Archivo: {nombreArchivoPdf()}</Text>
      <Pressable
        style={[estilos.boton, trabajando && { opacity: 0.5 }]}
        onPress={compartirPdf}
        disabled={trabajando}
      >
        <Text style={estilos.botonTexto}>{trabajando ? "Generando PDF..." : "Generar PDF y compartir"}</Text>
      </Pressable>
      <Pressable style={estilos.botonSecundario} onPress={onVolverRevision}>
        <Text style={estilos.botonSecundarioTexto}>Volver a Revisión</Text>
      </Pressable>
    </ScrollView>
  );
}
