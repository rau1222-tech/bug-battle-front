# Manual de uso — Bug Hunters

**Bug Hunters** (el proyecto se llama internamente **Bug Battle**) es un juego de cartas coleccionables 1 contra 1 en el que dos cazadores compiten por reducir la complejidad de un Bug. Los **Programadores** atacan al Bug, los **QA** presionan las cartas rivales y los **Consumibles** te sacan de apuros. Gana quien se lleve **2 de las 3 rondas**.

Este manual explica cómo crear tu cuenta, conseguir cartas, montar mazos, jugar contra la IA, disputar partidas PvP y usar las opciones de perfil y administración.

> **Versión:** diciembre de 2026. El manual describe la versión actual del proyecto. Si la interfaz cambia, los nombres de los botones pueden variar ligeramente.

---

## Ruta rápida para tu primera partida

1. Crea tu cuenta con email o Google y elige tu nombre de cazador.
2. Entra en **Reclutar** y abre tus primeros sobres. Empiezas con **300 monedas**, suficientes para **3 sobres** al precio por defecto.
3. Ve a **Mis Mazos**. Puedes jugar directamente con un mazo predefinido o crear el tuyo.
4. Marca un mazo como **activo** y pulsa **JUGAR VS IA** en la pantalla principal.
5. Cuando te sientas cómodo, entra en **ONLINE PvP** para retar a otros jugadores.

> No necesitas crear un mazo desde cero para empezar: los mazos predefinidos son jugables y se pueden duplicar si quieres editarlos.

---

## Contenido

