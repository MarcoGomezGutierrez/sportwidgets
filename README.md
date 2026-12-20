# sportwidgets

Widgets deportivos para iPhone con estilo propio, hechos con [Scriptable](https://apps.apple.com/app/scriptable/id1405459188) y tus datos de Garmin. Sin servidor, sin cuenta de desarrollador de Apple y con tu propia clave.

> Solo iPhone (Scriptable no existe en Android). Probado con Garmin; la Personal API es para uso individual con tus propios datos.

## Widgets

| Widget | Carpeta | Qué hace |
|---|---|---|
| Km semanales | [`widgets/weekly-km`](widgets/weekly-km) | Total de km de la semana, barras de lunes a domingo y un corredor retro. Tamaños pequeño, mediano y grande. |

## Instalación (resumen)

1. Instala **Scriptable** desde la App Store.
2. Crea un script nuevo y pega el contenido de `widgets/weekly-km/weekly-km.js`.
3. Pulsa ▶ y, la primera vez, pega tu clave de Garmin cuando la pida (se guarda en el llavero del iPhone).
4. En la pantalla de inicio: mantén pulsado → **+** → **Scriptable** → elige tamaño → **Editar widget** → Script y Parameter.

**Mascota RunPet:** guía completa en [`widgets/runpet/INSTALL.md`](widgets/runpet/INSTALL.md) (instalador de un paso para Scriptable).

## Configuración del widget km semanales

Parameter: `estilo,atleta,pose`

| Campo | Valores |
|---|---|
| estilo | `arcade`, `gameboy`, `papel` |
| atleta | `m` (hombre), `f` (mujer) |
| pose | `1`, `2`, `3`, `4` |

Ejemplo: `gameboy,f,3`. Sin parámetro se usa `arcade,m,1`.

## Clave de Garmin

Cada persona genera su propia clave en Garmin Connect (web → Ajustes → Personal API Key), con la caducidad que elija (30, 90, 180 o 365 días).

- `tools/garmin-token-test.js` comprueba que tu clave funciona, sin mostrarla nunca.
- La clave se guarda en el llavero (Keychain) del iPhone. **Nunca** la pegues en el código, en issues ni en el chat.

## Estructura

```
widgets/   un script por widget
tools/     utilidades (prueba de la clave)
```

## Licencia

MIT
