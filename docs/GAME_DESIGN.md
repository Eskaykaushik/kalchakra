# Kalchakra — Game Design

## Logline

A three-lane endless runner down a North Indian village street that keeps
turning through the day. You are the Time Runner; the wheel of time is chasing
you through noon heat, monsoon rain, and dusk.

## The name

**Kalchakra** (canonical *Kalachakra*, "wheel of time") is the game's title and
its central image. The run is a loop: the same street, but every hour repaints
it. Distance is time; the further you go, the faster the wheel spins.

## Design pillars

1. **One-more-run clarity.** Every death should feel like the player's mistake,
   not the game's.
2. **A place, not a lane.** Mud ruts, lime-washed houses, tea stalls, charpoys,
   hand pumps, temple bells in the distance, and a sky that changes with the
   hour.
3. **Readable escalation.** Speed rises, but the first minute is forgiving.
4. **Time as a resource.** Chakras buy a short, dramatic slow-motion escape.

## Core loop

Run → read the next obstacle → jump / slide / switch lane → collect chakras →
trigger Time Slip when the street gets impossible → survive → beat your best.

A run ends on the first collision. There is no health bar; the tension comes
from a single clean line through the street.

## Controls

| Action | Keyboard | Touch |
| --- | --- | --- |
| Switch lane | `A` / `D`, `←` / `→` | swipe left / right |
| Jump | `W`, `↑`, `Space` | swipe up or tap |
| Slide | `S`, `↓` | swipe down |
| Time Slip | `E` | — (future: double-tap) |
| Restart | `R`, `Space`, `Enter` | button |

Lane changes interpolate quickly but collisions resolve against the committed
lane, which intentionally favors the player on late dodges.

## The runners

Three low-poly rigs assembled in code, sharing one movement set:

| Runner | Look | Signature |
| --- | --- | --- |
| **Arjun** | teal tunic, gold headband, feathered quiver, curved bow | athletic archer |
| **Drona** | saffron ascetic robes, jata bun, white beard, brass kamandal | sadhu sage |
| **Bheema** | Hulk-built green muscular frame, gold armlets, purple dhoti | mighty hulk |

All three share:

- A spinning gold chakra emblem and dynamic ground shadow.
- Articulated two-segment arms and legs (knees + elbows), lane-switch banking,
  landing dip, jump tuck, and non-squashing slide pose.
- Airborne `S`/`↓` slams the runner down early — a small skill expression.

The title card lets you pick a runner before the first run; the choice is saved
in `localStorage` under `kalchakra.runner`.

## The village street

Everything is procedural; there are no model or texture assets.

- **Road:** a 10.8-unit mud street with baked tyre ruts, footprints, patches of
  wet mud, gravel, weeds, cracks, and broken concrete edging. The road texture
  scrolls toward the camera; puddles use a reflective PBR material.
- **Street segments:** eight recycled 26 m lots, each batched per material with
  `mergeGeometries`. Houses, shops, trees, gutters, poles, and props therefore
  scroll forever without rebuilding geometry.
- **Houses:** faded lime, ochre, rose, and blue-washed plaster with damp,
  peeling patches, exposed brick, concrete lintels, wooden doors, barred
  windows, tin roofs, roof tanks, laundry, and courtyard gates.
- **Shops:** Devanagari signboards (चाय, समोसा, किराना, सब्ज़ी, पान, मिठाई),
  tin awnings, counters, produce, plastic chairs, old refrigerators, hanging
  bulbs, and film posters.
- **Everyday props:** charpoys, bicycles, parked motorcycles, hand pumps,
  terracotta pots, sacks, straw, iron gates, and unfinished structures with
  rebar.
- **Trees and animals:** neem/peepal/banyan trees with buttress roots, plus
  cows, buffaloes, goats, and dogs.
- **Overhead:** concrete poles and sagging, tangled wires cross the street.
- **Edge dressing:** gutters, drain slabs, fallen leaves, gravel, mud patches,
  and contact-shadow decals under props.
- **Sky and light:** a gradient sky shader, drifting cloud sprites, a sun glow,
  hemisphere + ambient + a shadow-casting directional sun, fog, and an
  environment map generated with `PMREMGenerator`.
- **Weather:** dust motes in the afternoon and wind-driven rain lines during the
  monsoon.

## The sideline crowd

Nine looping bystanders stand just off the road at x = ±5.05, between the
gutter and the shopfronts. They scroll with the world and gently bob and wave:

