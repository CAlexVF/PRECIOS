import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";

import type { Redondeo } from "../dominio/precios";
import type { IdProveedor } from "../dominio/tipos";

export interface Ajustes {
  /** La app usa solo Gemini. Se conserva el campo por compatibilidad. */
  proveedor: IdProveedor;
  margenInicial: number;
  redondeo: Redondeo;
  pdfTitulo: string;
  pdfTienda: string;
  pdfPie: string;
  incluirCostoCaja: boolean;
}

export const AJUSTES_INICIALES: Ajustes = {
  proveedor: "gemini",
  margenInicial: 25,
  redondeo: "0.50",
  pdfTitulo: "Precios de venta",
  pdfTienda: "",
  pdfPie: "",
  incluirCostoCaja: true,
};

const CLAVE_AJUSTES = "precios.ajustes.v1";
const CLAVE_LLAVE = "precios.geminiKey";

export async function cargarAjustes(): Promise<Ajustes> {
  try {
    const crudo = await AsyncStorage.getItem(CLAVE_AJUSTES);
    if (!crudo) return { ...AJUSTES_INICIALES };
    const guardado = JSON.parse(crudo) as Partial<Ajustes>;
    // Si antes se guardo "local", al actualizar la app queda Gemini.
    return { ...AJUSTES_INICIALES, ...guardado, proveedor: "gemini" };
  } catch {
    return { ...AJUSTES_INICIALES };
  }
}

export async function guardarAjustes(a: Ajustes): Promise<void> {
  await AsyncStorage.setItem(CLAVE_AJUSTES, JSON.stringify(a));
}

export async function leerLlaveGemini(): Promise<string> {
  try {
    return (await SecureStore.getItemAsync(CLAVE_LLAVE)) ?? "";
  } catch {
    return "";
  }
}

export async function guardarLlaveGemini(llave: string): Promise<void> {
  const k = llave.trim();
  if (k) {
    await SecureStore.setItemAsync(CLAVE_LLAVE, k);
  } else {
    await SecureStore.deleteItemAsync(CLAVE_LLAVE);
  }
}
