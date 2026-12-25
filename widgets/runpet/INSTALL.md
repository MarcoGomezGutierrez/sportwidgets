# Instalar RunPet en tu iPhone

> 📲 **Hay un instalador nuevo y más cómodo** que incluye todos los widgets: [guía de instalación](../../docs/install/es.md). Esta página describe el instalador anterior.

RunPet es una mascota que evoluciona con tus deportes de Garmin. Se instala en **5 minutos**, sin servidor y sin cuenta de desarrollador de Apple.

> Estado: el instalador y el widget se han probado con simuladores y en el ordenador con datos reales. **Falta probarlos en un iPhone real**; si algo falla, abre un issue con el mensaje que veas (sin tu clave).

## Lo que necesitas
1. Un **iPhone** (Scriptable no existe en Android).
2. La app gratuita **[Scriptable](https://apps.apple.com/app/scriptable/id1405459188)**.
3. Tu **clave personal de Garmin** (Personal API Key):
   - Entra en <https://connect.garmin.com/app/settings/personalApiToken> y genera una clave con la caducidad que prefieras.
   - Es solo para tus propios datos. **No la compartas ni la pegues en chats, issues o el código.**

## Paso 1. Instalar el widget (recomendado: con el instalador)
El instalador es un script pequeño que descarga desde este repositorio el widget y el visor del salón de la fama, y los guarda en Scriptable con los nombres `RunPet` y `RunPet Hall of Fame`.

1. En el iPhone abre este enlace en Safari:
   <https://raw.githubusercontent.com/MarcoGomezGutierrez/sportwidgets/main/widgets/runpet/install-runpet.js>
2. Mantén pulsado el texto → **Seleccionar todo** → **Copiar**.
3. Abre **Scriptable** → **+** (arriba a la derecha) → pega el texto → ponle de nombre `Instalar RunPet`.
4. Pulsa **▶**. Verás "Instalado" y un botón **Abrir RunPet ahora**.

Si lo instalaste antes de que existiera el salón de la fama, vuelve a pegar este instalador una vez (el viejo solo instala `RunPet`).

El instalador solo guarda el fichero: no ejecuta lo descargado y no toca tu clave ni tu mascota. Puedes leerlo entero antes de ejecutarlo (son unas 50 líneas).

### Alternativa manual (sin instalador)
- **Desde el iPhone:** abre <https://raw.githubusercontent.com/MarcoGomezGutierrez/sportwidgets/main/widgets/runpet/runpet2.js>, selecciona todo, copia, y pégalo en un script nuevo de Scriptable llamado `RunPet`. Son unos 117 KB: tarda un poco en pegar.
- **Desde el ordenador:** copia `runpet2.js` a la carpeta `Scriptable` de iCloud Drive y renómbralo `RunPet.js`.

## Paso 2. Primera ejecución: la clave y el historial
1. En Scriptable abre `RunPet` y pulsa **▶**.
2. Te pedirá la clave de Garmin: pégala. Se guarda en el **llavero del iPhone** (Keychain), no en ningún fichero.
3. Después te preguntará **una sola vez** si quieres **cargar todo tu historial de Garmin** (recomendado: la mascota empieza donde está tu entrenamiento de verdad y se sincroniza con tus datos) o empezar hoy desde el nivel 1.
4. Ejecutarlo dentro de la app no tiene límite de tiempo, así que es el mejor momento para cargar el historial.

**Deja Scriptable abierto mientras carga.** RunPet pide los datos a Garmin a un ritmo constante y suave (40 peticiones por minuto, nunca de golpe). Un historial de varios años son unas 40 peticiones, es decir, **uno o dos minutos**; la pantalla puede verse vacía hasta que termina. Si sales de la app antes, no pasa nada: el progreso se guarda y continúa donde lo dejó al volver a pulsar **▶**.

Si ves `CARGANDO` (o `LOADING`) en el widget, es que aún falta historial por cargar. No es un error: ejecútalo dentro de Scriptable para terminarlo rápido (el widget solo carga un poco en cada refresco). Si Garmin respondiera "demasiadas peticiones", RunPet se pausa una hora y no reintenta.

## Paso 3. Añadir el widget a la pantalla de inicio
1. Mantén pulsado un hueco de la pantalla de inicio → **+** → **Scriptable**.
2. Elige el tamaño (pequeño, mediano o grande) → **Añadir widget**.
3. Mantenlo pulsado → **Editar widget** y rellena:
   - **Script:** `RunPet`
   - **When Interacting:** `Run Script`
   - **Parameter:** por ejemplo `b,arcade` (ver la tabla)

### Parameter: `diseño,paleta,nacimiento`
| Campo | Valores | Por defecto |
|---|---|---|
| diseño | `a`, `b` o `c`: hay tres diseños para cada tamaño (pequeño, mediano y grande). `b` dibuja las barras de la semana según el **esfuerzo** de cada día (cuenta todos los deportes); `c` es como `b` pero las barras miden los **km** (un día de yoga o gimnasio no tiene barra, solo su icono) | `a` |
| paleta | `arcade`, `paper` (papel), `retro` (Game Boy), `neon` (morado) | `arcade` |
| nacimiento | `AAAA-MM-DD` o `first` | el día que lo instalas |

- Sin `nacimiento`, la mascota **nace el día que la creas** y no mira tu historial antiguo.
- Con una fecha, nace ese día y se carga tu historial desde entonces. Con `first`, nace el día de tu primera actividad de Garmin.
- Sobre cada barra de la semana (mediano `b` y grande) se ven los km del día y el icono del deporte (hasta 3 si hiciste varios).
- Ejemplos: `b,retro` · `a,paper,2026-01-01` · `b,arcade,first`.

El idioma (español o inglés) sale del idioma del iPhone.

## Salón de la fama
Abre la app **Scriptable** y pulsa el script **RunPet Hall of Fame**. Se abre a pantalla completa una página con todas tus criaturas, de la más reciente a la primera: cuándo nacieron y terminaron, nivel, km, días activos, sus estadísticas y si acabaron en **gloria** (nivel 50) o murieron. Arriba está la que vive ahora.

- No usa internet ni tu clave: lee la mascota que guardó `RunPet`. Si lo pulsas antes de ejecutar `RunPet`, te lo dirá.
- Se actualiza cada vez que el widget refresca; para ver el último estado, abre antes `RunPet` o espera al refresco.
- Truco: en Scriptable, mantén pulsado el script → **Añadir a pantalla de inicio** y tendrás un icono que lo abre de un toque.

## Actualizar
Ejecuta otra vez `Instalar RunPet`. Verás "Actualizado". Tu clave y tu mascota se conservan.

## Problemas frecuentes
| Qué ves | Qué pasa | Qué hacer |
|---|---|---|
| `CARGANDO` | El historial se está cargando por tandas | Abre `RunPet` y pulsa ▶ varias veces; o espera, el widget sigue solo |
| `SIN RED` | No hay conexión; se dibuja el último resultado | Se arregla solo al volver la conexión |
| "Garmin rechazo la clave" | La clave es incorrecta o caducó | Se borra sola. Genera otra en Garmin Connect, abre `RunPet` en Scriptable, pulsa ▶ y pega la nueva (el widget solo no puede pedirla) |
| Mensaje de pausa de una hora | Garmin respondió 429 (demasiadas peticiones) | Espera; RunPet no reintenta a propósito |
| El widget sale en blanco | iOS tarda en refrescar los widgets | Espera unos minutos, o ejecuta el script dentro de Scriptable |
| La mascota empezó en el nivel 1 | Elegiste "Empezar hoy" o la creaste antes de que existiera la pregunta | Pon `first` en el Parameter del widget (por ejemplo `b,retro,first`) y ejecuta `RunPet` en Scriptable: se reconstruye con todo tu historial |
| La mascota murió | Pasó demasiado tiempo sin actividad | Es parte del juego: vuelve a entrenar 3 días en una semana y nace un heredero |

## Privacidad
- La clave vive en el llavero del iPhone; el token de 24 h también.
- El progreso de la mascota se guarda en un fichero pequeño (`runpet2-checkpoint.json`) en la carpeta de Scriptable. Para empezar de cero, bórralo desde la app **Archivos**.
- Los datos solo van de tu iPhone a Garmin. No hay ningún servidor intermedio.

## Desinstalar
Borra el script `RunPet` en Scriptable y el fichero `runpet2-checkpoint.json` en Archivos. Para quitar la clave, elimina la app Scriptable o revócala en Garmin Connect.
