# Build-Plate Filament Swatch Card (`swatch/`)

Clean-room, original parametric **build-plate style filament swatch card** (`40.0 × 45.6 × 2.0 mm`) with a strictly centered top hanger tab, right-aligned dual-slot bottom handle lip, 4-step recessed transparency strip (`1.0 / 0.8 / 0.6 / 0.4 mm`), built-in MIT-safe parametric icons (`spool`, `nozzle`, `cube`, `none`, or custom local SVG), and 3-line auto-fitting Barlow typography with full UTF-8 / German umlaut (`ä ö ü ß`) support.

Prints flat at `Z = 0` with **zero supports** and only **2 multi-color layers** (layers `8–9` at `0.20 mm` height) for crisp `0.4 mm` nozzle text and minimal filament waste. See [exports/DESCRIPTION.md](exports/DESCRIPTION.md) for full print settings, included files, and MakerWorld listing notes.

## Rebuild Commands

From the repository root (replace `bun` with `node` if using Node.js `>= 18`):

```bash
# Default OpenSCAD-only raw watertight .3mf (any slicer) -> swatch/exports/swatch-pla-basic-black-raw.3mf
bun shared/scripts/build-3mf.mjs swatch/build.json

# Sliced 2-color export via Bambu Studio CLI -> swatch/exports/swatch-pla-basic-black.3mf
bun shared/scripts/build-3mf.mjs swatch/build.json --preset pla-basic-black

# Sunflower Yellow preset (local output, gitignored outside exports/)
bun shared/scripts/build-3mf.mjs swatch/build.json --preset pla-basic-sunflower

# Custom label / icon / reversed transparency strip (local output)
bun shared/scripts/build-3mf.mjs swatch/build.json --preset openscad-raw --set line_1="PETG Matte" --set line_2="Misty Blue" --set line_3="#688197" --set logo="nozzle" --set reverse_transparency=true --out tmp/custom-swatch.3mf

# List all presets
bun shared/scripts/build-3mf.mjs swatch/build.json --list

# Re-render multi-view preview and cross-section PNGs
bun .agents/skills/openscad-model-design/scripts/render-views.mjs swatch/filament-swatch.scad swatch/views.json
```

## Files
- [filament-swatch.scad](filament-swatch.scad) — Self-contained parametric OpenSCAD source (Customizer tabs, `assert()` checks, `echo()` diagnostics, `textmetrics()` fallback, and `section_x` / `section_y` cutaways)
- [build.json](build.json) — Declarative build manifest extending [fine-text.json](../shared/profiles/fine-text.json)
- [views.json](views.json) — Multi-view and cross-section render configuration for `render-views.mjs`
- [AGENTS.md](AGENTS.md) — Project-specific geometry, Z-datum, icon, and slicer invariants
- [exports/DESCRIPTION.md](exports/DESCRIPTION.md) — MakerWorld listing, included files table, print settings, and parameter reference