1. [Qué necesitas para jugar](#1-qué-necesitas-para-jugar)
2. [Crear tu cuenta y entrar por primera vez](#2-crear-tu-cuenta-y-entrar-por-primera-vez)
3. [La pantalla principal](#3-la-pantalla-principal)
4. [Reclutar cartas: sobres y colección](#4-reclutar-cartas-sobres-y-colección)
5. [Mis Mazos: crear y editar un mazo](#5-mis-mazos-crear-y-editar-un-mazo)
6. [Partida contra la IA](#6-partida-contra-la-ia)
7. [PvP online](#7-pvp-online)
8. [Perfil, estadísticas y ajustes](#8-perfil-estadísticas-y-ajustes)
9. [Herramientas de administración](#9-herramientas-de-administración)
10. [Preguntas frecuentes y solución de problemas](#10-preguntas-frecuentes-y-solución-de-problemas)
11. [Glosario](#11-glosario)
12. [Apéndice A: cartas y habilidades](#apéndice-a-cartas-y-habilidades)
13. [Apéndice B: reglas rápidas](#apéndice-b-reglas-rápidas)
14. [Apéndice C: ejecutar el juego en local](#apéndice-c-ejecutar-el-juego-en-local)

---

## 1. Qué necesitas para jugar

### Como jugador

- Un **navegador moderno** (Chrome, Edge, Firefox o Safari actualizados).
- Conexión a Internet para iniciar sesión, guardar la colección, abrir sobres y jugar PvP.
- Una cuenta con **email y contraseña** o una cuenta de **Google**.
- Opcionalmente, auriculares o altavoces: hay efectos de sonido y música.

El juego funciona en escritorio y en móvil. En pantallas táctiles, algunas acciones se hacen manteniendo pulsada una carta o tocando directamente sobre el objetivo.

### Como administrador del proyecto

Si quieres ejecutar el juego en tu propio equipo, al final del manual tienes los pasos de instalación y las variables de entorno. Para jugar solo necesitas la URL del juego y una cuenta.

---

## 2. Crear tu cuenta y entrar por primera vez

### 2.1. Registro con email

1. Abre la pantalla de acceso.
2. Elige la pestaña **REGISTRO**.
3. Introduce tu **email**, una **contraseña** y la confirmación de la contraseña.
4. Pulsa **CREAR CUENTA**.

La contraseña debe tener **al menos 6 caracteres**. Si el proyecto exige confirmación por correo, verás un aviso para revisar tu email antes de entrar. Revisa también la carpeta de spam.

### 2.2. Entrar con Google

Pulsa **Continuar con Google** o **Registrarse con Google**. La cuenta se crea automáticamente la primera vez. Si ya has jugado con Google, se recuperan tu perfil, colección y mazos.

### 2.3. Elegir nombre de cazador

La primera vez que entras se te pide un **nombre de jugador**:

- Debe tener entre **2 y 40 caracteres**.
- Puedes cambiarlo más adelante desde **Editar perfil**.
- Si entras con Google, se propone el nombre de tu cuenta, pero puedes modificarlo.

Al crear el perfil recibes:

- **300 monedas** 🪙.
- Una **colección inicial** con 2 copias de las cartas comunes y raras disponibles. Es suficiente para montar un mazo completo de 20 cartas.

Como ya tendrás 2 copias de esas cartas, si vuelven a aparecer en un sobre se convertirán en oro.

### 2.4. Tour inicial con Byte

La primera vez aparece **Byte**, la mascota del juego, para explicarte el menú principal. Puedes:

- Avanzar con **Siguiente**.
- Volver con **Atrás**.
- Saltar el tour con **Saltar intro**.
- Terminar con **¡A cazar!**.

Si lo saltas, puedes volver a verlo desde **Ajustes → Guía → Repetir intro**.

### 2.5. Idioma

El juego está disponible en **español**, **inglés** y **francés**. Puedes cambiar el idioma desde:

- El selector de la pantalla de acceso.
- El menú de perfil, una vez dentro.

La elección se guarda en el navegador. La primera vez se intenta detectar el idioma del navegador.

---

## 3. La pantalla principal

La pantalla principal reúne tu ficha de jugador y los accesos a todas las pantallas.

### 3.1. Tu ficha

En la parte izquierda ves:

- Tu **avatar**, nombre y email.
- Tus **monedas** 🪙.
- Cuántos **mazos** tienes.
- Tu **mazo activo**, es decir, el que se usará al pulsar **JUGAR VS IA**.
- El botón **Cambiar**, que te lleva a **Mis Mazos** para elegir otro mazo activo.

### 3.2. Menú principal

| Opción | Para qué sirve |
|---|---|
| **JUGAR VS IA** | Partida rápida contra la IA usando tu mazo activo. |
| **ONLINE PvP** | Buscar rival aleatorio, crear una partida privada o unirte con un código. |
| **Reclutar** | Abrir sobres, conseguir cartas nuevas y ver tu colección. |
| **Mis Mazos** | Crear, editar, duplicar y seleccionar mazos. |
| **Crear Carta** | Solo aparece para administradores. Diseñar o editar cartas. |

### 3.3. Menú de perfil

En la esquina superior derecha está tu nombre y avatar. Al pulsarlo se abre un menú con:

- Tus **victorias**, **derrotas** y **ratio** en PvP online.
- **Mis datos**: editar nombre y avatar.
- **Cambiar contraseña** o **Crear contraseña**, según tu tipo de cuenta.
- **Ajustes**.
- Interruptor rápido de **efectos de sonido**.
- **Cerrar sesión**.

---

## 4. Reclutar cartas: sobres y colección

La pantalla **📦 RECLUTAMIENTO** sirve para conseguir cartas nuevas. Se entra desde **Reclutar** en el menú principal.

### 4.1. Banners

Un **banner** es una colección temporal de cartas. Cada banner muestra:

- Su **título**.
- Su estado: **Activo**, **Programado** o **Finalizado**.
- Sus fechas de inicio y fin.
- El **coste por sobre** y cuántas cartas incluye.
- La lista de cartas disponibles y su probabilidad por extracción.

Los jugadores normales solo ven banners **activos**. Los administradores también ven los programados y finalizados para poder gestionarlos.

### 4.2. Comprar y abrir un sobre

1. Selecciona un banner.
2. Comprueba el coste: por defecto **100 monedas** por **3 cartas**, aunque cada banner puede tener otro precio y otra cantidad. Con las **300 monedas** iniciales puedes abrir **3 sobres** al precio por defecto.
3. Pulsa el sobre 🎁.
4. Espera la animación de apertura.
5. Pulsa **👆 REVELAR SIGUIENTE** para descubrir cada carta.
6. Cuando hayas visto todas, pulsa **✅ RECOGER** para volver a la tienda.

Para comprar necesitas:

- Suficiente **oro**.
- Que el banner esté **activo**.
- Que el banner tenga cartas.

Si no se cumple alguna condición, el botón aparece desactivado y se muestra un aviso como **Monedas insuficientes**. Si eres administrador y el banner no está activo, también verás **Aún no ha comenzado** o **Banner finalizado**.

### 4.3. Copias, rareza y cartas repetidas

- Puedes tener como máximo **2 copias** de cada carta.
- Si una carta del sobre es de la que ya tienes 2 copias, se convierte automáticamente en **oro**.
- En la lista del banner, las cartas que ya tienes al máximo llevan la etiqueta **MÁX**.
- En el resultado, las repetidas llevan la etiqueta **REPETIDA** y muestran el oro recibido.

Conversión de cartas repetidas:

| Rareza | Oro recibido |
|---|---:|
| Común | 5 🪙 |
| Rara | 10 🪙 |
| Épica | 20 🪙 |
| Legendaria | 100 🪙 |

La rareza se calcula a partir del peso de la carta, no del peso que tenga dentro del banner:

| Rareza | Peso de carta |
|---|---:|
| Legendaria | ≤ 5 |
| Épica | ≤ 10 |
| Rara | ≤ 30 |
| Común | > 30 |

> **Importante:** la columna **Prob.** indica la probabilidad **por extracción** (por carta sacada), no la probabilidad de que salga una carta concreta en un sobre completo.

### 4.4. Colección

Debajo de los banners está la sección **Colección**. Muestra todas las cartas del juego, su rareza y cuántas copias tienes:

- Si tienes 0 copias, la carta aparece apagada.
- Las cartas que tienes muestran su cantidad con el formato **×N**.

Para usar una carta en un mazo personalizado, primero debes tener al menos una copia.

### 4.5. Preguntar a la IA

El botón **Preguntar a la IA** abre el **Asistente de banners**. Puede ayudarte a:

- Comparar banners.
- Saber qué banner te conviene según tu colección.
- Ver dónde conseguir una carta concreta.
- Consultar costes, oro disponible y probabilidad por extracción.
- Saber qué cartas importantes te faltan.

El asistente funciona con la **IA local** del equipo donde se ejecuta el juego. No es un chatbot general: si le preguntas por temas ajenos a banners, cartas o colección, responderá que solo puede ayudar con eso.

La primera vez puede que falte el motor o el modelo de IA. En ese caso:

- Se muestra el estado y el tamaño aproximado de la descarga.
- Puedes pulsar **Preparar IA local**.
- La descarga puede superar **1 GB**.
- Si no está disponible, puedes consultar manualmente las fichas de los banners.

---

## 5. Mis Mazos: crear y editar un mazo

Entra desde **Mis Mazos** en el menú principal o desde **Cambiar** en tu ficha.

### 5.1. Mazos predefinidos y mazos propios

La pantalla tiene dos secciones:

- **Mazos predefinidos**: listos para jugar y **no se pueden editar**.
- **Mis mazos personalizados**: los creas tú y puedes editarlos, duplicarlos o eliminarlos.

Mazos predefinidos:

| Mazo | Emoji | Estilo |
|---|---|---|
| **Ataque Frontal** | ⚔️ | Agresivo, con programadores de alto poder. |
| **Defensa Total** | 🛡️ | Control con QA para eliminar amenazas. |
| **Equilibrio** | ⚖️ | Mezcla balanceada, ideal para empezar. |
| **Prueba Consumibles** | 🧪 | Centrado en consumibles para probar la mecánica. |

Los mazos predefinidos se pueden **duplicar** para convertirlos en una copia editable. No se pueden borrar ni modificar directamente. Son jugables sin necesidad de tener sus cartas en la colección.

### 5.2. Reglas de un mazo

Un mazo válido debe cumplir:

- **Exactamente 20 cartas**.
- **Máximo 2 copias** de la misma carta.
- Solo cartas que **posees** (en mazos personalizados).
- Tener un **nombre**.

El contador del editor muestra `20/20` cuando está completo. El botón **GUARDAR** se activa solo cuando el mazo es válido.

### 5.3. Crear un mazo paso a paso

1. Pulsa **CREAR MAZO NUEVO**.
2. Elige un **icono** para el mazo.
3. Escribe un **nombre**.
4. En el **Catálogo**, filtra por tipo:
   - **Todas**
   - **Prog**
   - **QA**
   - **Cons**
5. Usa el buscador **Buscar carta…** si conoces el nombre.
6. Ordena por **Coste**, **Rareza** o **Nombre**.
7. Activa **Mis cartas** para ocultar las que no posees.
8. Pulsa **+** para añadir una copia o **−** para quitarla.
9. Revisa la **Curva de coste** y el contador del mazo.
10. Pulsa **GUARDAR**.

Mientras editas:

- Mantén pulsada una carta (o haz clic derecho) para ver su **descripción, estadísticas y habilidades**.
- Si intentas salir con cambios sin guardar, se pide confirmación.
- Una carta sin copias suficientes muestra un aviso como **Solo tienes 1 copia** o **No tienes esta carta**.
- Si el mazo está lleno, aparece **Mazo completo (20 cartas)**.

### 5.4. Generar un mazo con IA

En el editor, pulsa **Generar con IA**.

1. Elige una **Estrategia**:
   - **Equilibrada**: curva estable, mezcla de tipos, daño y supervivencia.
   - **Agresiva**: presión temprana, ataques baratos y daño directo al Bug.
   - **Defensiva**: QA, control, cordura y recuperación.
2. Pulsa **Generar**.
3. La IA propone **20 cartas de tu colección**.
4. El resultado se carga en el editor, pero **no se guarda automáticamente**.
5. Puedes editarlo, volver a generarlo, deshacerlo con **Deshacer** o guardarlo con el flujo normal.

La IA local puede tardar o no estar disponible. En ese caso:

- Se puede usar el **generador de respaldo**, que también respeta la estrategia y las reglas.
- Si tu colección no permite reunir 20 cartas válidas, se muestra un error y el editor no cambia.
- La primera preparación de la IA puede descargar más de **1 GB**.

### 5.5. Marcar el mazo activo

El **mazo activo** es el que se usa al pulsar **JUGAR VS IA** desde la pantalla principal.

- Pulsa el icono de check en la tarjeta de un mazo para marcarlo como activo.
- Solo se puede activar un mazo **válido de 20 cartas**.
- En la pantalla principal, **Cambiar** te lleva directamente a **Mis Mazos**.
- El mazo activo se guarda en tu perfil.

### 5.6. Otras acciones

- **JUGAR**: inicia una partida contra la IA con ese mazo.
- **Editar**: solo en mazos personalizados.
- **Duplicar**: crea una copia editable.
- **Eliminar**: solo en mazos personalizados; pide confirmación.

---

## 6. Partida contra la IA

Pulsa **JUGAR VS IA** en la pantalla principal o **JUGAR** en cualquier mazo válido.

Si no tienes un mazo activo, el juego te llevará a **Mis Mazos** para que elijas o crees uno.

### 6.1. Objetivo

Cada ronda tiene un **Bug** con una **complejidad** (su vida). Gana la ronda quien la reduzca a **0**. La partida es al **mejor de 3 rondas**: el primero en ganar **2 rondas** se lleva la partida.

Los Bugs posibles son:

| Bug | Complejidad | Contraataque | Estilo que favorece |
|---|---:|---:|---|
| **NullPointer** | 10 | 1 | Equilibrado. |
| **Heisenbug** | 9 | 2 | Pocos golpes fuertes; castiga atacar con cartas frágiles. |
| **Legacy Code** | 13 | 0 | Enjambre de cartas baratas; no contraataca. |

Cada ronda usa un Bug distinto: el catálogo se baraja al empezar la partida y no se repite.

### 6.2. El tablero

En la pantalla de partida ves:

- El **Bug central**, con su complejidad actual y máxima.
- Tu **tablero** y el del rival, con **4 espacios** cada uno.
- Tu **mano**.
- Tu **energía** ⚡.
- El **turno** actual.
- El **registro** de acciones.
- Botones de **Ajustes**, silencio y salida.

### 6.3. Cómo se juega un turno

Al empezar tu turno:

1. Robas **1 carta**, salvo en el primer turno.
2. Recibes **3⚡** de energía, más los bonus que correspondan.
3. Puedes realizar acciones mientras tengas cartas y energía.

Acciones disponibles:

- **Colocar cartas** de la mano en el tablero.
- **Atacar al Bug** con un Programador.
- **Atacar una carta rival** con un QA.
- **Usar habilidades especiales** de una carta del tablero.
- **Usar consumibles** desde la mano.
- **SALTAR TURNO** cuando hayas terminado.

Cada carta puede actuar **una vez por turno**. Después de actuar, queda marcada como **Ya actuó** hasta tu siguiente turno.

### 6.4. Tipos de carta

| Tipo | Qué hace | Dónde se coloca |
|---|---|---|
| **Programador** | Ataca al Bug y reduce su complejidad. | En el tablero. |
| **QA** | Ataca cartas rivales y reduce su **cordura**. | En el tablero. |
| **Consumible** | Aplica un efecto desde la mano. | No ocupa espacio en el tablero. |

Los **Programadores** no pueden atacar cartas rivales. Los **QA** no atacan al Bug: su trabajo es desgastar o eliminar las cartas del rival.

### 6.5. Energía

- Recibes **3⚡** al empezar cada turno.
- La energía sobrante se acumula hasta un máximo de **10⚡**.
- Si dañaste al Bug en tu turno, recibes **+1⚡** extra al empezar tu siguiente turno.
- El segundo jugador empieza con **1⚡** adicional, por lo que abre con **4⚡** frente a los **3⚡** del primero.
- Al empezar una nueva ronda, cada jugador recibe **+1⚡** por cada **3 de daño** hecho al Bug en la ronda anterior, con un máximo de **+2⚡**.

La energía se gasta en:

- **Colocar** una carta: coste de la carta.
- **Atacar**: coste de ataque de la carta.
- **Usar una habilidad**: coste indicado en la habilidad.
- **Usar un consumible**: coste del consumible.

### 6.6. Cordura y contraataque

Cada carta en mesa tiene **cordura** 🧠. Cuando un QA ataca a una carta rival, le resta cordura. Si la cordura llega a **0**, la carta se destruye.

El Bug también contraataca:

- Al final de un turno en el que un jugador ha dañado al Bug, este golpea a la **carta con más potencia real** de ese jugador.
- Si hay empate, golpea a la carta situada más a la izquierda.
- Resta su **potencia de contraataque** a la cordura de la carta.
- Si la cordura llega a 0, la carta se destruye.
- **Legacy Code** no contraataca.

### 6.7. Habilidades y consumibles

Mantén pulsada una carta (o haz clic derecho) para inspeccionarla. El menú **Elegir acción** muestra las opciones disponibles:

- **Ataque básico**.
- **Habilidades especiales**.
- Ataques a cartas rivales, si eres QA.
- Acciones deshabilitadas si no hay objetivos o energía suficiente.

Los **consumibles** se usan de dos formas:

1. **Arrastrar** el consumible desde la mano hasta el objetivo válido.
2. **Tocar** el consumible y después tocar el objetivo.

Los objetivos posibles son:

- El **Bug**.
- Una **carta aliada**.
- Una **carta rival**.

Después de usarlo, el consumible se descarta.

### 6.8. Límites de la partida

- **Mano inicial:** 4 cartas.
- **Robo por turno:** 1 carta, salvo el primer turno.
- **Límite de mano:** 6 cartas. Si la mano está llena, no robas.
- **Espacios de tablero:** 4 por jugador.
- **Límite de turnos por ronda:** 30 turnos sumando ambos jugadores.
- Si se alcanza el límite, gana la ronda quien haya hecho **más daño al Bug**.
- Si hay empate en daño, gana quien **no empezó** la ronda.
- La primera ronda empieza un jugador aleatorio; las siguientes las empieza quien perdió la anterior.

### 6.9. Terminar la partida

Al acabar una ronda verás el resultado y podrás continuar con **SIGUIENTE RONDA**. Al terminar la partida:

- **¡VICTORIA!** si ganas.
- **DERROTA** si pierdes.
- **EMPATE** si se produce un empate técnico.

Botones disponibles:

- **NUEVA PARTIDA**.
- **VOLVER AL MENÚ**.

### 6.10. Recompensas contra la IA

- Ganar: **150 monedas**.
- Perder: **50 monedas**.
- Hay un límite de **800 monedas por día UTC** contra la IA. Si lo alcanzas, verás **Límite diario de oro contra el bot alcanzado**.
- Abandonar la partida **no da oro**.

Las victorias y derrotas que se muestran en tu perfil son las de **PvP online**; las partidas contra la IA no cuentan para ese registro.

### 6.11. Salir de una partida

El botón de salida abre el diálogo **¿Abandonar la partida?**:

- **Contra la IA:** perderás el progreso de esa partida.
- **Online:** la partida contará como derrota.

Puedes pulsar **SEGUIR** para continuar o **SALIR** para abandonar.

---

## 7. PvP online

Entra desde **ONLINE PvP** en el menú principal.

### 7.1. Requisitos

Para jugar online necesitas un **mazo válido**:

- Exactamente **20 cartas**.
- Máximo **2 copias** de cada carta.

Si no tienes ninguno, la pantalla te mostrará **Necesitas un mazo de 20 cartas (máx. 2 copias)** y un enlace a **Ir a mis mazos**.

### 7.2. Elegir mazo

En **1. Elige tu mazo** aparecen tus mazos válidos, tanto predefinidos como personalizados. Elige uno antes de buscar o crear una partida.

### 7.3. Buscar rival aleatorio

1. Elige tu mazo.
2. Pulsa **🎲 BUSCAR PARTIDA ALEATORIA**.
3. Verás **🔎 BUSCANDO RIVAL…** con el tiempo transcurrido.
4. Puedes cancelar con **CANCELAR**.

Cuando se encuentra un rival, se muestra **¡RIVAL ENCONTRADO!** y comienza la partida.

### 7.4. Crear una partida privada

1. Elige tu mazo.
2. Pulsa **CREAR PARTIDA**.
3. Se genera un **código de 6 caracteres**.
4. Comparte el código con tu rival o pulsa:
   - **📋 COPIAR CÓDIGO**.
   - **🔗 COPIAR ENLACE**.
5. Espera a que se una. Puedes cancelar mientras esperas.

El enlace copiado lleva directamente a la pantalla de online con el código rellenado.

### 7.5. Unirse con un código

1. Escribe el código en **Código de partida**.
2. Pulsa **UNIRSE**.

El código tiene 6 caracteres y no usa letras o números que se confunden fácilmente (I, O, 0, 1).

### 7.6. Reglas y tiempos del PvP

- Cada turno dura **90 segundos**.
- La pausa entre rondas dura **10 segundos**.
- Si se agota el turno, la acción pasa automáticamente.
- **3 turnos agotados seguidos** suponen la derrota.
- Si el rival se desconecta, aparece un aviso. Cuando su turno expire podrás salir sin perder; si acumula 3 turnos agotados seguidos, pierde la partida.
- Si sales de una partida activa, cuenta como **derrota** y no recibes oro.

Las partidas online se calculan en el servidor, así que ambos jugadores ven el mismo estado y las mismas reglas.

### 7.7. Recompensas y estadísticas

Al terminar una partida online:

- **Ganador:** 150 monedas.
- **Perdedor:** 50 monedas.

Las victorias, derrotas y el ratio se guardan en tu perfil. Abandonar no da oro.

---

## 8. Perfil, estadísticas y ajustes

### 8.1. Mis datos

Desde el menú de perfil, pulsa **Mis datos** para:

- Cambiar tu **nombre de jugador**.
- Cambiar la **URL de tu imagen de perfil**.
- Ver tu email asociado.

La imagen debe ser una URL que empiece por `http://` o `https://`. Si la dejas vacía, se usan tus iniciales.

### 8.2. Contraseña

Si entras con email, puedes usar **Cambiar contraseña**:

1. Se envía un **código de verificación** a tu email.
2. Introduce el código.
3. Escribe la nueva contraseña y repítela.
4. Pulsa **CAMBIAR**.

Si entras con Google y aún no tienes contraseña, la opción se llama **Crear contraseña**. Así podrás entrar también con email y contraseña.

### 8.3. Ajustes

El diálogo **Ajustes** permite personalizar la experiencia:

- **Idioma:** español, inglés o francés.
- **Color del tema:**
  - **Neón**
  - **Matrix**
  - **Synthwave**
  - **Ámbar**
  - **Carmesí**
- **Efectos de sonido:** activar o desactivar.
- **Volumen:** control deslizante.
- **Reducir animaciones:** desactiva transiciones y efectos de movimiento.
- **Repetir intro:** vuelve a ver el tour de Byte.
- **Cerrar**.

En la partida también hay un botón de **Ajustes** y un botón de silencio.

### 8.4. Cerrar sesión

Pulsa **Cerrar sesión** en el menú de perfil. Se pedirá confirmación. Tendrás que volver a iniciar sesión para jugar.

### 8.5. Eliminar cuenta

Desde **Editar perfil** puedes acceder a la **Zona de peligro** y pulsar **Eliminar cuenta**.

- Se borrarán para siempre tu perfil, colección, mazos y monedas.
- Para confirmar, debes escribir tu **nombre de jugador**.
- La acción **no se puede deshacer**.

---

## 9. Herramientas de administración

Estas opciones solo aparecen si tu cuenta tiene el rol de **administrador**.

### 9.1. Crear y editar cartas

En la pantalla principal aparece **Crear Carta**. También puedes entrar en la ruta de creación de cartas si eres administrador.

El **Laboratorio de cartas** permite:

- Crear una carta nueva.
- Editar una carta existente.
- Elegir **tipo**: Programador, QA o Consumible.
- Elegir **rareza**: Común, Rara, Épica o Legendaria.
- Definir **coste**, **potencia**, **coste de ataque** y **cordura máxima**.
- Añadir una **descripción**.
- Elegir imagen:
  - **URL**.
  - **Archivo** subido.
  - **Galería** de imágenes del proyecto.
- Añadir **habilidades** y configurar su potencia, coste y duración.
- Ver una **Preview** antes de guardar.

Al guardar se muestra un aviso de confirmación. Los cambios en una carta **no afectan a partidas ya empezadas**, porque cada partida guarda una copia de las reglas al comenzar.

### 9.2. Gestionar banners

En **Reclutamiento**, los administradores ven:

- **＋ NUEVO BANNER**.
- **✏️ EDITAR BANNER** sobre el banner seleccionado.
- Banners **activos**, **programados** y **finalizados**.

El editor de banners permite configurar:

- **Título** (máximo 80 caracteres).
- **Fecha de inicio** y **fecha de fin**.
- **Coste por sobre**.
- **Cartas por sobre** (entre 1 y 10).
- **Cartas del banner**:
  - Añadir cartas.
  - Ajustar su **peso de aparición**.
  - Ver la **probabilidad** resultante.
  - Quitar cartas.

Reglas del editor:

- No se puede añadir dos veces la misma carta.
- El banner debe tener al menos una carta.
- La fecha de fin debe ser posterior a la de inicio.
- El coste debe ser un entero mayor que 0.
- El peso de aparición debe ser un entero mayor que 0.

El **peso de aparición** del banner solo decide qué carta sale dentro de ese banner. La **rareza** de la carta se calcula siempre con el peso propio de la carta.

---

## 10. Preguntas frecuentes y solución de problemas

### No tengo monedas suficientes para abrir un sobre

Gana partidas, abre sobres con cartas repetidas o consulta tu saldo en la pantalla de Reclutamiento. No hay una tienda de monedas: se ganan jugando.

### He abierto un sobre y me ha dado oro en vez de una carta

Era una carta de la que ya tenías **2 copias**. El juego la convierte automáticamente en oro según su rareza. Es normal y no se pierde la carta: ya la tenías al máximo.

### ¿Por qué una carta tiene la etiqueta MÁX?

Porque ya tienes **2 copias**. Si vuelve a salir en un sobre, se convertirá en oro.

### No puedo añadir una carta a mi mazo

Comprueba:

- Que tienes al menos una copia.
- Que no has llegado a **2 copias** de esa carta en el mazo.
- Que el mazo no tiene ya **20 cartas**.
- Que estás editando un mazo personalizado, no un predefinido.

### No puedo guardar mi mazo

El mazo debe tener:

- Un **nombre**.
- **Exactamente 20 cartas**.
- Como máximo **2 copias** de cada carta.
- Solo cartas que posees.

El botón **GUARDAR** se desactiva hasta que se cumplen todas las condiciones.

### No puedo editar un mazo predefinido

Los mazos predefinidos son de solo lectura. Pulsa **Duplicar** para crear una copia editable.

### No puedo jugar online

Necesitas un mazo de **20 cartas** con máximo **2 copias** por carta. Si no aparece ningún mazo válido, crea uno nuevo o edita el que tengas y vuelve a guardarlo.

### Me han dado una partida por perdida al salir

Si abandonas una partida online activa, cuenta como **derrota**, salvo en el caso de rival desconectado que agota su turno (el aviso de la partida te indica cuándo puedes salir sin perder). Si estabas esperando en una sala privada, puedes cancelar sin problema.

### He perdido el progreso de una partida contra la IA

Al salir de una partida contra la IA se pierde el progreso de esa partida. No afecta a tu colección, mazos ni monedas ya ganadas.

### No recibo oro después de una partida contra la IA

Puede ser por:

- Has alcanzado el **límite diario de 800 monedas** contra la IA.
- Has abandonado la partida.
- La partida no ha terminado correctamente.

### La IA no está disponible

Para generar mazos con IA o usar el asistente de banners, el servicio local debe estar en marcha. Si no lo está:

- En el generador de mazos puedes usar **Usar generador de respaldo**.
- En el asistente de banners se mostrará un aviso de que no está disponible.
- Puedes pulsar **Preparar IA local** si falta el motor o el modelo. La primera preparación puede descargar más de **1 GB**.

### La IA tarda mucho

La primera ejecución puede tardar más porque debe cargar el modelo. Si el equipo no tiene recursos suficientes, usa el generador de respaldo para los mazos.

### He cambiado el idioma y algunas cartas siguen en español

Las cartas integradas se traducen al idioma elegido. Las cartas creadas por un administrador muestran el texto con el que se guardaron.

### No veo el botón Crear Carta

Es una función exclusiva de administradores. Si no ves el botón, tu cuenta no tiene ese rol.

### He olvidado mi contraseña

La pantalla de acceso no incluye un enlace de recuperación. Contacta con la persona que administra el juego para que restablezca tu cuenta.

### El juego no carga o se queda en “Cargando…”

Comprueba:

- Que la URL es correcta.
- Que tienes conexión.
- Que el proyecto de Supabase está disponible.
- Que no hay un bloqueador impidiendo las peticiones.
- Que el servicio de IA local está en marcha si estás usando funciones de IA.

---

## 11. Glosario

| Término | Significado |
|---|---|
| **Bug** | Enemigo central de cada ronda. Tiene complejidad y puede contraatacar. |
| **Complejidad** | Vida del Bug. Al llegar a 0, ganas la ronda. |
| **Cordura** | Vida de una carta en el tablero. Al llegar a 0, la carta se destruye. |
| **Programador** | Carta que ataca al Bug. |
| **QA** | Carta que ataca cartas rivales y reduce su cordura. |
| **Consumible** | Carta de uso inmediato desde la mano; no ocupa tablero. |
| **Energía** | Recurso para colocar cartas, atacar y usar habilidades. |
| **Ronda** | Enfrentamiento con un Bug. La partida es al mejor de 3. |
| **Mazo activo** | Mazo que se usa al pulsar **JUGAR VS IA**. |
| **Banner** | Colección temporal de cartas para abrir sobres. |
| **Sobre** | Compra que entrega varias cartas de un banner. |
| **Rareza** | Común, Rara, Épica o Legendaria. |
| **Peso de carta** | Valor que determina la rareza de una carta. |
| **Peso de aparición** | Valor que determina la probabilidad de una carta dentro de un banner. |
| **MÁX** | Ya tienes 2 copias de esa carta. |
| **REPETIDA** | Carta que ya tenías al máximo y se convirtió en oro. |
| **PvP** | Partida online contra otro jugador. |
| **Timeout** | Turno agotado por tiempo. |
| **Fallback** | Generador de respaldo que se usa cuando la IA local no está disponible. |

---

## Apéndice A: cartas y habilidades

### Programadores

| Carta | Potencia | Coste | Coste de ataque | Cordura | Habilidad |
|---|---:|---:|---:|---:|---|
| **Junior Dev** 👶 | 1 | 1 | 1 | 2 | — |
| **Mid Dev** 💻 | 2 | 2 | 1 | 3 | — |
| **Senior Dev** 🧠 | 3 | 3 | 1 | 4 | Par Programming (pot. 2, coste 1, 2 turnos) |
| **Fullstack** ⚡ | 2 | 2 | 1 | 3 | Par Programming (pot. 2, coste 1, 1 turno) |
| **DevOps** 🔧 | 1 | 1 | 1 | 2 | Automatización (pot. 3, coste 2) |
| **Intern** 🎒 | 1 | 0 | 1 | 1 | — |
| **Architect** 🏗️ | 2 | 3 | 1 | 5 | Par Programming (pot. 3, coste 1, 1 turno) |

### QA

| Carta | Potencia | Coste | Coste de ataque | Cordura | Habilidad |
|---|---:|---:|---:|---:|---|
| **QA Tester** 🔍 | 1 | 1 | 1 | 2 | QA Testing (coste 2) |
| **QA Lead** 🛡️ | 2 | 2 | 1 | 3 | QA Testing (coste 2) |

### Consumibles

| Carta | Coste | Objetivo | Efecto |
|---|---:|---|---|
| **Café de Máquina** ☕ | 1 | Carta aliada | Restaura 3 de cordura. |
| **PR Aprobado** ✅ | 1 | Carta aliada | +1 potencia durante 1 turno. |
| **Hotfix de Emergencia** 🚑 | 3 | Bug | 2 de daño directo al Bug. |

### Habilidades

| Habilidad | Objetivo | Efecto |
|---|---|---|
| **Par Programming** | Carta aliada | Aumenta la potencia del aliado durante 1 o 2 turnos. |
| **QA Testing** | Carta enemiga | Devuelve una carta enemiga a la mano del rival. Si su mano está llena, se descarta. |
| **Automatización** | Bug | Daño directo al Bug. |
| **Cafeína** | Carta aliada | Restaura cordura a un aliado. |
| **Motivación** | Carta aliada | Aumenta la potencia de un aliado durante 1 turno. |
| **Parche Rápido** | Bug | Daño directo al Bug. |

> Las estadísticas de las cartas integradas son las de la versión actual del proyecto. Las cartas creadas por administradores pueden tener otros valores.

---

## Apéndice B: reglas rápidas

| Regla | Valor |
|---|---:|
| Tamaño del mazo | 20 cartas |
| Copias máximas por carta | 2 |
| Robo inicial | 4 cartas |
| Límite de mano | 6 cartas |
| Espacios de tablero | 4 |
| Energía por turno | 3⚡ |
| Bonus por dañar al Bug | +1⚡ |
| Cap de energía | 10⚡ |
| Rondas | Mejor de 3 |
| Turnos por ronda | 30 (ambos jugadores) |
| Turno online | 90 s |
| Pausa entre rondas online | 10 s |
| Timeouts consecutivos para perder | 3 |
| Monedas iniciales | 300 |
| Coste de sobre por defecto | 100 |
| Cartas por sobre por defecto | 3 |
| Oro por victoria online | 150 |
| Oro por derrota online | 50 |
| Límite diario de oro contra la IA | 800 (UTC) |

---

## Apéndice C: ejecutar el juego en local

Esta sección es para quien quiera ejecutar el proyecto en su equipo. Si solo vas a jugar, puedes saltarla.

### Requisitos

- **Node.js 18 o superior**.
- **npm** (incluido con Node.js) o **Bun**.
- Un proyecto de **Supabase** configurado con el esquema y las funciones del juego.

### Instalación

```bash
npm install
```

Copia `.env.example` a `.env` y rellena, como mínimo:

```env
VITE_SUPABASE_URL=https://tu-proyecto.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=tu-clave-publica-de-supabase
```

Las variables de la IA local son opcionales y tienen valores por defecto.

### Arrancar

```bash
npm run dev
```

El servidor de desarrollo se abre en:

```text
http://localhost:8080
```

`npm run dev` también intenta arrancar el servicio de IA local. Si no quieres que lo haga:

```env
LOCAL_AI_AUTOSTART=false
```

### Preparar la IA local por adelantado

```bash
npm run ai:setup
```

Esto prepara el modelo y, si falta, el runtime. La primera descarga puede ser grande. También puedes preparar la IA desde la propia interfaz, en el diálogo **Generar con IA** o en el asistente de banners.

### Scripts útiles

| Comando | Para qué sirve |
|---|---|
| `npm run dev` | Servidor de desarrollo. |
| `npm run build` | Build de producción. |
| `npm run preview` | Previsualizar el build. |
| `npm run test` | Tests unitarios. |
| `npm run lint` | Linter. |
| `npm run ai` | Solo el servicio de IA local. |
| `npm run ai:setup` | Preparar la IA local. |

### Notas

- La aplicación usa **Supabase** para autenticación, perfiles, colección, mazos y partidas online. Sin un proyecto configurado, el acceso y las funciones online no funcionarán.
- Las partidas online requieren que las funciones y migraciones de Supabase estén desplegadas.
- La IA local no sustituye a un servicio en la nube: se ejecuta en el equipo y puede necesitar varios GB de espacio y RAM.

---

**Fin del manual. ¡Feliz caza de bugs!** 🐛
