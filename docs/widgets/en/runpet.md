# RunPet: parameters

[← Back to the guide](../../install/en.md#customize) · [Español](../es/runpet.md)

- **Script:** `RunPet`
- **Format:** `layout,colors,birth`
- **Example:** `b,paper,2026-01-01`

| Position | Parameter | Values | If left empty |
|---|---|---|---|
| 1 | Layout | `a` (big pet), `b` (effort bars), `c` (km bars) | `a` |
| 2 | Colors | `arcade`, `paper`, `retro`, `neon` | `arcade` |
| 3 | Birth of the pet | `first` or a date `YYYY-MM-DD` | The pet you already have is kept; a new one is born today |

Write the values in that order, separated by commas. To change only one, leave the previous ones empty: `,retro` changes only the colors.

## Layout

| Size | `a` | `b` | `c` |
|---|---|---|---|
| Small | <img src="../../install/img/widget-runpet-small-en.png" width="130"> | <img src="../../install/img/widget-runpet-small-b-en.png" width="130"> | <img src="../../install/img/widget-runpet-small-c-en.png" width="130"> |
| Medium | <img src="../../install/img/widget-runpet-medium-a-en.png" width="220"> | <img src="../../install/img/widget-runpet-medium-b-en.png" width="220"> | <img src="../../install/img/widget-runpet-medium-c-en.png" width="220"> |
| Large | <img src="../../install/img/widget-runpet-large-en.png" width="220"> | <img src="../../install/img/widget-runpet-large-b-en.png" width="220"> | <img src="../../install/img/widget-runpet-large-c-en.png" width="220"> |

`b` and `c` look alike: in `b` the height of the bars is the effort of the day, in `c` it is the km. You choose the size when you add the widget.

## Colors

| `arcade` | `paper` |
|---|---|
| <img src="../../install/img/widget-runpet-medium-b-en.png" width="220"> | <img src="../../install/img/widget-runpet-paper-en.png" width="220"> |

| `retro` | `neon` |
|---|---|
| <img src="../../install/img/widget-runpet-retro-en.png" width="220"> | <img src="../../install/img/widget-runpet-neon-en.png" width="220"> |

## Birth

| Value | What it does |
|---|---|
| `first` | Born on the day of your first activity; loads your whole history |
| `2026-01-01` | Born that day; loads your history since then |

- An invalid or future date is ignored.
- **Changing the date creates the pet again** with your history since the new day. Removing it changes nothing.
- If you have several RunPet widgets, use the same birth in all of them: they share the pet.

The pictures use made-up data.
