# Kukulcán · El templo, la selva y el palenque

La aventura se abre desde **Game** en la dApp o en la ruta `/jugar/kukulcan`. No hace falta conectar una wallet para jugar. El reclamo de 100 XP es una simulación local. No acredita tokens ni modifica el inventario.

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

## Nivel 2 · La selva maya

Abre el cofre después de encender las tres antorchas. Si ya las tenías encendidas antes de esta actualización, interactúa de nuevo con el cofre. Cierra el panel de la recompensa, acércate al portal de jade en la plaza y pulsa **E** o **Cruzar a la selva**. Puedes cruzar sin conectar tu wallet y sin haber reunido las siete botellas.

Explora los senderos. El primer claro tiene una ruina con un cofre. Usa **Abrir tesoro** para guardar su recompensa pendiente. Cada cofre se abre una sola vez por partida.

| Lugar | Rareza | XP de demo |
|---|---|---:|
| Ruinas | Común | 10 |
| Santuario | Poco frecuente | 25 |
| Templo | Raro | 50 |

En pausa, conecta la wallet y reclama los XP pendientes juntos. Cancelar la conexión conserva el saldo. Para salir de la selva elige **Volver al templo**. El portal te permitirá continuar donde te quedaste.

## Nivel 3 · El claro de jade

1. **Tres tesoros.** La brújula de la selva indica un cofre raro aún cerrado y la distancia en el mundo. Abre tres de 50 XP en templos distintos. Ni los 100 XP de la plaza ni los cofres comunes o poco frecuentes cuentan. El acceso está en el portal de la entrada, el objetivo de la brújula y la pausa.
2. **Parcela.** Conecta la wallet y confirma el canje de 150 XP. Se toman primero los raros ya reclamados por esa cuenta y después los pendientes de la misma selva. Los sobrantes quedan disponibles. El NFT es una simulación local, sin contratos, firmas, gas ni tokens. La compra concede un derecho de entrada permanente en este navegador, incluso tras perder.
3. **Liberación.** Ataca cerca con F, clic o Atacar. Esquiva con Espacio cuando se marque el suelo. Usa Q o Viento para disipar las sombras de la segunda fase. La cámara sigue al nahual. Puedes reintentar sin pagar. Para salir usa el portal de la parcela o la pausa. Cambiar o desconectar la wallet devuelve al personaje a la selva.
4. **Cultivo y taller.** Sigue la flecha, acércate y presiona E, o usa los accesos de **Mi parcela**. Recoge cinco ramas y tres piedras, fabrica la coa y cosecha el Espadín maduro. Hay seis surcos y suministro renovable cada 45 segundos. Investiga más magueyes e instala riego para reducir un 25 % el tiempo de las siguientes siembras. Cada planta muestra cinco etapas y sigue creciendo al salir.
5. **Primer lote.** En Agaves elige la planta y la clase, inicia la jima y sigue las estaciones hasta etiquetar la botella. Las pistas permiten repetir sin perder el lote. En molienda puedes seguir el ritmo o alternar los lados sin límite de tiempo. En **Mis lotes** gira y amplía el envase, renombra tu ficha o compara dos lotes. Se usan los modelos de Joven y Reposado como referencia visual. Se mantiene aparte la colección de siete botellas.
6. **Automatización.** Cada etapa manual enseña su plano. En el taller instala las seis mejoras para habilitar el primer pedido y completa tres lotes para ampliar la cola a tres. Cada pedido reserva una piña por lote y una rama adicional por Reposado. Joven tarda 10 minutos y Reposado 15. La cola avanza por fechas consecutivas, incluso sin la pestaña abierta. **Recoger lotes listos** entrega una sola vez los pedidos terminados.
7. **Defensa.** Después del primer lote, cada 4 a 7 minutos activos en el claro puede aparecer un ataque con 12 segundos de aviso. También puedes iniciarlo desde la guía. Pausar o salir suspende los ataques. Ganar da materiales y perder daña la cerca o el molino. Reparar en el taller cuesta dos ramas y una piedra. Los cultivos siguen creciendo. Con el molino dañado se detiene el trabajo en cola y se pueden retirar los lotes ya terminados.
8. **Verificación.** Ejecuta `node --experimental-strip-types --test tests/*.test.mjs`, `npm run lint` y `npm run build`. Prueba la compra en dos pestañas, un cambio de wallet, una derrota, el primer lote, el riego y la recogida tras recargar. Usa un perfil de prueba para simular el paso del tiempo.

| Agave | Tiempo base del juego |
|---|---:|
| Espadín | 15 min |
| Barril | 30 min |
| Cuishe | 60 min |
| Tobalá | 2 h |
| Tepeztate | 4 h |
| Jabalí | 6 h |

