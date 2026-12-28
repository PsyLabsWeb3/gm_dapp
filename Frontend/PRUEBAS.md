# Pruebas antes de publicar

Se corren desde `gm_dapp/Frontend`, con Node 22.18 o posterior. En una copia nueva, instalar antes con `npm ci`.

## 1. Automáticas

```bash
npm run predeploy   # lint, pruebas unitarias y build con revisión de tipos
npm audit           # hoy lista 27 que ya están en main (conectores de wallet y tar); no debe haber nuevas
```

No hay pruebas de extremo a extremo: lo que sigue se revisa a mano.

## 2. A mano

Probar sobre el build, no sobre `npm run dev`:

```bash
npm run preview            # http://localhost:4173
npm run preview -- --host  # para abrirlo desde un teléfono en la misma red
```

### Carga y movimiento

- [ ] Aparece la pantalla de carga con el logo y luego la ciudad.
- [ ] Sin errores en la consola ni peticiones fallidas en la pestaña Network.
- [ ] Clic entra y el mouse gira la vista. Esc suelta el cursor. Otro clic vuelve a entrar.
- [ ] Se camina con WASD y con las flechas, con un balanceo leve que para al detenerse.
- [ ] No se atraviesan paredes ni edificios, no se sale de la muralla ni se cae al mar.
- [ ] Se llega hasta la fachada de cada edificio, sin paredes invisibles antes.
- [ ] Se puede llegar al mirador.

### Zonas

En cada una: Map, Game, $MZCAL Tokenomics, Collections, Mint y Mezcal.

- [ ] Al acercarse suena un aviso y aparece el botón `E`.
- [ ] `E` (o clic en el botón) abre la card; `×` o Esc la cierran. Cada una suena como tambor.
- [ ] La dirección cambia a la de la zona y vuelve a `/` al cerrar.
- [ ] Tras abrir y cerrar varias, un solo Atrás sale del sitio.
- [ ] En iPhone se oye el sonido después de tocar la pantalla.

| Card | Debe mostrar |
|---|---|
| Map | Las otras cinco zonas; elegir una lleva ahí |
| Game | `Play Kukulcán` abre el juego; con Atrás se regresa a la ciudad |
| $MZCAL Tokenomics | Cuatro datos en `Coming soon` |
| Collections | Cuatro piezas con su imagen |
| Mint | Elegir pieza, cantidad de 1 a 10, botón de mint deshabilitado |
| Mezcal | Siete botellas y el aviso 18+ |

### Juego

- [ ] En `/jugar/kukulcan`, con una extensión de wallet instalada, «Conectar wallet» muestra la dirección abreviada.
- [ ] Con la wallet conectada y la misión cumplida, se pueden reclamar los XP.

### Direcciones

- [ ] `/map`, `/game`, `/tokenomics`, `/collections`, `/mint` y `/mezcal` abren su card, también al recargar.
- [ ] Una dirección que no existe regresa a `/`.
- [ ] `/jugar/kukulcan` abre el juego directo.

### Sonido

- [ ] La música empieza con el primer clic o tecla. `M` la apaga y la prende.
- [ ] Se calla al cambiar de pestaña.
- [ ] Los pasos suenan distinto en piedra y en pasto.
- [ ] Se oyen el fuego, la forja (Mint), las monedas (mercado) y el mar al acercarse.

### Escena

- [ ] Cada letrero está a la izquierda de su entrada y se lee completo.
- [ ] Los fuegos quedan en pares, fuera de los caminos.
- [ ] Guerreros de Collections y moneda de Tokenomics flotan con resplandor.
- [ ] Escudo en el piso de la plaza; en el arco de entrada, solo al frente.
- [ ] La estela de fecha muestra el día de hoy.

### Equipos

- [ ] Chrome, Safari y Firefox.
- [ ] Teléfono: se camina con el control circular (más empujado, más rápido) mientras el otro dedo mira.
- [ ] Teléfono: `E` aparece a la derecha y responde sin soltar el control.
- [ ] Cambiar el tamaño de la ventana no deforma la escena.
- [ ] Con «reducir movimiento» activado en el sistema no hay balanceo.
- [ ] Se mueve fluido en una laptop y en un teléfono.

## Fuera de alcance por ahora

Compra de $MZCAL y mint: se integrarán dentro de la card de su sección. Las rutas anteriores `/mzcal`, `/buy`, `/claim` y `/check-eligibility` regresan a `/`.
