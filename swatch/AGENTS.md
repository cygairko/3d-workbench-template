# Filament Swatch Card (`swatch/`)

Project-specific geometry, typography, and slicing invariants for the clean-room original [`filament-swatch.scad`](filament-swatch.scad). See [`README.md`](README.md) for rebuild commands and [`exports/DESCRIPTION.md`](exports/DESCRIPTION.md) for release notes, print settings, and parameter reference.

## Key Invariants
- **Clean-room original design:** Authored from scratch in parametric OpenSCAD (not a remix of any external `.3mf`/`.stl`). Built-in icons (`"spool"`, `"nozzle"`, `"cube"`) are MIT-safe parametric primitives; users may pass a local `custom_logo_svg` without committing trademarked assets.
- **Outer footprint (default):** `40.0 (W) × 45.6 (H) × 2.0 (T) mm` centered on the `40.0 × 40.0 mm` rounded square body (`corner_r = 2.5 mm`).
  - **Top hanger tab:** `+2.8 mm`, strictly centered at `X = 0` with symmetrical trapezoidal shoulders (`24.0 → 19.2 mm`, `tab_r = 1.0 mm`) and centered `12.0 × 2.0 mm` pill cutout.
  - **Bottom handle tab:** `+2.8 mm`, right ~62% of bottom edge (`x ∈ [-4.8, +20.0]`), smooth angled left shoulder, tangent right corner matching `corner_r = 2.5 mm` (zero notch), dual `1.4 mm` horizontal slots separated by an angled `-30°` `/` strut (`1.8 mm` perpendicular width).
- **Z-stackup (`0.20 mm` layer multiples, flat `Z = 0` print bed):**
  - `0.4 / 0.6 / 0.8 / 1.0 mm`: 4-step transparency strip (`2 / 3 / 4 / 5` layers), carved by a single-polygon XZ cutter (zero internal seam faces). Configurable via `transparency_steps` + `reverse_transparency`.
  - `1.6 mm` (`8` layers): recessed floor inside both windows.
  - `2.0 mm` (`10` layers): outer rim (`rim_w = 2.0 mm`), horizontal divider (`divider_h = 1.6 mm`), tabs, and embossed accent logo/text (`+0.4 mm`, flush with rim).
- **Top window & icons:** `top_win_h = 11.4 mm` (`9.0 mm` logo box after `1.2 mm` padding). Built-in icons fit inside `9.0 × 9.0 mm` with `>= 0.72–0.85 mm` minimum walls/channels. The transparency strip runs flush to the top, bottom, and right rims (`24.2 × 11.4 mm`, `4 × 6.05 mm/step` with logo) clipped cleanly to `win_r = 1.2 mm`; when `logo = "none"`, it expands flush to all four rims (`36.0 × 11.4 mm`, `4 × 9.0 mm/step`).
- **Bottom window & typography:** `bot_win_h = 23.0 mm` (`33.6 × 20.6 mm` usable). Bundled static Barlow fonts referenced via `use <../shared/fonts/...>` **after** `/* [Hidden] */`. Supports UTF-8 / German umlauts (`ä ö ü ß`), manual `|` line breaks, automatic vertical re-centering when lines are empty, and `textmetrics()` width fitting with an `is_undef(tm)` fallback (`len(s) * sz * 0.54`).
- **Slicing & exports:** [`build.json`](build.json) extends [`../shared/profiles/fine-text.json`](../shared/profiles/fine-text.json) (`0.20 mm`, `arachne`, `top/bottom_shell_layers: 5`, `filament_flow_ratio: ["0.98", "0.93"]`, asymmetric flush `["0", "600", "200", "0"]`). Only layers `8–9` (top 2 layers) carry two colors — layers `0–7` print base-only with zero wasted swaps.
