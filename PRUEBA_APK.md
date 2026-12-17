# Prueba del APK de PRECIOS en el celular

## 1. Instalar el APK

1. Descarga el APK desde el enlace de Expo (pestaña **Builds** del proyecto o el enlace que te pasaron).
2. Abre el archivo descargado en el celular.
3. Si Android lo pide, permite **Instalar apps desconocidas** para Chrome (o para la app con la que abriste el enlace): Ajustes > Aplicaciones > Acceso especial > Instalar apps desconocidas.
4. Si Play Protect muestra un aviso, toca **Instalar de todas formas**.
5. Abre la app **PRECIOS**.

## 2. Configurar Gemini

1. Abre la pestaña **Config**.
2. Pega tu llave de Gemini y toca **Guardar llave**.
3. Toca **Probar Gemini** y revisa que responda que la llave funciona.

## 3. Qué probar

1. **Inicio**: toca "Tomar foto" o "Elegir de galería".
2. **Permiso de cámara**: la primera vez acepta el permiso de cámara y, si sale, el de fotos.
3. **Foto**: toma una foto de una factura completa, con buena luz y sin sombras. Toca "Extraer renglones"; la app usa Gemini y necesita internet.
4. **Revisión**: revisa la tabla. Debe mostrar producto, piezas por caja, costo, margen y precio final. Corrige lo que esté mal (por ejemplo piezas por caja o descripción). Ese cambio se guarda en el teléfono y se usa en facturas futuras.
5. **Agregado fijo**: en un producto de Revisión, escribe un monto fijo (por ejemplo 4). El precio final debe subir ese monto. Si lo pones en 0, se quita el agregado.
6. **Lista**: toca el botón para generar el PDF. Debe compartirse con el nombre `precios abarrotera <dia>-<mes>-<año>.pdf`.
7. **Configuración**:
   - Prueba cambiar el margen (por ejemplo 25 %).
   - Prueba el redondeo ($0.50, $1.00 o ninguno).
8. **Factura nueva**: si tienes otra factura, pruébala también. Un producto nuevo sin patrón conocido debe aparecer con las piezas marcadas como dudosas y se puede confirmar.

## 4. Qué mandar si algo falla

- Captura de pantalla de la pantalla donde falló.
- Texto del error completo (cópialo o mándalo en captura).
- La factura que usaste (foto) y el paso exacto donde falló.
- Modelo del celular y versión de Android.
