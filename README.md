# sportwidgets

Widgets deportivos para iPhone con estilo propio, hechos con [Scriptable](https://apps.apple.com/app/scriptable/id1405459188) y tus datos de Garmin. Sin servidor, sin cuenta de desarrollador de Apple y con tu propia clave.

> Solo iPhone (Scriptable no existe en Android). Probado con Garmin; la Personal API es para uso individual con tus propios datos.

## Widgets

| Widget | Carpeta | Qué hace |
|---|---|---|
| Km semanales | [`widgets/weekly-km`](widgets/weekly-km) | Total de km de la semana, barras de lunes a domingo y un corredor retro. Tamaños pequeño, mediano y grande. |
| RunPet (beta) | [`widgets/runpet`](widgets/runpet) | Una mascota que evoluciona con todos tus deportes y empeora si paras. |

## Instalación

> 🧪 **Beta**: puede tener fallos.

Solo hay que descargar **un archivo** desde el iPhone; el instalador hace el resto.

1. Instala **[Scriptable](https://apps.apple.com/app/scriptable/id1405459188)** (gratis, iOS 17 o posterior).
2. Descarga **[SportWidgets.scriptable](https://github.com/MarcoGomezGutierrez/sportwidgets/releases/latest/download/SportWidgets.scriptable)** y ábrelo con Scriptable.
3. Ejecuta **SportWidgets** y sigue los pasos.

**[Guía paso a paso](docs/install/es.md)** · **[Step by step guide in English](docs/install/en.md)**

¿Estás en el ordenador? Abre la guía en el móvil con este código:

<img src="docs/install/img/qr-guide-es.png" width="180" alt="QR de la guía de instalación">

## Configuración del widget km semanales

Parameter: `estilo,atleta,pose`

| Campo | Valores |
|---|---|
| estilo | `arcade`, `gameboy`, `paper`, `neon` |
| atleta | `m` (hombre), `f` (mujer) |
| pose | `1`, `2`, `3`, `4` |

Ejemplo: `gameboy,f,3`. Sin parámetro se usa `arcade,m,1`. Los textos salen en español o inglés según el idioma del iPhone.

## Clave de Garmin

Cada persona genera su propia clave en Garmin Connect (web → Ajustes → Personal API Key), con la caducidad que elija (30, 90, 180 o 365 días).

- `tools/garmin-token-test.js` comprueba que tu clave funciona, sin mostrarla nunca.
- La clave se guarda en el llavero (Keychain) del iPhone. **Nunca** la pegues en el código, en issues ni en el chat.

## Estructura

```
widgets/     un script por widget
installer/   el instalador que se descarga (se ejecuta en Scriptable)
docs/        guía de instalación y plantilla de las releases
tools/       construcción, tests y utilidades
```

## Publicar una versión

```
node tools/run-tests.js
git tag v0.1.0-beta.1
git push origin v0.1.0-beta.1
```

GitHub Actions pasa los tests, construye los archivos y publica la release con la guía. `node tools/build-release.js` crea lo mismo en `dist/` sin publicar nada.

## Licencia

MIT
