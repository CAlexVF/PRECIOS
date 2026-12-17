import AsyncStorage from "@react-native-async-storage/async-storage";

import type { Aprendizaje } from "../dominio/aprendizaje";

const CLAVE = "precios.aprendidos.v1";

export async function cargarAprendizaje(): Promise<Aprendizaje> {
  try {
    const crudo = await AsyncStorage.getItem(CLAVE);
    if (!crudo) return {};
    const dato = JSON.parse(crudo) as unknown;
    if (!dato || typeof dato !== "object" || Array.isArray(dato)) return {};
    return dato as Aprendizaje;
  } catch {
    return {};
  }
}

export async function guardarAprendizaje(mapa: Aprendizaje): Promise<void> {
  await AsyncStorage.setItem(CLAVE, JSON.stringify(mapa));
}
