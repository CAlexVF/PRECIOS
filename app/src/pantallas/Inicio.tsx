import * as ImagePicker from "expo-image-picker";
import React from "react";
import { Alert, Image, Pressable, ScrollView, Text, View } from "react-native";

import type { FotoFactura } from "../dominio/tipos";
import { colores, estilos } from "../ui/estilos";

interface Props {
  fotos: FotoFactura[];
  extrayendo: boolean;
  error: string | null;
  onAgregarFotos: (fotos: FotoFactura[]) => void;
  onQuitarFoto: (indice: number) => void;
  onExtraer: () => void;
  onIrAConfig: () => void;
}

function fotoDesdeAsset(a: ImagePicker.ImagePickerAsset): FotoFactura {
  return {
    uri: a.uri,
    base64: a.base64 ?? undefined,
    mime: a.mimeType ?? "image/jpeg",
  };
}

export function Inicio({
  fotos,
  extrayendo,
  error,
  onAgregarFotos,
  onQuitarFoto,
  onExtraer,
  onIrAConfig,
}: Props) {
  const tomarFoto = async () => {
    const permiso = await ImagePicker.requestCameraPermissionsAsync();
    if (!permiso.granted) {
      Alert.alert("Falta permiso", "La app necesita permiso para usar la camara.");
      return;
    }
    const res = await ImagePicker.launchCameraAsync({
      mediaTypes: ["images"],
      quality: 0.8,
      base64: true,
    });
    if (!res.canceled && res.assets?.length) {
      onAgregarFotos(res.assets.map(fotoDesdeAsset));
    }
  };

  const elegirGaleria = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      quality: 0.8,
      base64: true,
      allowsMultipleSelection: true,
    });
    if (!res.canceled && res.assets?.length) {
      onAgregarFotos(res.assets.map(fotoDesdeAsset));
    }
  };

  return (
    <ScrollView contentContainerStyle={estilos.contenido}>
      <Text style={estilos.titulo}>Nueva factura</Text>
      <Text style={estilos.subtitulo}>
        Toma una foto derecha, con buena luz y sin sombras. Puedes agregar varias fotos.
      </Text>

      <View style={estilos.tarjeta}>
        <Text style={estilos.texto}>
          Método de extracción: <Text style={{ fontWeight: "700" }}>Gemini, por internet</Text>
        </Text>
        <Text style={{ color: colores.suave, fontSize: 12, marginTop: 4 }}>
          La app usa Gemini para leer la factura. Necesita internet y tu llave de Gemini.
        </Text>
        <Pressable style={estilos.botonSecundario} onPress={onIrAConfig}>
          <Text style={estilos.botonSecundarioTexto}>Configurar Gemini</Text>
        </Pressable>
      </View>

      <Pressable style={estilos.boton} onPress={tomarFoto}>
        <Text style={estilos.botonTexto}>Tomar foto</Text>
      </Pressable>
      <Pressable style={estilos.botonSecundario} onPress={elegirGaleria}>
        <Text style={estilos.botonSecundarioTexto}>Elegir de la galería</Text>
      </Pressable>

      {fotos.length > 0 && (
        <View style={{ marginTop: 16 }}>
          <Text style={estilos.etiqueta}>Fotos agregadas ({fotos.length})</Text>
          {fotos.map((f, i) => (
            <View key={`${f.uri}-${i}`} style={[estilos.tarjeta, { flexDirection: "row", alignItems: "center" }]}>
              <Image
                source={{ uri: f.uri }}
                style={{ width: 56, height: 70, borderRadius: 6, marginRight: 10, backgroundColor: "#eee" }}
              />
              <Text style={[estilos.texto, { flex: 1 }]}>Foto {i + 1}</Text>
              <Pressable
                style={[estilos.botonChico, { marginRight: 0, borderColor: colores.errorBorde }]}
                onPress={() => onQuitarFoto(i)}
              >
                <Text style={[estilos.botonChicoTexto, { color: colores.errorTexto }]}>Quitar</Text>
              </Pressable>
            </View>
          ))}
        </View>
      )}

      {error ? (
        <View style={[estilos.errorCaja, { marginTop: 12 }]}>
          <Text style={estilos.errorTexto}>{error}</Text>
          {!extrayendo && (
            <>
              <Pressable style={estilos.botonSecundario} onPress={onExtraer}>
                <Text style={estilos.botonSecundarioTexto}>Reintentar</Text>
              </Pressable>
              <Pressable style={estilos.botonSecundario} onPress={onIrAConfig}>
                <Text style={estilos.botonSecundarioTexto}>Abrir Configuración</Text>
              </Pressable>
            </>
          )}
        </View>
      ) : null}

      <Pressable
        style={[estilos.boton, (extrayendo || fotos.length === 0) && { opacity: 0.45 }]}
        onPress={onExtraer}
        disabled={extrayendo}
      >
        <Text style={estilos.botonTexto}>{extrayendo ? "Extrayendo..." : "Extraer renglones"}</Text>
      </Pressable>
    </ScrollView>
  );
}
