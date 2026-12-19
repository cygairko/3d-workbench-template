---
name: makerworld-release
description: >-
  Use this skill when preparing an OpenSCAD model for MakerWorld / Parametric
  Model Maker upload or drafting a MakerWorld listing, parameter reference,
  print settings, and remix attribution.
---

# MakerWorld Release & Listing Workflow

## 1. Parametric Model Maker `.scad` Checklist
Before uploading a `.scad` file to MakerWorld's Parametric Model Maker:

- **Single self-contained file:** No external geometry imports or local-only `include <...>` dependencies.
- **Customizer tabs:** Group parameters with `/* [Tab Name] */` comments, placing internal constants under `/* [Hidden] */`.
- **Inline tooltips & safe bounds:** Add a clear comment right above every parameter and explicit slider ranges (e.g., `// [min:step:max]` or `// [opt1, opt2]`) so users cannot break geometry.
- **Font & `textmetrics()` safety:**
  - Local bundled fonts live in `shared/fonts/` (`use <../shared/fonts/...>` or `use <../../shared/fonts/...>`).
  - For MakerWorld uploads, either flatten/adjust the `use <...>` path to match the uploaded zip/assets or use a font available on MakerWorld's server.
  - Guard `textmetrics()` calls with a safe fallback when unavailable.
- **German umlaut / UTF-8 support:** Keep UTF-8 encoding and test non-ASCII characters (e.g., `ä ö ü ß`) when the model includes text.
- **Nozzle-aware defaults:** Tune thin text, bridges, and multi-color shoulders for a `0.4 mm` nozzle (`>= 0.4 mm` accent width/shoulder).

## 2. Export & Visual Verification
1. Export default `.3mf` files (all printable parts; no `.stl` needed) with OpenSCAD `--backend=Manifold` (see the `openscad-3mf-verify` skill) into `<project>/exports/` (or `<project>/exports/<variant>/`). Do **not** create separate `makerworld/` folders — tracked `.3mf` files in `exports/` go straight to Git LFS.
2. Run `bun .agents/skills/openscad-3mf-verify/scripts/verify-3mf.mjs <file.3mf>` (or `node ...`) on every exported `.3mf` and require `PASS` (`0` boundary, `0` non-manifold, `0` duplicate/reversed edges).
3. Render and visually inspect preview PNGs (full overview + close-ups of any thin features, bevel accents, or text).
4. Verify all printable modules fit your configured printer's build plate (see root [`AGENTS.md`](../../../AGENTS.md)).
5. Always accompany every `exports/` release folder with a **`DESCRIPTION.md`** (listing, print settings, and profile link to `shared/profiles/`).

## 3. MakerWorld Listing Template
Match the established style in [`swatch/exports/DESCRIPTION.md`](../../../swatch/exports/DESCRIPTION.md) and [`swatch/README.md`](../../../swatch/README.md):

- **Title:** Descriptive, parametric, and highlights key compatibility/features.
- **Short Tagline:** 1–2 sentences summarizing what it does, printability (supports/hardware), and multi-color/AMS support.
- **Highlights:** Bullet list of exact key dimensions (`mm`), modularity, multi-color behavior, and Parametric Model Maker options.
- **Included Files table:** `File | Qty to Print | Size (L × W × H) | Notes`.
- **Recommended Print Settings (`0.4 mm` nozzle / AMS):** Layer height, wall generator (`Arachne` for fine text), line widths, shells, speeds, flow ratio / flush notes, and fit clearances.
- **Parameter Reference table:** `Group | Parameter | Default | Options / Notes`.
- **Remix Attribution & License:** Credit original authors/models (with link placeholder) and any bundled font licenses (e.g., Barlow — SIL OFL 1.1, see `shared/fonts/OFL.txt`).
