# Kukulcán · El sello del templo

La aventura se abre desde **Jugar** en la dApp o en la ruta `/jugar/kukulcan`. No hace falta conectar una wallet para jugar. El reclamo de 100 XP es una simulación local. No acredita tokens ni modifica el inventario.

## Ejecutar la demo

Desde `gm_dapp/Frontend`, con Node 22.16 o compatible y las dependencias del proyecto instaladas, ejecutar `npm run dev -- --host 127.0.0.1 --port 5187` y abrir [la aventura local](http://127.0.0.1:5187/jugar/kukulcan). En una copia nueva, instalar las dependencias con `npm ci` antes de iniciar. Se necesita un navegador con WebGL 2 habilitado.

| Acción | Computadora | Pantalla táctil |
|---|---|---|
| Moverse | W, A, S, D | Joystick izquierdo |
| Mirar | Arrastrar el mouse | Deslizar sobre la escena |
| Correr | Mantener Mayús | Mantener Correr |
| Interactuar | E o botón contextual | Tocar el botón contextual |
| Pausar | Esc o botón de pausa | Botón de pausa |

Enciende las antorchas de la estatua, los pilares y la terraza en el orden que prefieras. Vuelve al cofre a la izquierda de la plaza. Puedes seguir explorando sin reclamar. El menú de pausa permite ajustar la calidad gráfica, reiniciar la misión, revisar la colección y regresar a la dApp.

Hay siete botellas opcionales. Busca en el pedestal de la plaza, las macetas junto a la estatua, el muro de los pilares, los barriles, la forja, la escalera y la terraza. Encontrarlas todas no suma XP.

## Qué se conserva

- El navegador guarda las antorchas y la colección en `localStorage`, con la clave `gm:kukulcan:templo:v1`. El cofre se abre cuando las tres antorchas están encendidas. La posición del personaje vuelve al inicio al cargar.
- Repetir la misión apaga las antorchas y vuelve a cerrar el cofre. Conserva las botellas y los reclamos de la sesión.
- `sessionStorage` registra el reclamo por dirección en la pestaña actual. Se conserva al recargar. Una sesión nueva puede volver a reclamar. Los XP de demostración no tienen valor, no se firman mensajes ni se envían transacciones. La conexión reutiliza el conector de MetaMask de la dApp.
- No hay sincronización entre dispositivos. Si el navegador bloquea el almacenamiento, se puede seguir jugando en memoria y se muestra un aviso al intentar guardar.

## Estructura

La ruta carga el juego bajo demanda. `src/pages/Kukulcan` muestra la interfaz en español y conecta con Wagmi. `src/game/scene` crea la escena, cámara, animaciones, terreno, obstáculos y recursos de Three.js. `src/game/input` gestiona los controles. `src/game/progress` contiene las reglas de la misión, el guardado y el reclamo temporal. Las botellas se cargan por proximidad.

## Recursos editables

El FBX original se conserva en `Guerrero Maya/3D assets/KUKULCAN 3D/Kukulcan Character`. La copia editable es `Guerrero Maya/3D assets/KUKULCAN 3D/Kukulcan-demo-rig.blend`. Incluye el esqueleto y las acciones Idle, Walk, Run e Interact. Los pesos y las animaciones se crearon para esta demo y se pueden retocar en Blender. Los 25 archivos GLB para la web están en `public/game/kukulcan`. Se utiliza una versión por diseño de botella y el templo de menor peso.

Los archivos optimizados ya están incluidos. Para regenerarlos desde los originales, usar una carpeta de trabajo vacía, separada de la dApp. El siguiente ejemplo parte de `Frontend` en la computadora de desarrollo.

```sh
ASSETS="/Volumes/Satechi SSD/Guerrero Maya/3D assets"
WORK="$(mktemp -d)"
cp tools/prepare-assets.mjs "$WORK/"
npm install --prefix "$WORK" @gltf-transform/core@4 @gltf-transform/extensions@4 @gltf-transform/functions@4 sharp@0.34.5 meshoptimizer@0.25.0
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --disable-autoexec --python-exit-code 1 -P tools/rig.py -- "$ASSETS/KUKULCAN 3D/Kukulcan Character/Kukulcan.fbx" "$WORK"
node "$WORK/prepare-assets.mjs" "$ASSETS" "$WORK/glb"
node "$WORK/prepare-assets.mjs" "$ASSETS" "$WORK/glb" "$WORK/hero.glb"
```

Revisar la escala, las texturas y las animaciones de la nueva copia antes de reemplazar archivos en `public/game/kukulcan`. El ajuste de la tapa del cofre depende de la geometría de este modelo concreto.

## Comprobaciones

```sh
npm run build
npm run lint
node --experimental-strip-types --test tests/kukulcan.test.mjs
npm run preview -- --host 127.0.0.1 --port 4187
```

Probar las rutas de inicio, MZCAL, Mint y Jugar. Las tres primeras no deben solicitar modelos del juego. Repetir el acceso a la escena, comprobar que se conserva un solo lienzo, girar el celular y pausar. Recargar con dos antorchas encendidas y con el cofre abierto. Verificar con y sin wallet, cancelar una conexión y repetir el reclamo en la misma pestaña. En las herramientas del navegador, bloquear temporalmente un modelo esencial para probar el botón de reintento.

## Resultados de la verificación local

La compilación de producción terminó correctamente. Vite avisa del tamaño de los paquetes principales de la dApp y de la escena. La escena se carga al entrar en el juego. ESLint terminó sin errores, con dos advertencias previas de dependencias de React en BuyMzcal y MzcalPage. Pasaron las nueve pruebas automatizadas en Node, incluidas las seis secuencias de antorchas.

Mediciones en Chrome 159 sobre Apple M4 Pro con el servidor de vista previa local. Se midió el tiempo hasta la aparición de los controles y la cadencia de requestAnimationFrame durante un minuto de movimiento automatizado por perfil. Los tiempos de carga dependen de la red y del dispositivo.

| Ventana | Primera carga | Segunda carga | FPS medios | Mayor intervalo |
|---|---:|---:|---:|---:|
| 1440 × 900 | 1,12 s | 0,81 s | 60,0 | 16,8 ms |
| 390 × 844, pantalla emulada a escala 2 | 1,25 s | 0,81 s | 60,0 | 50 ms |

Los dos perfiles usan la GPU de la misma Mac. Las pruebas en Safari de iOS, en Chrome de Android y con una wallet real siguen pendientes.

- La prueba en Chrome con entrada táctil emulada abrió Jugar desde el menú móvil, subió por la escalera con el joystick, encendió una antorcha, giró la pantalla y recuperó el avance al recargar.
- El botón de reintento recuperó la escena tras bloquear una descarga esencial. Con el almacenamiento del juego bloqueado se mostró el aviso y la partida continuó en memoria.
- En cinco ciclos de salida y entrada quedó un solo lienzo activo dentro del juego y ninguno en inicio. Inicio, MZCAL y Mint no solicitaron GLB. Esta comprobación no mide la memoria de la GPU a largo plazo.
- En pruebas instrumentadas del navegador se recorrieron las interacciones de las tres antorchas y las siete botellas, se abrió el cofre y se reinició la misión. Se usó una wallet simulada tanto para aceptar como para cancelar la conexión. El reclamo dejó 100 XP en la sesión sin solicitudes de firma ni envío de transacciones.
