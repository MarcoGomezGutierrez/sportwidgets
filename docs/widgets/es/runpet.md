# RunPet: parámetros

[← Volver a la guía](../../install/es.md#personalizar) · [English](../en/runpet.md)

- **Script:** `RunPet`
- **Formato:** `diseño,colores,nacimiento`
- **Ejemplo:** `b,paper,2026-01-01`

| Posición | Parámetro | Valores | Si lo dejas vacío |
|---|---|---|---|
| 1 | Diseño | `a` (mascota protagonista), `b` (barras de esfuerzo), `c` (barras de km) | `a` |
| 2 | Colores | `arcade`, `paper`, `retro`, `neon` | `arcade` |
| 3 | Nacimiento de la mascota | `first` o una fecha `AAAA-MM-DD` | Se mantiene la mascota que ya tengas; si es nueva, nace hoy |

Escribe los valores en ese orden, separados por comas. Para cambiar solo uno, deja vacíos los anteriores: `,retro` cambia solo los colores.

## Diseño

| Tamaño | `a` | `b` | `c` |
|---|---|---|---|
| Pequeño | <img src="../../install/img/widget-runpet-small.png" width="130"> | <img src="../../install/img/widget-runpet-small-b.png" width="130"> | <img src="../../install/img/widget-runpet-small-c.png" width="130"> |
| Mediano | <img src="../../install/img/widget-runpet-medium-a.png" width="220"> | <img src="../../install/img/widget-runpet-medium-b.png" width="220"> | <img src="../../install/img/widget-runpet-medium-c.png" width="220"> |
| Grande | <img src="../../install/img/widget-runpet-large.png" width="220"> | <img src="../../install/img/widget-runpet-large-b.png" width="220"> | <img src="../../install/img/widget-runpet-large-c.png" width="220"> |

`b` y `c` se parecen: en `b` la altura de las barras es el esfuerzo del día y en `c` son los kilómetros. El tamaño se elige al añadir el widget.

## Colores

| `arcade` | `paper` |
|---|---|
| <img src="../../install/img/widget-runpet-medium-b.png" width="220"> | <img src="../../install/img/widget-runpet-paper.png" width="220"> |

| `retro` | `neon` |
|---|---|
| <img src="../../install/img/widget-runpet-retro.png" width="220"> | <img src="../../install/img/widget-runpet-neon.png" width="220"> |

## Nacimiento

| Valor | Qué hace |
|---|---|
| `first` | Nace el día de tu primera actividad y carga todo tu historial |
| `2026-01-01` | Nace ese día y carga tu historial desde entonces |

- Una fecha no válida o futura se ignora.
- **Cambiar la fecha vuelve a crear la mascota** con tu historial desde el nuevo día. Quitarla no cambia nada.
- Si tienes varios widgets de RunPet, pon el mismo nacimiento en todos: comparten la mascota.

Las imágenes usan datos inventados.
