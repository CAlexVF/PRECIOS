import React, { useState } from "react";
import { Pressable, ScrollView, Switch, Text, TextInput, View } from "react-native";

import { OPCIONES_REDONDEO, type Redondeo } from "../dominio/precios";
import type { Ajustes } from "../servicios/ajustes";
import { colores, estilos } from "../ui/estilos";

interface Props {
  ajustes: Ajustes;
  llaveGuardada: boolean;
  onCambiar: (ajustes: Ajustes) => void;
  onGuardarLlave: (llave: string) => Promise<void>;
  onProbarLlave: (llave: string) => Promise<string>;
}

export function Config({ ajustes, llaveGuardada, onCambiar, onGuardarLlave, onProbarLlave }: Props) {
  const [llaveInput, setLlaveInput] = useState("");
  const [margenTexto, setMargenTexto] = useState(String(ajustes.margenInicial));
  const [mensaje, setMensaje] = useState<string | null>(null);
  const [probando, setProbando] = useState(false);

  const guardarMargen = () => {
    const n = Number(margenTexto.replace(",", "."));
    if (Number.isFinite(n) && n >= 0) {
      onCambiar({ ...ajustes, margenInicial: n });
      setMensaje(`Margen inicial guardado en ${n}%.`);
    } else {
      setMensaje("El margen debe ser un numero mayor o igual a cero.");
    }
  };

  const guardarLlave = async () => {
    const k = llaveInput.trim();
    if (!k) {
      setMensaje("Escribe la llave antes de guardar.");
      return;
    }
    await onGuardarLlave(k);
    setLlaveInput("");
    setMensaje("Llave guardada en el telefono. No se muestra por seguridad.");
  };

  const probar = async () => {
    setProbando(true);
    setMensaje(null);
    try {
      const res = await onProbarLlave(llaveInput.trim());
      setMensaje(res);
    } finally {
      setProbando(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={estilos.contenido}>
      <Text style={estilos.titulo}>Configuración</Text>

      <Text style={estilos.etiqueta}>Método de extracción</Text>
      <View style={estilos.opcionActiva}>
        <Text style={estilos.opcionTexto}>Gemini, por internet</Text>
        <Text style={{ color: colores.suave, marginTop: 4, fontSize: 12 }}>
          La app usa Gemini para leer las facturas. Necesita internet y tu llave de Gemini.
        </Text>
      </View>

      <Text style={estilos.etiqueta}>Llave de Gemini</Text>
      <TextInput
        style={estilos.input}
        value={llaveInput}
        onChangeText={setLlaveInput}
        placeholder={llaveGuardada ? "Llave guardada (escribe otra para reemplazar)" : "Pega aquí tu llave"}
        placeholderTextColor="#777"
        secureTextEntry
        autoCapitalize="none"
        autoCorrect={false}
      />
      <Text style={{ color: colores.suave, fontSize: 12, marginTop: 4 }}>
        {llaveGuardada
          ? "Hay una llave guardada de forma cifrada en el teléfono. No se muestra ni va dentro del APK."
          : "No hay llave guardada. Se necesita para leer las facturas con Gemini."}
      </Text>
      <View style={estilos.fila}>
        <Pressable style={[estilos.botonSecundario, { flex: 1, marginRight: 8 }]} onPress={guardarLlave}>
          <Text style={estilos.botonSecundarioTexto}>Guardar llave</Text>
        </Pressable>
        <Pressable style={[estilos.botonSecundario, { flex: 1, marginLeft: 8 }]} onPress={probar} disabled={probando}>
          <Text style={estilos.botonSecundarioTexto}>{probando ? "Probando..." : "Probar Gemini"}</Text>
        </Pressable>
      </View>

      <Text style={estilos.etiqueta}>Margen inicial (%)</Text>
      <View style={estilos.fila}>
        <TextInput
          style={[estilos.input, estilos.inputChico, { marginRight: 8 }]}
          value={margenTexto}
          onChangeText={setMargenTexto}
          keyboardType="decimal-pad"
        />
        <Pressable style={[estilos.botonSecundario, { marginTop: 0 }]} onPress={guardarMargen}>
          <Text style={estilos.botonSecundarioTexto}>Guardar margen</Text>
        </Pressable>
      </View>
      <Text style={{ color: colores.suave, fontSize: 12, marginTop: 4 }}>
        Se usa al extraer una factura nueva. Se puede cambiar en vivo en la pantalla de Revisión.
      </Text>

      <Text style={estilos.etiqueta}>Redondeo del precio de venta</Text>
      {OPCIONES_REDONDEO.map((o) => (
        <Pressable
          key={o.valor}
          style={[estilos.opcion, ajustes.redondeo === o.valor && estilos.opcionActiva]}
          onPress={() => onCambiar({ ...ajustes, redondeo: o.valor as Redondeo })}
        >
          <Text style={estilos.opcionTexto}>
            {ajustes.redondeo === o.valor ? "● " : "○ "}
            {o.etiqueta}
          </Text>
        </Pressable>
      ))}

      <Text style={estilos.etiqueta}>PDF: lista de precios</Text>
      <Text style={estilos.texto}>Título</Text>
      <TextInput
        style={estilos.input}
        value={ajustes.pdfTitulo}
        onChangeText={(v) => onCambiar({ ...ajustes, pdfTitulo: v })}
        placeholder="Precios de venta"
        placeholderTextColor="#777"
      />
      <Text style={[estilos.texto, { marginTop: 8 }]}>Nombre de la tienda (opcional)</Text>
      <TextInput
        style={estilos.input}
        value={ajustes.pdfTienda}
        onChangeText={(v) => onCambiar({ ...ajustes, pdfTienda: v })}
        placeholder="Se puede dejar vacío"
        placeholderTextColor="#777"
      />
      <Text style={[estilos.texto, { marginTop: 8 }]}>Pie del PDF (opcional)</Text>
      <TextInput
        style={estilos.input}
        value={ajustes.pdfPie}
        onChangeText={(v) => onCambiar({ ...ajustes, pdfPie: v })}
        placeholder="Por ejemplo: precios sujetos a cambio"
        placeholderTextColor="#777"
      />
      <View style={[estilos.fila, { marginTop: 12 }]}>
        <Text style={[estilos.texto, { flex: 1 }]}>Incluir columna de costo por caja</Text>
        <Switch
          value={ajustes.incluirCostoCaja}
          onValueChange={(v) => onCambiar({ ...ajustes, incluirCostoCaja: v })}
        />
      </View>

      {mensaje ? (
        <View style={[estilos.okCaja, { marginTop: 14 }]}>
          <Text style={estilos.texto}>{mensaje}</Text>
        </View>
      ) : null}

      <Text style={{ color: colores.suave, fontSize: 12, marginTop: 16 }}>
        La configuración se guarda en el teléfono. La llave de Gemini se guarda cifrada.
      </Text>
    </ScrollView>
  );
}
