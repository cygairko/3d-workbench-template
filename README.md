# 3D Printing Workbench Template

An AI-assisted, zero-dependency parametric 3D-printing workspace built around **OpenSCAD (Manifold)**, automated **`.3mf` mesh topology verification**, optional **Bambu Studio CLI** multi-color assembly/slicing, and reusable agent skills.

![Build-Plate Filament Swatch Card](swatch/exports/cover-filament-swatch.png)

## Features
- **Zero external dependencies:** All build, rendering, verification, and setup scripts run with **Bun** (recommended) or **Node.js `>= 18`** — no `package.json` or `node_modules`.
- **Cross-platform tool resolution:** `shared/scripts/env.mjs` checks environment variables → gitignored `shared/local-config.json` → OS auto-detection (Windows, macOS, Linux).
- **Automated `.3mf` build pipeline:** `shared/scripts/build-3mf.mjs` supports both:
  - `openscad-3mf` mode (raw watertight `.3mf` exports — works with any slicer)
  - `bambu-sliced` mode (OpenSCAD → Bambu Studio CLI → JSON profile patch → re-slice → verify)
- **Zero-dependency watertightness verifier:** `.agents/skills/openscad-3mf-verify/scripts/verify-3mf.mjs` checks boundary, non-manifold, duplicate/reversed, and degenerate triangles on every exported `.3mf`.
- **Guided agent onboarding:** Includes a `workspace-setup` skill that validates your environment, guides OpenSCAD/slicer setup, asks for your printer specs and paths, and smoke-tests the pipeline.
- **Bundled starter project (`swatch/`):** Clean-room, original MIT-licensed parametric build-plate filament swatch card (`40.0 × 45.6 × 2.0 mm`) demonstrating Customizer tabs, centered hanger tab, 4-step transparency strip (`1.0 / 0.8 / 0.6 / 0.4 mm`), MIT-safe parametric icons (or custom local SVG), bundled Barlow fonts (`SIL OFL 1.1`), `textmetrics()` fallback, UTF-8 / German umlaut support, and cutaway views.

---

## Quick Start

1. **Create your repository:** Click **Use this template** on GitHub, clone it locally, and open the folder in your AI coding agent.
2. **Run guided onboarding (`workspace-setup`):** Tell your agent:
   > *"Set up my 3D printing workspace"*

   The [`workspace-setup`](.agents/skills/workspace-setup/SKILL.md) skill inspects your machine (Bun / Node.js, Git/LFS, OpenSCAD Manifold/`textmetrics()`, optional Bambu Studio), guides any missing installs, asks for custom paths, printer specs, and your initial filament list, configures gitignored `shared/local-config.json`, `AGENTS.md`, `shared/profiles/*.json`, and `shared/my-filaments.json`, and runs an end-to-end smoke test on `swatch/`.
3. **Design, print & maintain using skills:**
   - **Maintain filaments (`filament-inventory`):**
     > *"Add Bambu PLA Matte Charcoal to my filament inventory"* *(or attach a screenshot of your spools / AMS)*
   - **Generate a verified swatch (`openscad-3mf-verify`):**
     > *"Generate a verified swatch .3mf for my Black PLA spool"*
   - **Design a new parametric model (`openscad-model-design`):**
     > *"Design a support-free parametric organizer box with embedded magnets"*
   - **Prepare a listing (`makerworld-release`):**
     > *"Prepare this project for MakerWorld release"*

<details>
<summary>Manual CLI commands (optional)</summary>

*(Examples use `bun`; if you already have Node.js `>= 18` installed, substitute `node` for `bun`.)*

```bash
# Validate local toolchain & workspace config
bun .agents/skills/workspace-setup/scripts/check-env.mjs

# Render preview & cross-section PNGs for swatch/
bun .agents/skills/openscad-model-design/scripts/render-views.mjs swatch/filament-swatch.scad swatch/views.json

# Export & verify a raw multi-color .3mf (OpenSCAD only)
bun shared/scripts/build-3mf.mjs swatch/build.json --preset openscad-raw --out tmp/swatch-sample.3mf

# Optional: assemble & slice 2-color .3mf via Bambu Studio CLI
bun shared/scripts/build-3mf.mjs swatch/build.json --preset pla-basic-black --out tmp/swatch-sliced.3mf
```

</details>

---

## Repository Layout

| Path | Purpose |
| --- | --- |
| [`AGENTS.md`](AGENTS.md) | Workspace rules, hardware specs, toolchain conventions, and LFS/export policy |
| `shared/scripts/env.mjs` | Cross-platform tool path & local-config resolver |
| `shared/scripts/build-3mf.mjs` | Unified `.3mf` build pipeline (`openscad-3mf` & `bambu-sliced`) |
| `shared/profiles/` | Reusable slicer override JSON baselines (`fine-text.json`, `structural.json`) |
| `shared/fonts/` | Bundled static Barlow `.ttf` fonts + [`OFL.txt`](shared/fonts/OFL.txt) |
| `shared/catalogs/` | Read-only brand filament color tables for `manage-filaments.mjs lookup` |
| `shared/my-filaments.json` | Starter schema for your owned filament spools |
| `shared/local-config.example.json` | Reference schema for gitignored `shared/local-config.json` |
| [`swatch/`](swatch/README.md) | Clean-room MIT-licensed parametric build-plate filament swatch card starter project |
| `.agents/skills/` | Agent skills for setup, DFM design, `.3mf` verification, and releases |

### Included Agent Skills
- **[`workspace-setup`](.agents/skills/workspace-setup/SKILL.md)** — Validates local environment, guides OpenSCAD/Bambu Studio installation, collects paths & printer specs, initializes your filament inventory, and runs smoke tests.
- **[`filament-inventory`](.agents/skills/filament-inventory/SKILL.md)** — Maintains your owned spools in `shared/my-filaments.json` (list, lookup against `shared/catalogs/`, add/import from chat or screenshots, consume print weight, remove, validate).
- **[`openscad-model-design`](.agents/skills/openscad-model-design/SKILL.md)** — End-to-end parametric design workflow (DFM cheatsheet, print pauses, multi-view rendering, `build.json` slicing, stress tests).
- **[`openscad-3mf-verify`](.agents/skills/openscad-3mf-verify/SKILL.md)** — OpenSCAD export flags, `.3mf` topology verification, and Bambu Studio CLI gotchas.
- **[`makerworld-release`](.agents/skills/makerworld-release/SKILL.md)** — Parametric Model Maker checklist and MakerWorld listing template.

---

## License & Attribution
- **Template scripts, skills, docs, and `swatch/` starter project:** [MIT License](LICENSE) — Copyright (c) 2026 `cygairko`.
- **Bundled fonts (`shared/fonts/`):** Barlow family by Jeremy Tribby, licensed under the **SIL Open Font License 1.1** (see [`shared/fonts/OFL.txt`](shared/fonts/OFL.txt)).
