import React, { useEffect, useMemo, useState } from "react";
import { Alert, Pressable, StatusBar as RNStatusBar, Text, View } from "react-native";
import { StatusBar } from "expo-status-bar";

import { aprenderCambios, type Aprendizaje } from "./src/dominio/aprendizaje";
import { calcularRenglon } from "./src/dominio/precios";
import type { Factura, FotoFactura, IdProveedor, Renglon } from "./src/dominio/tipos";
import { validarFactura } from "./src/dominio/validacion";
import { Config } from "./src/pantallas/Config";
import { Inicio } from "./src/pantallas/Inicio";
import { Lista } from "./src/pantallas/Lista";
import { Revision } from "./src/pantallas/Revision";
import { crearProveedorGemini } from "./src/proveedores/gemini";
import { ErrorExtraccion } from "./src/proveedores/tipos";
import {
  AJUSTES_INICIALES,
  cargarAjustes,
  guardarAjustes,
  guardarLlaveGemini,
  leerLlaveGemini,
  type Ajustes,
} from "./src/servicios/ajustes";
import { cargarAprendizaje, guardarAprendizaje } from "./src/servicios/aprendizaje";
import { estilos } from "./src/ui/estilos";

type Pestana = "nueva" | "revision" | "lista" | "config";

const PESTANAS: { id: Pestana; etiqueta: string }[] = [
  { id: "nueva", etiqueta: "Nueva" },
  { id: "revision", etiqueta: "Revisión" },
  { id: "lista", etiqueta: "Lista" },
  { id: "config", etiqueta: "Config" },
];