El códice distingue nombres locales, especies, categorías y clases. Incluye referencias de [CONABIO](https://www.biodiversidad.gob.mx/diversidad/alimentos/magueyes), el [apéndice sobre agaves de Oaxaca](https://www.mdpi.com/3042-4526/2/2/20) y los [apartados 4.2 y 4.5 de la NOM-070](https://dof.gob.mx/normasOficiales/6437/seeco11_C/seeco11_C.html). Los tiempos y la representación del taller son convenciones de juego.

## Qué se conserva

- El navegador guarda las antorchas y la colección en `gm:kukulcan:templo:v1`. Repetir la misión cierra el portal hasta volver a abrir el cofre. Se conservan las botellas y el avance de la selva.
- `gm:kukulcan:viaje:v1` conserva el nivel, el estado del portal, la semilla y las coordenadas y orientación de cámara de cada nivel. La partida se guarda automáticamente durante el recorrido, al pausar, al cambiar de nivel y al ocultar la pestaña. Si el punto guardado está ocupado, se busca una posición libre cercana.
- La primera carga importa el historial de `gm:kukulcan:tesoros:v1` a IndexedDB, en `gm:kukulcan:finca:v1`. En adelante, cada transacción actualiza los tesoros, sus canjes y las fincas en una sola operación. Cada dirección tiene su inventario, cultivos, pedidos y lotes. La exploración es común. La recompensa de un cofre abierto no se repite al regenerarse su sector, recargar la partida o cambiar de dirección.
- Los 100 XP del templo siguen siendo independientes y se registran por dirección en `sessionStorage` durante la sesión de la pestaña. Todos los XP son de demostración. La conexión usa Wagmi sin solicitar firmas ni enviar transacciones.
- Los puntos de retorno se guardan en `localStorage`. Al reabrir se recupera el recorrido público. Tras entrar de nuevo con la misma cuenta se restaura la posición de su finca liberada. El duelo siempre comienza en un punto seguro. Borrar los datos, cambiar de dispositivo o abrir otro puerto puede iniciar una partida aparte. Si el almacenamiento está bloqueado, se muestra un aviso y se puede seguir explorando en memoria. El canje requiere IndexedDB. Los datos son locales y editables, sin valor económico ni sincronización entre dispositivos.

## Estructura

La ruta carga el juego bajo demanda. `src/pages/Kukulcan` muestra la interfaz en español y conecta con Wagmi. `src/game/scene` crea la escena, cámara, animaciones, terreno, obstáculos y recursos de Three.js. `src/game/input` gestiona los controles. `src/game/progress` contiene las reglas de la misión, el guardado y el reclamo temporal. Las botellas se cargan por proximidad.

La selva se carga al cruzar o reanudar el segundo nivel. `generation.ts` reproduce el suelo y los hallazgos de cada sector a partir de la semilla. `jungle.ts` mantiene hasta 25 sectores de 32 unidades y desplaza el origen de dibujo al cruzar las fronteras. `grove.ts` comparte geometrías de vegetación entre instancias. La cuadrícula del terreno y las colisiones usan las mismas diagonales de los triángulos. El módulo `progress/journey.ts` valida el guardado y calcula las recompensas.

El módulo `game/farm/model.ts` define el canje, las recetas y la progresión. `store.ts` serializa las operaciones y `useWorld.ts` sincroniza pestañas por versión. La capa de demo debe sustituirse por una validación de propiedad y recompensas antes de habilitar activos reales. El claro se carga bajo demanda en `hacienda.ts`, comparte el renderizador y el rig del juego y usa `clearing.ts` y `nahual.ts` para el entorno y el combate.

## Recursos editables

El FBX original se conserva en `Guerrero Maya/3D assets/KUKULCAN 3D/Kukulcan Character`. La copia editable es `Guerrero Maya/3D assets/KUKULCAN 3D/Kukulcan-demo-rig.blend`. Incluye el esqueleto y las acciones Idle, Walk, Run e Interact. Los pesos y las animaciones se crearon para esta demo y se pueden retocar en Blender. Los 25 archivos GLB para la web están en `public/game/kukulcan`. Se utiliza una versión por diseño de botella y el templo de menor peso.

En el juego, `src/game/scene/locomotion.ts` conserva Idle e Interact del GLB y calcula cada paso a partir de la distancia recorrida después de resolver colisiones. Los clips Walk y Run quedan como referencia en el archivo. Si se cambia el modelo, revisa los nombres de los huesos y las medidas del tobillo, el talón y la punta de la bota en `footstep`. Las pruebas de locomoción usan el esqueleto y las botas del GLB publicado.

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
node --experimental-strip-types --test tests/*.test.mjs
npm run preview -- --host 127.0.0.1 --port 4187
```

Probar las rutas de inicio, MZCAL, Mint y Jugar. Las tres primeras no deben solicitar modelos del juego. Repetir el acceso a la escena, comprobar que se conserva un solo lienzo, girar el celular y pausar. Recargar con dos antorchas encendidas y con el cofre abierto. Verificar con y sin wallet, cancelar una conexión y repetir el reclamo en la misma pestaña. En las herramientas del navegador, bloquear temporalmente un modelo esencial para probar el botón de reintento.

## Verificación del segundo nivel

- Ejecutar las pruebas de Node con el comando anterior. Cubren la misión original, la escalera, los bordes de sectores, la recuperación de posiciones y la entrega única de XP.
- En Chrome con partidas aisladas se verificaron el viaje de ida y vuelta, la reanudación en la selva, la colección y el reclamo con una wallet simulada. Tras cancelar la conexión se conservaron los XP. Se bloqueó una vez la descarga del segundo nivel y se comprobó que el jugador podía reintentar desde el templo.
- La prueba instrumentada abrió cofres de las tres rarezas y comprobó un total de 85 XP. En otro recorrido de 80 cambios de sector, con la misma semilla y cinco muestras tras recolectar memoria, Three.js registró 48 geometrías y 37 texturas en cada muestra. Es una prueba local de reutilización de recursos.
- Se emularon el tamaño de pantalla y la entrada táctil de un celular en Chrome. Queda por comprobar el rendimiento en dispositivos físicos.

## Pruebas previas del primer nivel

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
