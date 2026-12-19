# Parametric Build-Plate Filament Swatch Card (Original Design)

---

## A) Overview & MakerWorld Listing

### Suggested Title
**Parametric Build-Plate Filament Swatch Card (40×45.6 mm, 4-Step Transparency, Custom Logo & 3-Line Text)**

### Tagline
A crisp, clean-room parametric filament swatch shaped like a miniature 3D-printer build plate — featuring a strictly centered hanger tab, a **4-step transparency strip (`1.0 / 0.8 / 0.6 / 0.4 mm`)**, MIT-safe parametric icons (or your own local SVG), and **3 auto-fitting embossed text lines** printed flat with zero supports and only two multi-color top layers.

### Highlights
- **Exact miniature build-plate silhouette:** `40.0 × 40.0 mm` rounded body (`r = 2.5 mm`) with a strictly centered `+2.8 mm` top hanger tab (pill slot) and a right-aligned ~62% `+2.8 mm` bottom handle tab (two horizontal slots split by an angled strut) — **`40.0 × 45.6 × 2.0 mm` total**.
- **Exact `0.20 mm` layer-multiple Z-stackup:** Flat print bed at `Z = 0.0`, recessed floor at `1.6 mm` (`8` layers), outer frame/divider/tabs and embossed logo/text `+0.4 mm` flush at `2.0 mm` (`10` layers).
- **4-step transparency window:** Single-polygon cutaway step gauge running flush to the top, bottom, and right rims (`24.2 × 11.4 mm`, `4 × 6.05 mm/step` with logo; `36.0 × 11.4 mm`, `4 × 9.0 mm/step` when `logo = "none"`) in exact solid thicknesses **`[1.0, 0.8, 0.6, 0.4] mm`** (`5 / 4 / 3 / 2` layers @ `0.20 mm`), reversible (`thick → thin` or `thin → thick`).
- **Clean-room built-in icons + custom SVG option:** Choose `"spool"`, `"nozzle"`, `"cube"`, or `"none"`, or pass your own local SVG via `custom_logo_svg` without needing trademarked assets in the file.
- **Smart 3-line Barlow typography:** Bundled **Barlow Semi Condensed SemiBold** tuned for a `0.4 mm` nozzle, full UTF-8 / German umlaut (`ä ö ü ß`) support, manual `|` line breaks, automatic vertical re-centering when lines are left empty, and `textmetrics()` auto-fit with a safe `undef` fallback.
- **Minimal AMS filament waste:** Layers `0–7` print base filament only; only the top `2` layers (`8–9`) switch to the accent filament.

---

## B) Exports & Included Preview Assets (`swatch/exports/`)

> **Note:** Pre-built `.3mf` binaries are intentionally excluded from this template repository so GitHub's *"Use this template"* feature never leaves broken Git LFS pointers. Generate them locally with (substitute `node` if using Node.js `>= 18`):
> ```bash
> # Raw watertight multi-color .3mf via OpenSCAD only (default preset)
> bun shared/scripts/build-3mf.mjs swatch/build.json
>
> # Sliced 2-color .3mf via Bambu Studio CLI
> bun shared/scripts/build-3mf.mjs swatch/build.json --preset pla-basic-black
> ```

| File | Qty to Print | Size (W × H × T) | Notes |
| --- | --- | --- | --- |
| `swatch-pla-basic-black-raw.3mf` *(generated locally)* | 1 | `40.0 × 45.6 × 2.0 mm` | OpenSCAD Manifold watertight `.3mf` (`part_to_export: "all"`) for any slicer |
| `swatch-pla-basic-black.3mf` *(generated locally)* | 1 | `40.0 × 45.6 × 2.0 mm` | Sliced 2-color plate (Black `#000000` + White `#FFFFFF`); layers `0–7` base only, layers `8–9` two-color |
| `cover-filament-swatch.png` | — | — | Isometric hero render (embedded in sliced `.3mf`) |
| `front-filament-swatch.png` | — | — | Top-down orthographic silhouette & typography render (embedded in sliced `.3mf`) |
| `section-filament-swatch.png` | — | — | X cross-section showing outer rim, spool logo `+0.4 mm`, and descending `1.0 / 0.8 / 0.6 / 0.4 mm` steps (embedded in sliced `.3mf`) |
| `section-y-filament-swatch.png` | — | — | Y centerline cross-section through top hanger tab, pill slot, transparency step, divider bar, text floor, and bottom handle shoulder |

---

## C) Recommended Print Settings (`0.4 mm` Nozzle / AMS)

Presets extend [`shared/profiles/fine-text.json`](../../shared/profiles/fine-text.json) and include these verified settings:

- **Nozzle / Orientation:** `0.4 mm` nozzle, flat `Z = 0` orientation (configure your exact printer via the `workspace-setup` skill)
- **Layer height / initial layer:** `0.20 mm` (`10` layers total)
- **Wall generator:** `arachne` (`min_bead_width: 75%`, `outer_wall_line_width: 0.38 mm`, `top_surface_line_width: 0.36 mm`)
- **Shells:** `5` top / `5` bottom shell layers (keeps every `0.4–1.0 mm` transparency step 100% solid)
- **Speeds & surface:** `outer_wall_speed: 30 mm/s`, `top_surface_speed: 65 mm/s`, `monotonicline` top / `monotonic` bottom, `precise_outer_wall: 1`, `elefant_foot_compensation: 0.15 mm`
- **Default Colors:**
  - Slot 1 (Base): Black (`#000000`), flow ratio `0.98`
  - Slot 2 (Accent): White (`#FFFFFF`), flow ratio `0.93` (reduces stroke puffing on small letters/icons)
- **AMS flush & prime:** Asymmetric flush matrix (`Black → White: 600 mm³`, `White → Black: 200 mm³`), `25 mm` prime tower
- **Single-extruder alternative:** Load `swatch-pla-basic-black-raw.3mf` and insert a manual filament swap pause at `Z = 1.60 mm` (start of Layer 9).
- **Supports:** **None** (`enable_support: 0`)

---

## D) Parameter Reference (`filament-swatch.scad`)

| Group | Parameter | Default | Options / Notes |
| --- | --- | --- | --- |
| Label Text | `line_1` | `"PLA Basic"` | Material + type (`\|` for manual line breaks) |
| Label Text | `line_2` | `"Black"` | Color name (leave empty to omit & re-center) |
| Label Text | `line_3` | `"#000000"` | Hex code or extra note (leave empty to omit & re-center) |
| Typography | `text_font` | `"Barlow Semi Condensed:style=SemiBold"` | 4 bundled Barlow Condensed / Semi Condensed styles |
| Typography | `text_align` | `"left"` | `"left"` (aligned with logo) or `"center"` |
| Typography | `line1_size` / `line2_size` / `line3_size` | `5.0` / `4.6` / `4.2` | Target size in `mm` (auto-shrinks to fit window) |
| Logo & Transparency | `logo` | `"spool"` | `"spool"`, `"nozzle"`, `"cube"`, or `"none"` (expands strip full width) |
| Logo & Transparency | `custom_logo_svg` | `""` | Optional local SVG path (overrides built-in icon when `logo != "none"`) |
| Logo & Transparency | `custom_logo_scale` | `1.0` | `[0.05:0.05:5.0]` scale factor for custom SVG |
| Logo & Transparency | `transparency_steps` | `[1.0, 0.8, 0.6, 0.4]` | Step thicknesses in `mm` (`0.20 mm` multiples) |
| Logo & Transparency | `reverse_transparency` | `false` | `true` reverses strip order (`thin → thick`) |
| Card Dimensions | `card_w` / `card_h` | `40.0` / `40.0` | `[36.0:1.0:60.0]` main body (tabs add `+5.6 mm` total height) |
| Card Dimensions | `corner_r` | `2.5` | `[1.0:0.5:5.0]` main body outer corner radius |
| Card Dimensions | `card_t` / `floor_t` | `2.0` / `1.6` | Total thickness & recessed floor height (`mm`) |
| Card Dimensions | `rim_w` / `divider_h` | `2.0` / `1.6` | Outer rim width & window divider bar height (`mm`) |
| Preview & Export | `part_to_export` | `"all"` | `"all"`, `"base"`, `"accent"`, `"merged"`, `"section_x"`, `"section_y"` |
| Preview & Export | `base_color` / `accent_color` | `"#424852"` / `"#F5F5F5"` | Preview colors (overridden to `#000000`/`#FFFFFF` in `build.json`) |

> **MakerWorld PMM Note:** When uploading `filament-swatch.scad` to MakerWorld's Parametric Model Maker, either bundle the referenced `Barlow*.ttf` files alongside the `.scad` (and flatten the `use <...>` paths) or remove the relative `use <...>` lines. The built-in `textmetrics()` fallback keeps layout and sizing intact even where `textmetrics()` is unavailable.

---

## E) Attribution & License
- **Original clean-room parametric design** (MIT License, Copyright (c) 2026 `cygairko`).
- **Typography:** Bundled static **Barlow Semi Condensed** and **Barlow Condensed** (`Bold` & `SemiBold`, `shared/fonts/`) — **SIL Open Font License 1.1** (`shared/fonts/OFL.txt`).