- **Chaiwala** in an orange kurta and white Gandhi cap, holding a tray, kettle,
  and two cups.
- **Sadhu** with a saffron dhoti, white beard, rudraksha beads, and a trishul.
- **Sari woman** in a magenta sari with a gold border, bindi, earrings, and braid.
- **Dhol player** with a drum strapped across the front and two sticks.
- **Gully cricket kid**, smaller than the rest, carrying a bat.

They are deliberate set dressing: no collision, no gameplay effect, but they give
the street a sense of a living village rather than an empty track.

## Eras

| # | Era | Starts at | Palette | Light and weather |
| --- | --- | --- | --- | --- |
| 1 | Village Noon | 0 m | blue sky, warm dust, ochre mud, lime walls | high warm sun, light haze, dry road |
| 2 | Monsoon Street | 400 m | grey-green sky, wet mud, dark gutters | overcast fill, rain, strong puddle reflections |
| 3 | Dusk Bazaar | 800 m | violet sky, orange horizon, golden facades | low amber sun, long shadows, warm dust |

The cycle repeats every 1,200 m. Fog, sky, sun, hemisphere, ambient light,
exposure, clouds, dust, rain, puddle opacity, and ground wetness all cross-fade
rather than cut; the era label flashes when a new hour begins.

## Obstacles

Every obstacle belongs to one of three collision classes, but the actual prop is
themed. The collision class is chosen first, then a visual variant is picked
uniformly from its pool.

| Collision | Props | Counter | Notes |
| --- | --- | --- | --- |
| Jump | sleeping cow, haystack, handcart | Jump | safe above y = 0.9 |
| Slide | laundry line, festival bunting | Slide | safe while sliding |
| Dodge | buffalo, tractor, street vendor, parked motorcycle | Change lane | always lethal |

The sleeping cow lies across the lane with marigolds around its neck; the
haystack is a straw mound bristling with loose stalks; the handcart is a wooden
thela stacked with pots and sacks. Laundry lines flap with a sari, a saffron
dupatta, and a teal cloth; bunting carries marigold garlands, mango leaves, and
little flags. Buffaloes lower wide horns at the runner, tractors arrive with big
rear tyres and a smoke stack, vendors push fruit carts under an umbrella, and
parked motorcycles block the lane at an angle.

Spawn logic:

- A row blocks one lane 62% of the time, two lanes otherwise.
- Collision classes roll 45% jump, 27% slide, 28% dodge.
- A free lane almost always gets a five-chakra line.
- Rows appear every 24–36 m of distance; the first row appears after 10 m but
  takes several seconds to arrive because it spawns 75 m ahead.
- Early rows are sparse; density is distance-driven rather than time-driven.

## Chakras and Time Slip

- Golden torus rings with an additive halo, floating at chest height.
- Collect eight to fill the Time Slip meter.
- Press `E` while running to slow the world to **0.45× for 2.8 s**.
- Meter empties on use; chakras collected during the slip still count.
- Visual feedback: body class adds a cool vignette and glow; HUD counts down.
- Design intent: a panic button that also rewards route planning, since a line
  of chakras usually sits in the safe lane.

## Difficulty

```text
speed = min(30, 13 + distance × 0.012)
```

- 13 u/s at the start, 30 u/s at ~1,417 m.
- Jump height ≈ 1.54 units; total airtime ≈ 0.72 s.
- Slide lasts 0.72 s.
- The first obstacle row resolves around 85 m / ~6 s, giving new players time
  to read the HUD and controls.
- Collision window is 2.2 m deep, wider than one frame of movement at max speed,
  so hits cannot tunnel through at normal frame rates.

## Scoring and failure

- Score = metres travelled, floored.
- Chakras collected are shown on the game-over card.
- Best distance persists in `localStorage` under `kalchakra.best`.
- Selected runner persists in `localStorage` under `kalchakra.runner`.
- Death triggers a short camera shake and the game-over overlay; `R`, `Space`,
  `Enter`, or the button starts a fresh run.

## HUD and feel

- Top left: distance and chakra count.
- Top centre: current era, with a flash on transition.
- Top right: best distance.
- Bottom left: Time Slip meter and contextual hint (`8 chakras to charge`,
  `READY — PRESS E`, or a live countdown).
- A fixed vignette darkens the edges; Time Slip swaps it for a blue inset glow.
- The camera tracks 32% of the player's lane offset and 12% of jump height, so
  motion reads without disorienting.

