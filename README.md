# ascii-flowers

Three flowers that grow and bloom in coloured ASCII on a black background.

Open `index.html` for a gallery of all three, or open a version folder directly. There are no dependencies and no build step. You can also serve the folder with any static server, for example `npx serve`.

| Version | Folder | What happens |
| --- | --- | --- |
| 01 · Lilies | [`lilies/`](lilies/) | The original from [chernobayv/asciiFlowers](https://github.com/chernobayv/asciiFlowers), unchanged. A bunch of lilies with ruscus and baby's breath opens in about 15 seconds. |
| 02 · Sakura | [`sakura/`](sakura/) | A gnarled cherry branch grows across a red evening sun and a distant snow-capped mountain. Buds open in a wave from the trunk to the twig tips. Then the spring wind starts to take the petals, and a haiku types itself out. |
| 03 · Night Bloom | [`night-bloom/`](night-bloom/) | The queen of the night (*Epiphyllum oxypetalum*) opens once, after dark, and closes by dawn. A clock runs from 19:00 to 06:30 over a 40-second loop. Stars and a crescent moon come out, fireflies drift in, and a hawk moth comes to feed. At first light the flowers droop and close. |

## Controls

All versions:

- **Click, Space or `R`**: replay
- **`P`**: switch colours
- `?p=1` picks the starting colours, `?t=8` starts 8 seconds in

Sakura:

- **Move the pointer** fast across the screen to make a gust that shakes petals loose.
- Colours: somei-yoshino (pale pink, red sun) → yae-zakura (deep pink, gold sun) → ume (red plum, cold moon).

Night Bloom:

- **Move the pointer** and the fireflies slowly gather around it.
- Colours: moonlight (the real flower) → bioluminescent (an imagined glowing forest).
- The animation loops: one loop is one night.

## How it works

Each frame draws the scene with ordinary canvas shapes onto a tiny offscreen canvas, one pixel per character cell. Each pixel is then redrawn as a glyph, picked by brightness and coloured with the pixel's colour. A faint blurred copy underneath gives the glow.

Each version uses its own glyph ramp:

- Lilies: ` .:-=+*cxoaX#%&@`
- Sakura: ` .,:;~-=+*%#&@`
- Night Bloom: a longer ramp of 50 characters, for finer shading in the dark

## Credits

The lilies and the ASCII rendering technique are from [chernobayv/asciiFlowers](https://github.com/chernobayv/asciiFlowers). The sakura and night bloom scenes are new and use the same technique.
