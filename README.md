# Pesca Matemática

**[Jugar en el navegador](https://zabdiel-hub.github.io/barcos-lobby/)** (ordenador, móvil y tableta)

Beta jugable de un juego de barcos: una panga pesquera en la bahía de Golfito, reconstruida a partir de mapas reales, con agua y materiales realistas y un modo pesca en primera persona. El mundo 3D es procedural: no hay modelos ni texturas externas; solo son imágenes los retratos de los diálogos y los tres animales de la portada. Hecho con [Three.js](https://threejs.org) y módulos ES, sin compilación.

## Ejecutar

Funciona sin internet: Three.js va incluido en `vendor/`. No hay que instalar dependencias.

**Windows:** doble clic en `jugar.bat`. Arranca un servidor local y abre el juego en el navegador. Cierra la ventana negra para pararlo.

**macOS / Linux** (o si prefieres otro servidor):

```bash
python3 -m http.server 5173
```

Abre <http://localhost:5173>. Abrir `index.html` directamente no funciona: los módulos ES necesitan un servidor.

## Controles

El juego empieza en la pantalla principal: pulsa **Jugar** (o Intro) cuando termine la carga.

**Tutorial:** el botón de la pantalla principal (o `?tutorial`) abre un recinto cuadrado de 20 × 20 m. En ocho pasos se navega, se abre el mapa, se traza la ruta a un punto dado, se sigue la línea morada y se pesca. El mapa del recinto va en metros. Nada de lo que pase ahí se guarda ni gasta gasolina.

| Tecla | Acción |
| --- | --- |
| W / ↑ | Acelerar |
| S / ↓ | Marcha atrás |
| A / D o ← / → | Timón |
| Espacio | Freno / ancla rápida |
| Arrastrar con el ratón | Mirar alrededor |
| R | Volver al centro |
| F o E | Pescar / volver a manejar |
| T | Hablar con Don Pelícano |
| I | Inventario: personaje y artículos en uso |
| V | Abrir o cerrar el micrófono (multijugador) |
| 1 / 2 / 3 | Calidad baja / media / alta |

La vista vuelve sola detrás del barco a los 2,5 s de soltarla si está navegando; parado, se queda donde la dejes.

**Pescando:**

| Control | Acción |
| --- | --- |
| Mover el ratón | Apuntar |
| Mantener clic izquierdo | Cargar el lance; con el señuelo en el agua, recoger |
| Soltar clic izquierdo | Lanzar; con un pez, ceder sedal |

Tras unos segundos pica una de las 18 especies, cada una con su talla, peso, fuerza y saltos. Los peces de más de 1.3 m no se izan: quedan tumbados junto al barco. Recoger sube la tensión, y mucho más si el pez está esprintando. Al 100 % el sedal se rompe: suelta en los sprints y recoge en las pausas. Cuando pica hay que mantener el clic enseguida (entre 0.9 y 1.7 s, según la especie): si no, el pez rompe la cuerda y se va. También la rompe si en plena pelea se deja de recoger varios segundos.

**En móvil o tableta:** palanca para navegar, arrastrar con otro dedo para mirar alrededor, botones de freno y de pescar. Pescando, mantén el dedo para cargar o recoger, deslízalo para apuntar y suelta para lanzar o ceder. Empieza en calidad Bajo; se cambia arriba a la derecha.

**Mapa:** tecla G o el icono del mapa. La partida se pausa mientras está abierto. Lo que no has visitado sale cubierto de neblina y se destapa al navegar.

- Zoom con la rueda, con dos dedos o con + y -; se mueve arrastrando.
- Es un plano cartesiano en kilómetros reales: (0, 0) en la esquina inferior izquierda, X al este, Y al norte. Los números siguen al zoom y a la zona visible, hasta centésimas de km, y llevan punto decimal: la coma solo separa X de Y, como en (3, 6.5).
- El botón del círculo con cuatro marcas pone el punto A en el barco sin mover la vista; un clic en el mapa pone el B y traza el segmento. Con la regla, los dos puntos se ponen con clics. Arrastrar no pone puntos.
- La longitud del segmento no se muestra: la calcula el estudiante. Un toque sin medir dice qué hay en ese sitio.

**Dinero:** todo va en colones (₡). Cada pez se cobra al sacarlo. Paga más cuanto más raro, peleón y grande es: de unos ₡3850 un jurel a casi ₡60 000 un marlín azul. El dinero de partidas anteriores se convierte solo (1 moneda = ₡350).

**Gasolina:** el tanque lleva 20 litros y gasta 0.8 por kilómetro recorrido, a cualquier velocidad: 25 km por tanque. Quieto no gasta. Solo se compra a Don Pelícano, a ₡700 el litro, con lo que pagan los peces y las misiones. Sin gasolina se rema despacio y se puede pescar igual.

**Don Pelícano:** va en su nido, sobre el toldo. Se le habla con T o con su botón, que se ilumina cuando tiene un reto o hay uno cumplido. Vende gasolina (con rebaja si aciertas la cuenta), dice dónde pica cada pez y propone retos. Los retos no dan dinero: hacen que los siguientes peces paguen el doble.

**Primera misión, la batería de la boya:** Don Pelícano dice que hay una misión en el punto (3, 6.5). El punto no sale marcado en el mapa: hay que encontrarlo con los ejes. En el agua, un círculo verde que solo se ve de cerca indica dónde parar. El encargado de las boyas da los datos y el estudiante escribe cuánto cobra por ir y volver a la boya, en (1.5, 4.5). Puede abrir el mapa mientras calcula y reintentar las veces que haga falta. Con el total correcto recibe la batería, la cambia en la boya y vuelve a cobrar. Durante la misión, el segmento que se marque en el mapa deja una estela en el mapa y en el agua, esté bien o mal. Con `?mision` la misión empieza de nuevo.

**Misión del biólogo:** Don Pelícano avisa de que Martín, un biólogo marino, busca bote en el punto (4.3, 5.3). Ningún destino sale marcado en el mapa: se dan como pares ordenados y hay que encontrarlos con los ejes; en el agua, un círculo verde que solo se ve de cerca indica que se llegó. Arrímate al muelle, para y te habla. Se sube, viaja sentado contigo y en (2, 5) se pone el neopreno y la máscara, se tira al agua y vuelve en un minuto, mientras pasa una ballena. Al subir paga ₡21 000; después se baja en (4.3, 5.3). Los puntos se cambian en `src/biologist/trip.js`. Las misiones de la batería y del biólogo se hacen una sola vez, y solo en el modo individual. Si cierras el juego a mitad del buceo, el buceo empieza de nuevo.

**Misión de los camarógrafos:** Óscar y Lucía esperan en el muelle del punto (2.68, 6.42) y quieren ir al (5.6, 2.35), junto a la isla Pelícano. Antes de subir dan los datos del precio: ₡1000 de traslado por km, ₡700 el litro y 0.8 litros por km. Con la distancia redondeada a un decimal son 5 km de ida, 10 en total: ₡15 600; también vale sin redondear. En el punto toman fotos desde el bote durante un minuto, siempre con luz de mañana. Pagan al volver al muelle. Aceptarla abre la zona de la isla, aunque falten especies. Sale una sola vez. Los datos están en `src/film/trip.js`.

**Botones de arriba:** pelícano, mapa, logros, música (M), calidad y pantalla completa.

**Logros:** cada especie nueva es un logro. El icono del trofeo enseña las 18 con tu récord de peso y talla. El perfil se guarda en el navegador (`localStorage`): no pasa de un aparato a otro.

**Animales:** la ballena jorobada pasa casi todas las mañanas, y solo en las aguas profundas del Banco de la boca. Cada 3 a 5 noches ronda un depredador: el cocodrilo americano junto a los manglares, el tiburón martillo en agua profunda. Mientras está cerca no pica nada y puede comerse la carnada o llevarse tu pez: aléjate o espera a que se vaya. Ninguno se pesca ni toca el barco.

El timón necesita que el agua fluya: parado no gira, y marcha atrás el giro se invierte, como en un barco real.

**Personaje:** Emma o Santiago. Se elige siempre justo antes de entrar a jugar: al pulsar Jugar, y al crear o unirse a una sala. Se ve al timón, con la mano en la caña, y sus brazos salen en la pesca.

**Farol:** cuelga en la popa y se enciende solo al anochecer.

**Tormenta:** una de cada dos lluvias trae unos pocos rayos, que caen en el mar. Cuando llueve, el agua se mueve un poco más.

## Multijugador

Al crear la sala se elige el modo; quien se une entra en el que ya tiene la sala.

### Jugar en el mismo bote

De 2 a 4 personas en una sola panga, con bancas a los lados. Con una sola la partida no empieza; después se puede entrar a mitad hasta llenarla.

| Tecla | Qué hace a bordo |
| --- | --- |
| W A S D | Caminar, o manejar si llevas el timón |
| Q | Coger o dejar el timón. Solo lo lleva quien lo pide primero |
| F | Coger o dejar la caña |
| X | Agarrar el pescado, terminar la pose y, junto a la borda, soltarlo |

En el móvil, la palanca y los botones que salen abajo. Las monedas y el logro se ganan al sacar el pez: agarrarlo y soltarlo no los cambia. En este modo no se gasta gasolina y las misiones esperan. Código en `src/together/`: `self.js` y `helm.js` son las reglas, `wire.js` lo que viaja, `person.js` el dibujo y `carry.js` cómo se sostiene cada pez.

### Todos contra todos

**Multijugador** en la pantalla principal: pon tu nombre, crea una sala y pasa el código de 5 letras o el enlace. Caben 8. Gana quien consiga antes las 18 especies; también hay carreras de 10 y 20 minutos.

- En carrera la bahía está abierta entera, la gasolina no se gasta y las especies que te faltan pican más.
- Se puede entrar con la carrera empezada. Si el anfitrión se va, la sala sigue con otro.
- Cada jugador tiene una ficha con su personaje, especies, mejor captura y carreras ganadas.
- **Voz por cercanía:** apagada al entrar. Se enciende con el botón del micrófono o la tecla V. Se oye bien a 4 m y se apaga a los 45. En la ficha de cada uno se le puede dejar de oír.
- La lluvia es de cada jugador: puede llover a uno y a otro no.

**Cómo conecta:** el código pasa por el servidor público y gratuito de [PeerJS](https://peerjs.com); si ese servidor no responde, no se pueden crear salas. Después el juego y la voz van de un jugador a otro (WebRTC), así que cada navegador conoce la dirección IP de los demás. Alguna red muy cerrada puede no conectar.

## Estructura

La simulación no sabe nada del render. La capa visual lee su estado y nunca lo escribe.

```
index.html            Página y HUD
jugar.bat             Lanzador para Windows (usa server.ps1)
src/main.js           Bucle: física fija a 120 Hz, render interpolado
src/camera.js         Cámara de seguimiento (tercera persona)

Simulación
src/config.js         Valores de física y lobby
src/boat.js           Física del barco y colisiones
src/lobby.js          Límite del recinto de pruebas (?lobby): cuadrado o círculo
src/world/            Bahía de Golfito
  golfito_map.json    Expansiones, lugares, bancos, objetos y límites (metros reales)
  golfito.bin         Costa, altura y manglar horneados con tools/bake-map.pl
  golfito_world.js    Montaje, niveles de detalle y desbloqueo
  golfito_props.js    Catálogo de objetos (propRegistry)
  relief.js, area.js  Forma del terreno; zona navegable y choques
  terrain.js, foliage.js, forest.js, mist.js, canopy.js, birds.js   Dibujo
  pelican_wild.js, colony.js   Los pelícanos pardos de la isla: cuerpo y plumaje, y cómo se mueven
  rocks.js, garden.js          Las rocas de su repisa y las plantas de alrededor, hoja por hoja
  rehearse.js                  Prepara los shaders de la isla durante la carga
  models.js           Lector de .glb y .gltf
src/rods/             Cañas de la tienda: datos, atributos (effects.js), colores, pintura y modelos. Sus fotos salen de `herramientas/canas.html`
src/input.js          Teclado
src/look.js           Mirar alrededor al navegar (DRIVE_LOOK: velocidad, límites y vuelta)
src/touch.js          Mandos táctiles (misma salida que el teclado)
src/toolbar.js        Botones de calidad y pantalla completa
src/icons.js          Iconos SVG de los botones
src/format.js         Formato de todos los números que se muestran (punto decimal) y de los pares ordenados
src/menu.js           Pantalla principal: carga y botón Jugar
src/three.js          Única referencia a Three.js
vendor/               Three.js 0.170.0 (licencia MIT), incluido para no depender de otra web

Mapa 2D (src/chart/)
chart.js              Ventana del mapa: zoom, ejes, segmentos, nombres, escala y brújula
plane.js              Plano cartesiano: única conversión entre el mundo y las coordenadas en km
survey.js             Dibuja mar, tierra, curvas de nivel y neblina desde el relieve
contours.js           Contornos de costa y cerros
discovery.js          Qué zonas ha visto el jugador (se guarda en `pesca.mapa`)

Presentación (src/visual/)
settings.js           Todos los ajustes visuales y presets de calidad
index.js              Une la capa visual y ordena las pasadas
panga.js, hull.js, canopy.js, decals.js, geometry.js   Malla de la panga
perimeter.js          Pilotes, cabos, boyas, nenúfares y hojas
motion.js             Cabeceo, balanceo y flotación
water.js, waves.js, ripples.js   Agua
wake.js               Estela: ecuación de onda en la GPU
spray.js              Salpicaduras
detail.js             Detalle justo de personas: sin triángulos menores que un píxel ni nada fuera de la vista
lean.js               Mallas ligeras para sombra y contorno
reorder.js            Orden de los triángulos: la gráfica repite menos cálculos
living.js             Acabado de animales, peces y personas: contorno, sombra suave y luz de borde
rig.js                Esqueleto: columna que ondula y extremidades con dos articulaciones
bake.js               Oclusión ambiental calculada una vez al construir cada malla
sky.js                Hora del día: sol, luna, colores del cielo y si llueve
plume.js              Soplido y cortinas de agua de la ballena
stage.js              Escenario de los personajes (selección, inventario y diálogos)
bolt.js               Dibujo del rayo y su destello
rain.js               Lluvia, gotas que rebotan e impactos
solidMaterial.js      Madera, pintura gastada, lona, cabo y plástico
mirror.js             Reflejo y refracción a baja resolución
post.js, pass.js      Oclusión, niebla, ACES, FXAA y viñeta
noise.js, shared.js   Ruido horneado y GLSL común
quality.js            Selector de calidad
scaler.js             Resolución según el equipo: baja si faltan FPS y con eso mejora; si no, conserva la nitidez

Pesca (src/fishing/)
settings.js           Lance, picada, tensión, pez, cámara y caña
CameraController.js   Transición entre tercera y primera persona, mirada y sacudidas
FishingSystem.js      Estados: cargar, lanzar, esperar, pelear, capturar o romper
FishingLinePhysics.js Tensión y rotura; cuerda Verlet para la curva del sedal
FishAI.js             Sprints, quiebros, pausas y cansancio del pez
FishLanding.js        El pez sale del agua, cuelga, pelea y vuelve al mar
species.js            Las 18 especies: talla, peso, fuerza, saltos y frecuencia
FishingMode.js        Une entrada, cámara, simulación, dibujo, sonido y HUD
hud.js                Barra de tensión y avisos
view/                 Manos, caña, sedal, pez y señuelo en primera persona
view/manos-pescador.js  Modelo original de las manos: anatomía, agarres por contacto y malla
view/grip.js          Medidas del mango y del pomo, y sitio de los codos
view/bakeHands.js     Ajusta el modelo a la caña y lo empaqueta en assets/manos.bin
view/hands.js         Carga las manos, mueve sus huesos y las tiñe
view/fishLooks.js     Silueta, aletas y colores de cada especie

Perfil (src/profile/)
profile.js            Especies pescadas y récords, guardados en el navegador
logbook.js            Panel de logros

Economía (src/economy/)
prices.js             Precio de cada pez, tanque, consumo y precio del litro
deal.js               Cuentas del regateo
missions.js           Retos

Don Pelícano (src/pelican/)
bird.js               El ave realista del techo: respira, parpadea y mira
dialog.js             Ventana de conversación
index.js              Lo que dice, la venta y los retos

El tutorial (src/tutorial/)
steps.js              Los ocho pasos, sus textos y los puntos de práctica (GOALS)
sea.js                El recinto en la forma que espera el mapa
index.js              La tarjeta, los controles resaltados, la línea y el círculo

Las boyas (src/buoys/)
job.js                Primera misión: puntos, precios, cuenta y pasos
battery.js            La batería, que pasa de una mano a otra
index.js              El equipo del muelle, las escenas y el cobro

Los que hablan de cerca (src/talk/)
index.js              Los esculpe en otro hilo (worker.js) mientras se mira el inicio
pelican.js, martin.js Cuerpo y ropa de cada uno (clothes.js, rig.js)
actor.js              Respira, parpadea, gesticula y mueve la boca con el texto
pack.js               Malla compacta para la gráfica

Los camarógrafos (src/film/)
trip.js               Datos, cuenta y pasos; sin gráficos
index.js              Encuentro, precio, viaje, escena de las fotos y pago
gear.js               Las dos cámaras, sus correas y su balanceo
finder.js             Visor, tiempo y fotos sobre la pantalla
(sus cuerpos: src/captain/body.js y kit.js; se esculpen en un hilo aparte con src/talk/worker.js)

El biólogo (src/biologist/)
body.js               Su malla con huesos: ropa de turista y traje de buceo
actor.js              Posturas y movimiento: andar, saltar, sentarse, bucear
reach.js              Lleva la mano derecha a un punto
trip.js               Pasos del viaje, pago (PAY), buceo (DIVE) y descanso (REST)
index.js              La misión: qué dice y cuándo

Animales (src/wildlife/)
schedule.js           Cuándo aparece cada uno
beasts.js             Mallas de la ballena, el cocodrilo y el tiburón
index.js              Cómo se mueven

Personajes (src/captain/)
looks.js              Emma y Santiago: nombre, altura y colores
body.js               Su malla y su ropa
index.js              Postura al timón: la mano sigue a la caña
choose.js             Pantalla para elegir personaje, la misma en todos los modos

Inventario (src/inventory/)
gear.js               Cañas y skins a la venta, y equipo en uso
portraits.js          Dibujo de cada artículo
index.js              La ventana: comprar y usar

Tormenta (src/weather/)
storm.js              Cuándo y dónde caen los rayos

Skins del barco (src/skins/)
list.js               Nombre y descripción de cada una
wardrobe.js           Carga la skin de cada barco y libera las que nadie lleva
atlas.js              Lienzo del barco en milímetros
brush.js              Pinceles comunes
ballenas.js, girasoles.js, fuego.js, medusas.js
index.js              Los dibujos

Multijugador (src/party/)
link.js               Conexiones entre jugadores y encuentro por código
race.js               Reglas de la carrera y clasificación
track.js              Movimiento suave de los barcos ajenos y choques
fleet.js              Los barcos ajenos en pantalla
voice.js              Voz por cercanía
panel.js, index.js    Pantallas y lo que une todo

Sonido (src/audio/)
sound.js              Agua, coletazos, carrete y botón de música; todo sintetizado
music.js, songs.js    Cuatro canciones de guitarra y marimba, generadas al vuelo
suspense.js           Zumbido y latido cuando ronda un depredador
sea.js                Mar envolvente, casco y lluvia
thunder.js            Truenos
room.js               Eco y volumen de efectos y música

test/                 Tests de la física, la pesca, el cielo, el perfil y los animales
```

## Las manos

Las dos manos salen de `src/fishing/view/manos-pescador.js`. Generarlas tarda unos segundos, así que van ya hechas en `assets/manos.bin` (2.1 MB) y el juego solo las descarga durante la carga. Si cambias ese archivo o las medidas de `grip.js`, abre `http://localhost:5173/herramientas/manos.html`, pulsa **Generar** y guarda el resultado en `assets/manos.bin`. Con un detalle de 0.22 en vez de 0.17 pesan menos.

## El mapa

La costa, los cerros, los muelles, los manglares y la Ruta 14 salen de datos reales, reducidos para que cruzar la bahía lleve cerca de un minuto. Las casas, los barcos y la posición exacta de las boyas y los bancos son inventados.

- **Tierra añadida:** a los datos de OpenStreetMap les faltaba el manglar de la punta de arena y dos islotes. `land_extra` los suma con polígonos en metros reales, sacados de un mapa de la zona; `mangrove` los llena de mangle.
- **Isla Pelícano:** `groves` cubre un islote con una cúpula de árboles (`rise` es su altura) y deja libre la repisa de roca (`clearing`). De cerca, cada árbol lleva sus hojas modeladas (`CLOSE` y `FINE` en `foliage.js`), y las aves, las hojas y el jardín se esculpen en otro hilo al acercarse.
- **Orillas:** al pie de los cerros hay roca y selva hasta el agua; en `beaches` se deja playa. `labels` son nombres que solo salen en el mapa.
- **Selva de los cerros:** `src/world/forest.js` planta miles de árboles; `SPACING` es la separación y `LEVELS` cuántos se ven según la distancia. En `src/visual/settings.js`, `worldReach.forest` acorta o alarga ese alcance por calidad.
- **Neblina de las cimas:** `MIST` en `src/world/mist.js`: `low` y `high` son las alturas entre las que se cierra; `amount: 0` la quita.
- **Expansiones:** la segunda (Isla Pelícano, Kilómetro 5, Bajo Chontales y manglar sur) se abre al pescar 5 especies distintas (`unlock_species`). Desde código: `world.setExpansionUnlocked(id, true)`.
- **Mapa 2D y medidas:** usa los mismos datos que el mapa 3D. Las distancias son las reales de Golfito; en una prueba de 5.88 km el error fue de 17 m (0.3 %). `createPlane` en `src/chart/plane.js` convierte entre el mundo y las coordenadas (1 km = 45 unidades del juego) y da la distancia entre dos puntos; `chart.segment` devuelve el segmento trazado, sin redondear. El mapa mide 8.77 × 8.50 km.
- **Lo que no es exacto:** la profundidad se estima por la distancia a la orilla, las casas son inventadas y el barco y los objetos son más grandes que a escala. Por eso los m/s de la pantalla no sirven para calcular tiempos sobre el mapa.
- **Acabado de animales, peces y personas:** `LIVING` en `src/visual/living.js`: `outline` es el grosor del contorno en píxeles (0 lo quita), `shadow` la fuerza de la sombra suave y `shadowSize` su resolución. La luz de borde se gradúa en cada material con el define `LIVE`. El mapeo tonal (ACES) es el de toda la escena.
- **Dónde vive cada animal:** distancias en `HABITAT`, en `src/world/habitat.js`.
- **Direcciones de prueba:** `?en=manglar_sur` (o el `id` de otro lugar o banco abierto) empieza allí, `?todo` abre todo, `?prueba` trae además todas las cañas y skins sin tocar la partida guardada, y `?lobby` carga el recinto de 20×20 m.
- **Bancos:** cada uno tiene su lista de especies en `fishing_zones`. Las aves los señalan y ahí pican antes.
- **Fuera de los bancos:** `waters` dice qué pica en manglares, muelles, orilla y mar abierto. El pargo y la corvina solo están en los manglares.
- **Objetos:** se añaden en `props` con `pos` en metros reales (x al este, z al sur, desde 8,62° N 83,165° O). `golfito_props.js` define la forma y el obstáculo de cada tipo.
- **Modelos propios:** en `models`, por `id` o por tipo de objeto con `pos`:

  ```json
  "models": { "cargo_ferry": { "url": "modelos/ferri.glb", "scale": 1, "rot_y": 0 } }
  ```

  La ruta parte de `src/world/`. El modelo va en metros, con la proa en +z. Se leen mallas sin comprimir, sin animaciones y con una sola textura de color. El choque sigue siendo el del objeto original. Si el archivo falla, se usa el hecho con código.
- **Rendimiento:** `worldReach` en `src/visual/settings.js` fija a qué distancia se ve cada nivel de detalle.

Datos del mapa: © colaboradores de [OpenStreetMap](https://www.openstreetmap.org/copyright) (ODbL). Relieve: [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) (SRTM y otras fuentes).

## Ajustar la física

En `src/config.js`:

- **Lobby circular (`?lobby`):** `LOBBY.shape = 'circle'` (20 m de diámetro).
- **Más derrape:** baja `BOAT.lateralDrag`.
- **Giro más cerrado:** sube `BOAT.maxTurnRate`.
- **Más inercia al soltar:** baja `BOAT.linearDrag`.

## Ajustar la pesca

En `src/fishing/settings.js`:

- **Más fácil:** baja `LINE.tensionPull` (tensión que añade el pez) o sube `LINE.relax` (rapidez con la que cede).
- **Peleas más cortas:** sube `LINE.reelSpeed` o `FISH.tireRate`.
- **Pez más rápido:** sube `FISH.sprintSpeed`.
- **Especies:** `weight` en `species.js` marca lo a menudo que pica cada una. `speciesAt(x, z)` en `FishingSystem` permite limitar especies por zona.
- **Captura:** `LANDING` marca los segundos de cada parte; `hold` es el tiempo que se enseña el pez.
- **Música:** tecla M o el icono de la nota. El volumen es `VOLUME` en `music.js`; las canciones están en `songs.js`.
- **Voz:** a qué distancia se oye, en `HEAR`, en `src/party/voice.js`.
- **Personajes:** uno nuevo es una entrada en `src/captain/looks.js` y su cara y ropa en `body.js`. Las formas están en `head.js`, `limbs.js` y `clothes.js`.
- **Rayos:** cada cuánto y a qué distancia caen, en `STORM`, en `src/weather/storm.js`. El oleaje con lluvia es `SWELL`, en `src/visual/settings.js`.
- **Rareza y precios:** cada nivel y lo que cuesta, en `RARITY`, en `src/economy/rarity.js`. El nivel de cada artículo es su `rarity`, en `src/rods/list.js` y `src/skins/list.js`.
- **Cañas:** lo que hace cada atributo y la cualidad de cada caña están en `src/rods/effects.js`.
- **Skins del barco:** Una nueva es un dibujo en `src/skins/` y su entrada en `list.js` e `index.js`. En el bote compartido, qué skin se ve lo decide `src/together/coat.js`.
- **Mar y lluvia:** los volúmenes están en `SEA`, en `sea.js`.
- **Suspenso:** el volumen es `SUSPENSE.volume`, en `suspense.js`.
- **Animales:** las horas, probabilidades y noches están en `VISITS`, en `src/wildlife/schedule.js`.
- **Espera de la picada:** `BITE.minWait` y `BITE.maxWait`, en segundos.
- **Dificultad:** `BITE.react` es el tiempo para apretar cuando pica un pez medio; si no se aprieta, rompe la cuerda y se va. `LINE.runOut` son los segundos que se puede dejar de recoger en la pelea. Los peces rápidos y fuertes dan menos.
- **Distancia de lance:** `CAST.minDistance` y `CAST.maxDistance`.
- **Altura y ángulo de la vista:** `CAMERA_FP.eye` y `CAMERA_FP.basePitch`.
- **Caña más blanda:** sube `ROD.maxBend`.

`FishingSystem`, `FishingLinePhysics` y `FishAI` no dependen del render, y nada de la pesca modifica la física del barco: al pescar solo recibe la orden de freno.

## Ajustar dinero, gasolina y misión

En `src/economy/prices.js`: `TANK` (litros), `BURN` (litros por kilómetro recorrido), `PRICE` (colones por litro), `COLONES` (escala de todos los precios de los peces), `LOW` (aviso), `ROWING` (fuerza al remar) y `SEEK` (cuánto más vale un pez que solo vive en un sitio). Los retos están en `MISSIONS`, en `src/economy/missions.js`.

En `src/buoys/job.js`: `MEETING` y `BUOY` (puntos del mapa, en km), `HAUL` (colones por km) y `SWAP` (cambio de batería). El consumo y el precio de la gasolina son los de `prices.js`. El total se calcula con esos datos. El muelle del equipo es `dock_marina_01`, en `src/world/golfito_map.json`: si cambias `MEETING`, muévelo también.

## Ajustar el aspecto

En `src/visual/settings.js`. Recarga la página para ver los cambios. El fondo de la pantalla principal está en `src/visual/backdrop.js`: el mar con la ballena, el cielo con el pelícano y el agua turquesa con el pez vela se turnan cada `STAY` segundos, con un fundido de `FADE`. Las burbujas, el sitio de los tres animales y los colores del texto (`.aloft` y `.shallows`) están en `style.css` (`#whale`).

Para ver una hora concreta sin esperar, abre el juego con `?hora=0.55` (0 a 1; el atardecer está entre 0.5 y 0.62). Con `?lluvia` llueve todas las tardes y la partida empieza justo antes; con `?lluvia&rayos` hay tormenta siempre. Con `?animal=ballena`, `?animal=cocodrilo` o `?animal=tiburon` ese animal aparece a los pocos segundos de pulsar Jugar.

| Parámetro | Qué hace |
| --- | --- |
| `PALETTE` | Todos los colores, en sRGB |
| `DAY.length`, `.start` | Segundos que dura un día (300) y hora a la que empieza la partida |
| `DAY.keys` | Colores, luz y exposición a cada hora |
| `DAY.rainChance` | Probabilidad de lluvia por tarde (0.7 = 70 %) |
| `QUALITY.*.rain` | Cantidad de lluvia en cada calidad |
| `CAMERA_VIEW` | Distancia, altura y campo de visión |
| `WAVES` | Olas largas; mueven a la vez el agua y la panga |
| `WATER.ripple`, `.speed` | Altura y velocidad del rizado fino |
| `WATER.roughness` | Más alto = brillo del sol más ancho y apagado |
| `WATER.sunGlints` | Intensidad del brillo del sol |
| `WATER.scatter` | Luz verde azulada en olas y agua removida |
| `WATER.foam`, `WATER.wakeHeight` | Espuma y altura de la estela |
| `WATER.absorption` | Rapidez con la que se oscurece lo sumergido |
| `FOG.inside`, `FOG.outside` | Densidad de la bruma dentro y fuera del lobby |
| `FOG.height`, `FOG.variation` | Altura de la capa y variación por ruido |
| `MATERIAL.wear` | Desconchones, chorretones y manchas (0 = recién pintado) |
| `MATERIAL.relief` | Relieve de la veta, las arrugas y los cabos |
| `MATERIAL.translucency` | Luz a través de la lona |
| `POST.exposure`, `POST.vignette` | Exposición previa a ACES y viñeta |
| `POST.aoStrength`, `POST.aoRadius` | Oclusión ambiental |

## Cómo funciona

- **Agua:** suma olas largas, un rizado fino horneado a cuatro escalas y la estela simulada. Refleja el cielo y el barco según el ángulo (Fresnel), el sol brilla por microfacetas (GGX) y la luz se absorbe con la profundidad.
- **Panga y perímetro:** un solo material con cinco acabados. La veta, los desconchones y las manchas son procedurales; el brillo usa microfacetas, y el sol reflejado en las olas baila sobre el casco.

## Rendimiento

| Preset | Píxeles | Reflejo y refracción | Oclusión (SSAO) | Niebla |
| --- | --- | --- | --- | --- |
| Bajo | 0,8 MP | No | Solo contacto analítico | 3 pasos |
| Medio | 1,5 MP | 35 % | 6 muestras | 4 pasos, ½ resolución |
| Alto | 2,2 MP | 60 % | 12 muestras | 9 pasos, ½ resolución |

Medido navegando a 1920×1080 en una Intel Iris Xe integrada: Bajo y Medio mantienen 60 FPS. Alto queda en torno a 57 tras reducir su resolución; está pensado para una gráfica dedicada.

Si el equipo no llega a 60 FPS (por ejemplo, un portátil con batería), el juego baja la resolución solo y la va recuperando en cuanto vuelve a ir fluido. Pulsa otra vez la calidad activa para volver al máximo de inmediato.

**En hardware modesto**, por orden:

1. Pulsa `1` (Bajo).
2. Edita `QUALITY` en `settings.js`: `megapixels` es lo que más pesa. Con `0` se desactivan `mirrorScale`, `aoSamples` y `msaa`; `fogSteps` debe ser al menos 1.

## Tests

Opcionales; necesitan [Node.js](https://nodejs.org) 20 o superior.

```bash
npm test
```

## Publicar

```bash
git init -b main
git add .
git commit -m "Beta jugable del lobby"
git remote add origin https://github.com/USUARIO/REPO.git
git push -u origin main
```

Para jugarlo online, activa GitHub Pages en *Settings → Pages* con la rama `main` y la carpeta raíz.
