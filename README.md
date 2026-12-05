# Kalchakra

**The Wheel of Time** — a three-lane endless runner through a North Indian
village street.

You are the Time Runner. The afternoon turns around you as you sprint down a
procedural mud road — past lime-washed houses, tea stalls, charpoys, hand pumps,
and a sleeping cow that refuses to move. Collect chakras, charge the Time Slip,
and see how far the wheel carries you before it stops.

Built with **Three.js + TypeScript**, rendered in real 3D with a chase camera.

## Screenshots

| Menu | Village Noon |
| --- | --- |
| ![Title card](docs/screenshots/menu.png) | ![Village noon run](docs/screenshots/noon.png) |
| **Monsoon Street** | **Dusk Bazaar** |
| ![Monsoon street](docs/screenshots/monsoon.png) | ![Dusk bazaar](docs/screenshots/dusk.png) |
| **Obstacle readability** | **Mobile layout (390×844)** |
| ![Obstacles in three lanes](docs/screenshots/obstacles.png) | ![Mobile menu](docs/screenshots/mobile-menu.png) |

## Play

```bash
npm install
npm run dev
```

Then open the local URL Vite prints (5174 on this machine). Pick Arjun, Drona,
or Bheema on the title card before you begin.

Production build:

```bash
npm run build
npm run preview
```

## Controls

| Action | Keyboard | Touch |
| --- | --- | --- |
| Switch lane | `A` / `D` or `←` / `→` | swipe left / right |
| Jump | `W`, `↑`, or `Space` | swipe up / tap |
| Slide | `S` or `↓` | swipe down |
| Time Slip | `E` (needs 8 chakras) | tap Time Slip button / meter |
| Restart | `R` / `Space` | tap button |

## What's in it

- **Three selectable runners.** Arjun the athletic archer (bow, nocked arrow,
  and feathered quiver), Drona the sadhu sage (jata topknot, flowing white beard,
  rudraksha mala, and brass kamandal), and Bheema the mighty Hulk-built warrior
  (broad muscular frame, gold armlets, and purple warrior dhoti). Your pick is
  saved locally.
- **A living village street.** Mud road with tyre ruts, footprints, puddles,
  gravel and monsoon mud; lime-washed and exposed-brick houses, shops with Hindi
  signboards, courtyards, hand pumps, charpoys, bicycles, parked motorcycles,
  tangled wires, neem/peepal/banyan trees, laundry, and street animals.
- **Three lanes, real 3D.** Chase camera, recycled 26 m street segments, merged
  PBR geometry, contact shadows, and procedural canvas textures.
- **Funny Indian obstacles.** Jump sleeping cows, haystacks, and handcarts;
  slide under flapping laundry lines and festival bunting; dodge buffaloes,
  tractors, street vendors, and parked motorcycles.
- **A sideline crowd.** Chaiwalas, a sadhu, a sari-clad auntie, a dhol player,
  and a gully cricket kid cheer you on from the edge of the street.
- **Chakras.** Golden rings that charge the Time Slip meter.
- **Time Slip.** At 8 chakras, press `E` to slow the world to 0.45× for 2.8 s
  and thread impossible gaps.
- **Turning eras.** The light, sky, rain, puddles, and dust shift every 400 m:
  Village Noon → Monsoon Street → Dusk Bazaar, then around again.
- **Distance + best.** Best distance is saved locally.

## Project layout

```
kalchakra/
  index.html              HUD, overlays, styling
  src/main.ts             gameplay, runners, obstacles, spawner, collisions, loop
  src/village.ts          procedural street, buildings, props, weather, eras
  public/models/          optional rigged .glb runners (arjun, drona, bheema)
  public/draco/           bundled Draco decoder for compressed .glb models
  docs/CHARACTER_MODELS.md
  docs/GAME_DESIGN.md
  docs/screenshots/       captured menu, era, obstacle, and mobile views
```

## Custom `.glb` Runners

To use rigged 3D character models instead of the procedural fallback rigs, drop
`arjun.glb`, `drona.glb`, and `bheema.glb` into `public/models/`. See
`docs/CHARACTER_MODELS.md` for orientation and animation clip names (`Run`,
`Jump`, `Slide`, `Idle`).

## Dev shortcut

Append `?era=2` to start on Monsoon Street (or `?era=3` for Dusk Bazaar) when
you want to inspect a palette without running 400 m first.

## Known prototype scope

This is a playable vertical slice, not a shipped game. No audio yet, no
power-ups beyond Time Slip, and no shop/meta progression. The three runners are
visual variants of the same move set. See `docs/GAME_DESIGN.md` for the
roadmap.