export default function App() {
  const [listo, setListo] = useState(false);
  const [ajustes, setAjustes] = useState<Ajustes>({ ...AJUSTES_INICIALES });
  const [llave, setLlave] = useState("");
  const [pestana, setPestana] = useState<Pestana>("nueva");
  const [fotos, setFotos] = useState<FotoFactura[]>([]);
  const [extrayendo, setExtrayendo] = useState(false);
  const [errorExtraccion, setErrorExtraccion] = useState<string | null>(null);
  const [factura, setFactura] = useState<Factura | null>(null);
  const [origen, setOrigen] = useState<IdProveedor>("gemini");
  const [avisosExtraccion, setAvisosExtraccion] = useState<string[]>([]);
  const [margenes, setMargenes] = useState<number[]>([]);
  const [aprendizaje, setAprendizaje] = useState<Aprendizaje>({});

  useEffect(() => {
    (async () => {
      const [a, k, ap] = await Promise.all([cargarAjustes(), leerLlaveGemini(), cargarAprendizaje()]);
      setAjustes(a);
      setLlave(k);
      setAprendizaje(ap);
      setListo(true);
    })().catch(() => setListo(true));
  }, []);

  useEffect(() => {
    if (listo) guardarAjustes(ajustes).catch(() => {});
  }, [ajustes, listo]);

  const renglonesCalculados = useMemo(() => {
    if (!factura) return [];
    return factura.renglones.map((r, i) =>
      calcularRenglon(r, margenes[i] ?? ajustes.margenInicial, ajustes.redondeo)
    );
  }, [factura, margenes, ajustes.margenInicial, ajustes.redondeo]);

  const hayErroresFactura = useMemo(() => {
    if (!factura) return false;
    const v = validarFactura(factura);
    return v.renglonesConError.length > 0 || !v.totalesOk;
  }, [factura]);

  const agregarFotos = (nuevas: FotoFactura[]) => {
    setFotos((prev) => [...prev, ...nuevas]);
    setErrorExtraccion(null);
  };

  const quitarFoto = (indice: number) => {
    setFotos((prev) => prev.filter((_, i) => i !== indice));
  };

  const extraer = async () => {
    if (fotos.length === 0) {
      Alert.alert("Falta la foto", "Toma o elige al menos una foto de la factura.");
      return;
    }
    setExtrayendo(true);
    setErrorExtraccion(null);
    try {
      const proveedor = crearProveedorGemini(llave);
      const estado = await proveedor.disponible();
      if (!estado.ok) {
        setErrorExtraccion(estado.motivo ?? "El método de extraccion no esta disponible.");
        return;
      }
      const resultado = await proveedor.extraer(fotos, { aprendizaje });
      setFactura(resultado.factura);
      setOrigen(resultado.proveedor);
      setAvisosExtraccion(resultado.avisos);
      setMargenes(resultado.factura.renglones.map(() => ajustes.margenInicial));
      setPestana("revision");
    } catch (e) {
      if (e instanceof ErrorExtraccion) {
        setErrorExtraccion(e.message);
      } else {
        setErrorExtraccion(`No se pudo extraer la factura: ${String((e as Error)?.message ?? e)}`);
      }
    } finally {
      setExtrayendo(false);
    }
  };

  const cambiarRenglon = (i: number, r: Renglon) => {
    if (!factura) return;
    const antes = factura.renglones[i];
    if (antes) {
      const cambios = aprenderCambios(aprendizaje, antes, r);
      if (cambios !== aprendizaje) {
        setAprendizaje(cambios);
        guardarAprendizaje(cambios).catch(() => {});
      }
    }
    setFactura((prev) => {
      if (!prev) return prev;
      const renglones = prev.renglones.slice();
      renglones[i] = r;
      return { ...prev, renglones };
    });
  };

  const cambiarMargen = (i: number, margen: number) => {
    setMargenes((prev) => {
      const copia = prev.slice();
      while (copia.length <= i) copia.push(ajustes.margenInicial);
      copia[i] = margen;
      return copia;
    });
  };

  const aplicarMargenGeneral = (margen: number) => {
    if (!factura) return;
    setMargenes(factura.renglones.map(() => margen));
  };

  const cambiarPestana = (p: Pestana) => {
    if ((p === "revision" || p === "lista") && !factura) {
      Alert.alert("Sin factura", "Primero toma la foto y toca Extraer renglones.");
      return;
    }
    setPestana(p);
  };

  const guardarLlave = async (nueva: string) => {
    await guardarLlaveGemini(nueva);
    setLlave(nueva.trim());
  };

  const probarLlave = async (escrita: string): Promise<string> => {
    const k = escrita || llave;
    if (!k) return "Falta escribir la llave de Gemini.";
    try {
      const resp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models?pageSize=1&key=${encodeURIComponent(k)}`
      );
      if (resp.ok) return "Gemini respondio bien: la llave funciona.";
      if (resp.status === 401 || resp.status === 403) return "La llave no es valida o no tiene permiso.";
      return `Gemini respondio HTTP ${resp.status}. Intenta mas tarde.`;
    } catch (e) {
      return `Sin conexion: ${String((e as Error)?.message ?? e)}`;
    }
  };

  const paddingTop = (RNStatusBar.currentHeight ?? 24) + 8;

  return (
    <View style={[estilos.pantalla, { paddingTop }]}>
      <StatusBar style="dark" />
      <View style={{ flex: 1 }}>
        {pestana === "nueva" && (
          <Inicio
            fotos={fotos}
            extrayendo={extrayendo}
            error={errorExtraccion}
            onAgregarFotos={agregarFotos}
            onQuitarFoto={quitarFoto}
            onExtraer={extraer}
            onIrAConfig={() => setPestana("config")}
          />
        )}
        {pestana === "revision" && factura && (
          <Revision
            factura={factura}
            margenes={margenes}
            redondeo={ajustes.redondeo}
            origen={origen}
            avisosExtraccion={avisosExtraccion}
            onCambiarRenglon={cambiarRenglon}
            onCambiarMargen={cambiarMargen}
            onAplicarMargenGeneral={aplicarMargenGeneral}
            onCambiarRedondeo={(r) => setAjustes({ ...ajustes, redondeo: r })}
            onIrALista={() => setPestana("lista")}
          />
        )}
        {pestana === "lista" && factura && (
          <Lista
            factura={factura}
            renglones={renglonesCalculados}
            ajustes={ajustes}
            hayErrores={hayErroresFactura}
            onVolverRevision={() => setPestana("revision")}
          />
        )}
        {pestana === "config" && (
          <Config
            ajustes={ajustes}
            llaveGuardada={llave.length > 0}
            onCambiar={(a) => setAjustes(a)}
            onGuardarLlave={guardarLlave}
            onProbarLlave={probarLlave}
          />
        )}
      </View>

      <View style={estilos.barra}>
        {PESTANAS.map((p) => {
          const activa = pestana === p.id;
          const bloqueada = (p.id === "revision" || p.id === "lista") && !factura;
          return (
            <Pressable
              key={p.id}
              style={[estilos.barraBoton, activa && estilos.barraBotonActivo]}
              onPress={() => cambiarPestana(p.id)}
            >
              <Text
                style={[
                  estilos.barraTexto,
                  activa && estilos.barraTextoActivo,
                  bloqueada && { opacity: 0.4 },
                ]}
              >
                {p.etiqueta}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
