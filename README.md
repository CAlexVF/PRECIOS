# PRECIOS

App para Android que calcula los precios de venta de una tienda de abarrotes a partir de las fotos de las facturas del proveedor mayorista.

La tienda toma una o varias fotos de la factura. La app lee los productos y sus precios, calcula el precio de venta con margen y redondeo, permite revisar y corregir los datos, y exporta una lista de precios en PDF.

## Como funciona

1. **Fotos de la factura**: se toma la foto con la camara o se elige de la galeria.
2. **Extraccion con Gemini**: Gemini lee la factura y devuelve los renglones en un formato fijo. Se usa `gemini-3.5-flash-lite` como modelo principal y `gemini-3.8-flash` como respaldo. La llave de Gemini se guarda cifrada en el telefono con `expo-secure-store`; no va dentro del APK.
3. **Reglas de piezas por caja**: cada producto tiene una cantidad de piezas o unidades de venta por unidad del ticket, segun reglas de la tienda:
   - Charolas y platos con formato `A/B UD`: se venden por paquete de B piezas; `piezas_por_caja = A`.
   - Cafe Nescafe `A/B UD`: se vende por sobre; `piezas_por_caja = A x B`.
   - Panales `A/B UD`: se venden por paquete; `piezas_por_caja = A`.
   - Papel higienico `A/B UD`: se vende por subpaquete de B rollos; `piezas_por_caja = A`.
   - Jabon `A/B PZ`: se vende por pieza individual; `piezas_por_caja = A x B`.
   - Veladoras y productos `A/1 PZ` o `A/1 UD`: `piezas_por_caja = A`.
   - Producto nuevo con formato `A/B` desconocido: se asume `A` paquetes por caja y se marca como dudoso para revisar.
4. **Calculo del precio**:
   - Costo por unidad de venta = `TOTAL del renglon / (cantidad x piezas_por_caja)`.
   - Precio calculado = costo con el margen elegido (25 % por defecto, editable) y redondeo hacia arriba a $0.50 (tambien se puede redondear a $1.00 o no redondear).
   - **Agregado fijo**: monto fijo en pesos por producto que se suma despues del margen y del redondeo. Se puede editar en Revisión y se guarda por producto para las siguientes facturas.
   - Precio final de venta = precio calculado + agregado fijo.
5. **Revision**: la app valida que la aritmetica de la factura cuadre. Los cambios de piezas, descripcion, IVA y agregado fijo se guardan en el telefono y se aplican a productos iguales en facturas futuras.
6. **Lista y PDF**: se genera una lista de precios con el costo por caja opcional y el precio final. El PDF se guarda y se comparte con el nombre `precios abarrotera <dia>-<mes>-<ano>.pdf`, por ejemplo `precios abarrotera 16-diciembre-2026.pdf`.

## OCR local

El OCR local con ML Kit quedo **deshabilitado**. Se probo en un celular Android y no leyo las facturas de forma confiable. La app usa solo Gemini. El codigo historico del lector local queda en `app/src/proveedores/local/`, pero la app no lo importa ni lo ejecuta.

## Estructura del proyecto

```
app/                      Aplicacion Expo + TypeScript
  App.tsx                 Navegacion y estado principal
  src/dominio/            Reglas de piezas, precios, validacion y aprendizaje
  src/pantallas/          Inicio, Revision, Lista y Configuracion
  src/proveedores/        Extraccion con Gemini (y codigo historico local)
  src/servicios/          Ajustes, aprendizaje, PDF
  src/pruebas/            Facturas de ejemplo anonimizadas para las pruebas
  src/ui/                 Estilos
  app.json, eas.json      Configuracion de Expo y EAS
```

## Como correrla

Requisitos:

- Node.js o Bun.
- Una llave de Gemini (se crea en https://aistudio.google.com/apikey).
- Para el APK: una cuenta de Expo/EAS.

Pasos:

```bash
cd app
npm install          # o: bun install
npx expo start       # o: bun x expo start
```

En la app:

1. Abre **Config**.
2. Pega tu llave de Gemini y toca **Guardar llave**.
3. Toca **Probar Gemini** para confirmar que funciona.

La llave no se guarda en el repositorio. Para pruebas por linea de comandos o scripts de fase 0, copia `.env.example` a `.env` y pon `GEMINI_API_KEY`; el archivo `.env` esta en `.gitignore`.

## Pruebas

```bash
cd app
npx tsc --noEmit    # revision de tipos
bun test            # pruebas unitarias
```

Las pruebas usan facturas de ejemplo anonimizadas en `app/src/pruebas/`. No incluyen datos reales de proveedores.

## Compilar el APK con EAS

El proyecto ya tiene configurado EAS en `app/app.json` y `app/eas.json`. El perfil `preview` genera un APK instalable.

```bash
cd app
npx eas-cli login
npx eas-cli build --platform android --profile preview
```

Para compilar sin interaccion, usa la variable de entorno `EXPO_TOKEN` de tu cuenta de Expo (nunca la escribas en `app.json`, `eas.json` ni en el repositorio):

```bash
# En Git Bash o Linux/macOS
export EXPO_TOKEN="tu_token_de_expo"
npx eas-cli build --platform android --profile preview --non-interactive
```

El APK queda en la seccion **Builds** de tu proyecto de Expo.

## Privacidad y secretos

El archivo `.gitignore` bloquea `.env`, `app/.env.expo`, `node_modules`, builds, `prompt.docx`, `fase0/` (facturas reales, referencias y reportes) y archivos de firma. No subas llaves de Gemini, tokens de Expo ni fotos de facturas reales al repositorio.
