# Custom `.glb` Character Models

Kalchakra automatically loads rigged `.glb` characters from `public/models/` when
present, and falls back to the built-in procedural rigs otherwise.

## Expected File Paths

Place your exported binary glTF files here:

- `public/models/arjun.glb`
- `public/models/drona.glb`
- `public/models/bheema.glb`

## Export Checklist (Blender / Mixamo)

1. **Format**: `.glb` (binary glTF 2.0), optionally **Draco-compressed** (decoder
   files are already bundled in `public/draco/`). Target **200–450 KB** per model
   for fast mobile loading.
2. **Orientation & Scale**: Y-up, feet resting at `y = 0`, facing `+Z` (standard
   Mixamo/Blender glTF forward; Kalchakra rotates `+Z` to `-Z` down the road).
   Height is auto-normalized to `~2.0` m (`~2.26` m for Bheema).
3. **Animation Clip Names** (case-insensitive substring matching):
   - **Run** (`Run`, `Sprint`, `Jog`, or `Walk`) — looping
   - **Jump** (`Jump` or `Leap`) — plays once & clamps while airborne
   - **Slide** (`Slide`, `Roll`, `Duck`, or `Crouch`) — plays once & clamps
   - **Idle** (`Idle` or `Stand`, optional) — used on the title/menu screen

## Quick Mixamo + Blender Workflow

1. Upload your character mesh (from Blender, Tripo, Meshy, or Ready Player Me)
   to [Mixamo](https://www.mixamo.com/) to auto-rig it.
2. Download **Running**, **Jump**, and **Running Slide** (or **Crouch**) FBX
   clips (`Without Skin` for clips after the first `With Skin` download).
3. Import into Blender, push each action onto the **NLA Editor** named `Run`,
   `Jump`, `Slide` (and optionally `Idle`), strip unused root Z-motion ("In Place"
   in Mixamo), and **Export → glTF 2.0 (`.glb`)** with **Compression (Draco)**
   enabled.
4. Reload the app — each runner swaps in automatically as soon as its `.glb`
   file is in `public/models/`.
