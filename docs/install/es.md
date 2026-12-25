# Instalar SportWidgets en tu iPhone

[English](en.md) · [Última versión](https://github.com/MarcoGomezGutierrez/sportwidgets/releases/latest)

> 🧪 **Beta**: puede tener fallos.

<img src="img/widget-weekly-km-medium.png" width="300"> <img src="img/widget-runpet-medium-b.png" width="300">

**Necesitas:**
- Un iPhone con **iOS 17 o posterior**
- Una cuenta de **Garmin Connect** con tus actividades
- La app gratuita **Scriptable**

No hace falta ordenador, ni pagar nada, ni saber programar.

## 1. Instala Scriptable

Descárgala de la App Store: **[Scriptable](https://apps.apple.com/app/scriptable/id1405459188)**. Ábrela una vez y ciérrala.

<img src="img/01-app-store.png" width="220">

## 2. Descarga SportWidgets

Desde el iPhone, en **Safari**, pulsa este enlace y acepta la descarga:

### 📲 [Descargar SportWidgets.scriptable](https://github.com/MarcoGomezGutierrez/sportwidgets/releases/latest/download/SportWidgets.scriptable)

Es **el único archivo que tienes que descargar**, sea cual sea el widget que quieras.

<img src="img/04-download.png" width="220">

## 3. Ábrelo con Scriptable

1. Abre la app **Archivos** > **Descargas** y pulsa `SportWidgets.scriptable`.
2. Si no se abre solo, mantenlo pulsado > **Compartir** > **Scriptable**.
3. Confirma para añadirlo.

<img src="img/05-open-with.png" width="220"> <img src="img/06-import.png" width="220">

¿No funciona? Usa el [método alternativo](#método-alternativo).

## 4. Instala los widgets

En Scriptable, pulsa **SportWidgets**. Se abre el instalador: pulsa **Instalar**.

<img src="img/07-install.png" width="220">

## 5. Conecta tus datos de Garmin

El instalador te pide tu **clave personal**. Es gratuita y cada persona usa la suya.

1. Pulsa **Crear mi clave**. Se abre [esta página de Garmin Connect](https://connect.garmin.com/app/settings/personalApiToken): inicia sesión.
2. Pulsa **Create Key** (crear clave) y acepta las condiciones.
3. Elige la caducidad: 30, 90 o 180 días, o un año. Cuando caduque tendrás que crear otra.
4. **Copia la clave**: Garmin solo la muestra una vez. Si la pierdes, bórrala y crea otra.
5. Cierra la página, pega la clave en el instalador y pulsa **Guardar**.

<img src="img/02-garmin-key-page.png" width="220"> <img src="img/03-garmin-key-options.png" width="220"> <img src="img/08-key.png" width="220">

> 🔒 **La clave es como una contraseña.** No la compartas ni la publiques en capturas o issues. Se guarda en el llavero de tu iPhone y solo se envía a Garmin.

## 6. Pon el widget en la pantalla de inicio

1. Mantén pulsado un hueco de la pantalla de inicio.
2. Pulsa **Editar** > **Añadir widget** y busca **Scriptable**.
3. Elige el tamaño y pulsa **Añadir widget**.
4. Mantén pulsado el widget nuevo > **Editar widget**.
5. En **Script**, elige `Weekly Km` o `RunPet`.

<img src="img/09-add-widget.png" width="220"> <img src="img/10-edit-widget.png" width="220"> <img src="img/11-home.png" width="220">

¡Listo! iOS decide cuándo se actualiza, normalmente cada 15-30 minutos.

## Personalizar

Abre **SportWidgets** > **Personalizar un widget**, elige las opciones y se copiará un texto. Pégalo en **Editar widget** > **Parameter**.

| Widget | Formato | Ejemplo |
|---|---|---|
| Km semanales | `estilo,atleta,pose` | `gameboy,f,3` |
| RunPet | `diseño,colores,nacimiento` | `b,paper,2026-01-01` |

En RunPet, el diseño es `a` (mascota protagonista), `b` (barras de esfuerzo) o `c` (barras de km), y los colores `arcade`, `paper` o `retro`.

La primera vez que abras **RunPet** dentro de Scriptable te preguntará si quieres cargar todo tu historial. Tarda uno o dos minutos: deja la app abierta. Si ves **CARGANDO** en el widget, aún falta historial por leer.

## Salón de la fama

En Scriptable, pulsa **RunPet Hall of Fame** para ver todas tus mascotas, sus niveles y cómo acabaron. Necesita que hayas abierto RunPet antes.

## ¿Usabas «Instalar RunPet»?

Este instalador lo sustituye. Instálalo siguiendo los pasos: actualiza tus scripts `RunPet` y `RunPet Hall of Fame` y conserva tu clave, tu mascota y los widgets que ya tenías puestos. Después puedes borrar el script `Instalar RunPet`.

## Actualizar

Abre **SportWidgets** > **Instalar o actualizar**. Se conservan tu clave y tu mascota.

## Problemas frecuentes

| Qué ves | Qué hacer |
|---|---|
| «SIN DATOS», «No Garmin key» o un error 401 | SportWidgets > **Clave de Garmin** > **Probar la clave**. Si ha caducado, crea otra y cámbiala |
| «HTTP 429» o «Paused until...» | Garmin ha pedido una pausa. Espera al menos una hora, sin insistir |
| «CARGANDO» en RunPet | Está leyendo tu historial. Espera, o abre el script en Scriptable para avanzar más rápido |
| El widget pone «Este es el instalador» | En **Editar widget** > **Script**, elige `RunPet` o `Weekly Km` |
| El widget no cambia | iOS controla la actualización. Ejecuta el script en Scriptable para comprobar que funciona |

¿Sigue fallando? [Abre un issue](https://github.com/MarcoGomezGutierrez/sportwidgets/issues) con una captura del error, **sin tu clave**.

## Método alternativo

Si el archivo no se abre con Scriptable:

1. Copia este texto:

```js
const url = "https://github.com/MarcoGomezGutierrez/sportwidgets/releases/latest/download/SportWidgets.js";
const req = new Request(url), data = await req.load();
if (req.response.statusCode !== 200) throw new Error("HTTP " + req.response.statusCode);
const self = module.filename;
let fm = FileManager.local();
try { if (FileManager.iCloud().isFileStoredIniCloud(self)) fm = FileManager.iCloud(); } catch (e) {}
fm.write(self.slice(0, self.lastIndexOf("/")) + "/SportWidgets.js", data);
const a = new Alert(); a.title = "OK"; a.message = "SportWidgets"; await a.present();
```

2. En Scriptable, pulsa **+**, pega el texto y pulsa ▶.
3. Vuelve a la lista: aparecerá **SportWidgets**. Sigue en el [paso 4](#4-instala-los-widgets). El script que has pegado ya se puede borrar.

## Desinstalar

1. SportWidgets > **Clave de Garmin** > **Borrar la clave de este iPhone**.
2. Quita los widgets de la pantalla de inicio y borra en Scriptable los scripts `SportWidgets`, `RunPet`, `RunPet Hall of Fame` y `Weekly Km`.
3. Borra la clave también en [Garmin Connect](https://connect.garmin.com/app/settings/personalApiToken) para anularla.

---
Proyecto independiente, no afiliado a Garmin ni a Scriptable. Para uso personal con tus propios datos.