## Technical notes

- **Stack:** Three.js 0.187, TypeScript, Vite 8.
- **Single scene, no assets:** geometry, textures (canvas), and materials are
  generated at startup.
- **Textures:** procedural canvases for mud, dirt, four plaster palettes,
  brick, concrete, wood, tin, straw, Hindi signs, contact shadows, clouds, and
  glow sprites. Puddles and wet ground use PBR roughness/metalness churn.
- **Animation:** one `requestAnimationFrame` loop; `dt` capped at 50 ms.
- **Shadows:** PCF shadows from one directional light; the runner, obstacles,
  bystanders, and village props cast, with contact-shadow decals providing
  cheap ambient occlusion under trees, carts, and animals.
- **Geometry reuse:** village lots are merged per material per segment; rigid
  props and obstacles are merged per material at spawn, while animated arm
  pivots stay separate. All props share unit primitives and a small material
  set.
- **Performance:** the village menu scene measures roughly ~430 draw calls and
  ~160k triangles at 1440×900 under SwiftShader. Live obstacle rows add a
  modest number of draws per prop.
- **Collision model:** collision class (`jump`/`slide`/`dodge`) is stored
  separately from the visual variant, so props can be re-themed without touching
  the death logic. A jump clears a `jump` prop above y = 0.9; a slide is safe
  while `sliding > 0`; `dodge` props are always lethal.
- **Runner swapping:** the rig is rebuilt from a `RunnerStyle` record and swapped
  in/out of the scene on selection; `localStorage` restores the last pick.
- **Dev shortcut:** `?era=2` or `?era=3` starts at that era (distance offset
  included) for palette review.
- **Debug handle:** in dev only, `window.__kal` exposes state, player, runner,
  obstacles, chakras, spectators, scene/camera/renderer, and test helpers
  (`selectRunner`, `spawnVariant`, `clearObstacles`). It is stripped from
  production builds.

## Art direction

- Palette: warm ochre mud, lime white, brick red, faded teal, marigold, and
  monsoon grey-green, with a violet-and-orange dusk.
- Characters: each runner and bystander has a distinct silhouette — turban, cap,
  braid, dhoti, sari drape, trishul, dhol, or bat — so they read instantly even
  as simple primitives.
- Environment: lived-in rather than picturesque — peeling plaster, exposed
  brick, unfinished concrete, tin awnings, tangled wires, plastic chairs, old
  fridges, hand pumps, charpoys, and laundry.
- Props: everyday village life turned into obstacles — cows, haystacks,
  handcarts, laundry, bunting, buffaloes, tractors, vendors, and motorcycles —
  with marigolds, brass bells, and painted metal tying them to the street.
- Shapes: chunky forms and readable silhouettes; readability at speed beats
  microscopic detail, while PBR textures and contact shadows carry the realism.
- Motion: clouds drift, dust floats, rain streaks, puddles reflect, chakras spin,
  the road scrolls under the runner, the scarf trails the run cycle, and
  bystanders bob and wave as they pass.

## Audio direction (not implemented)

- Tanpura drone bed that shifts root note per era.
- Tabla/percussion layer that adds intensity with speed.
- Muted stone thud on landing, cloth whoosh on slide, metallic chime on chakra.
- Time Slip: low-pass the world, reverse a cymbal, add a slow heartbeat.

## Roadmap

1. **Audio pass** — drone, percussion, pickup and death stingers.
2. **Touch Time Slip** — double-tap, plus a visible mobile button.
3. **More obstacle grammar** — moving handcarts, swinging shop signs, crumbling
   drain slabs, buffalo-cart blockers, and combined jump-then-slide sequences.
4. **Deeper runner identity** — small stat or ability differences between Arjun,
   Drona, and Bheema, and more unlockable local characters.
5. **Power-ups** — shield, magnet, double chakras, short burst.
6. **Meta progression** — unlockable runners, village skins, chakra logbook.
7. **Environment storytelling** — busier bazaars, festival processions,
   monkeys on the rooftops, and era-specific street activity.
8. **Performance and accessibility** — quality presets, reduced shake, colour-
   blind-safe obstacle accents.

## Prototype scope

This is a playable vertical slice: one procedural village street, three eras,
three selectable runners, nine themed obstacle variants across three collision
classes, a looping sideline crowd, and one power-up (Time Slip). It builds,
typechecks, and runs locally.
