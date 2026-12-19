<!-- WORKSPACE_SETUP_UNCONFIGURED -->
# 3D Prints Workspace Guidelines

Shared hardware specs, toolchain details, filament inventory pointers, and design preferences for all projects in this repository. Keep project-specific geometry invariants inside each project's own `AGENTS.md`, and repeatable multi-step runbooks inside `.agents/skills/`.

> **First-Time Setup:** If the `WORKSPACE_SETUP_UNCONFIGURED` marker above is still present, run the [`workspace-setup`](.agents/skills/workspace-setup/SKILL.md) skill first (or execute `bun .agents/skills/workspace-setup/scripts/check-env.mjs` / `node ...`) to verify OpenSCAD, optionally locate Bambu Studio, record your machine-local paths in gitignored `shared/local-config.json`, and fill in your printer specs below.

## Printer & Hardware
- **Printer:** `<!-- Configure via workspace-setup skill (default profile targets Bambu Lab A1) -->`
  - Build plate: `256 × 256 mm` *(update to match your printer)*
  - Printable volume: `256 × 256 × 256 mm` *(update to match your printer)*
  - Nozzle: `0.4 mm` installed
  - Multi-color: Optional (AMS / multi-material capable; single-extruder swaps supported)

## Owned Filaments vs. Brand Color Catalogs
- **Owned spool inventory:** [`shared/my-filaments.json`](shared/my-filaments.json) — starter schema for your personal spools (brand, material, type, color, hex, TD, weight). Always consult `shared/my-filaments.json` when choosing colors, hex previews, TD values, or materials for personal prints, and maintain it with the [`filament-inventory`](.agents/skills/filament-inventory/SKILL.md) skill (`manage-filaments.mjs`).
- **Read-only brand color catalogs:** `shared/catalogs/*.json` are reference brand color tables (used by `manage-filaments.mjs lookup`) — completely independent of what you own. Do not merge or overwrite them with `shared/my-filaments.json`.

## Local Toolchain (Cross-Platform)
- Tool paths are resolved automatically by [`shared/scripts/env.mjs`](shared/scripts/env.mjs) in this order:
  1. Environment variables: `OPENSCAD_BIN`, `BAMBU_STUDIO_BIN`, `BAMBU_PROFILES_ROOT`
  2. Gitignored local config: `shared/local-config.json` (copy/schema at [`shared/local-config.example.json`](shared/local-config.example.json))
  3. OS-aware auto-detection (Windows, macOS, Linux)
- **OpenSCAD (Required — Development Snapshot / RC with Manifold):**
  - On Windows, prefer `openscad.com` (synchronous console wrapper) over GUI `openscad.exe`.
  - Always pass `--backend=Manifold` (fast, robust CSG).
  - Newer builds include `textmetrics()` by default — **do NOT pass** `--enable=textmetrics`.
  - Prefer UTF-8 JSON preset files (`-p presets.json -P <preset_name>`) over `-D` string flags (PowerShell strips inner quotes inside `-D`).
- **Bambu Studio (Optional — needed only for `bambu-sliced` mode):**
  - Required only when automating multi-color `.3mf` assembly, profile patching, and CLI slicing. OpenSCAD-only `openscad-3mf` mode works with any slicer.
- **Scripting:** Prefer **Bun (`bun`)** (or **Node.js `>= 18` (`node`)** if already installed) for zero-dependency build, rendering, verification, and setup scripts.
  - Keep all scripts as standard ESM (`.mjs`) using only `node:*` built-ins (no Bun-only APIs like `Bun.file` or `Bun.$`) so they run identically under both Bun and Node.js.
  - On Windows, never write JSON for Bambu Studio with PowerShell `Set-Content -Encoding UTF8` (adds a UTF-8 BOM that breaks parsing); use `fs.writeFileSync(..., 'utf8')` via Bun or Node.js.

## Design & Print Preferences
- **Units & language:** Metric (`mm`); support UTF-8 / German umlauts (`ä ö ü ß`) in text models.
- **Typography:** Bundled static Barlow fonts in `shared/fonts/` (SIL OFL 1.1, see `shared/fonts/OFL.txt`); default `Barlow Semi Condensed:style=SemiBold` for crisp `0.4 mm` nozzle legibility.
- **Nozzle-aware geometry (`0.4 mm`):**
  - Avoid `0.000 mm` knife-edge seams in two-color `.3mf` exports — include at least a `0.4 mm` accent shoulder or buried internal overlap.
  - Default press-fit mechanical clearance: `0.20 mm` (e.g., bowtie connector keys).
- **Mesh verification:** Every exported `.3mf` must be watertight with `0` non-manifold edges, `0` boundary edges, and `0` duplicate/reversed edges. Use the `openscad-3mf-verify` skill.
- **Print profile baseline:** `0.20 mm` layer height, `Arachne` wall generator for fine text/thin features, and asymmetric AMS flush volumes when pairing dark + white filaments.

## Export, Print Profiles & Git LFS Policy
- **`.3mf` only (no `.stl`):** Do not commit `.stl` files (`*.stl` is gitignored). Use `.3mf` for final outputs; `.stl` is only created transiently in scratch/temp folders when needed (e.g., feeding Bambu Studio CLI `--assemble`).
- **`exports/` + `DESCRIPTION.md` rule:** Store finalized `.3mf` files inside `<project>/exports/` (or `<project>/exports/<variant>/`). Every `exports/` folder **must always contain a `DESCRIPTION.md`** documenting included files, print settings, and release/listing notes. Do not create separate `makerworld/` folders — use `exports/`.
- **Ignore intermediates:** Any `*.3mf` outside `**/exports/**/*.3mf` is gitignored automatically so scratch exports stay local.
- **Git LFS:** Tracked `.3mf` files are configured for Git LFS via `.gitattributes` (`*.3mf filter=lfs diff=lfs merge=lfs -text`).
- **Print profile source of truth:** Keep reusable slicer overrides as plain-text JSON under `shared/profiles/` ([`shared/profiles/fine-text.json`](shared/profiles/fine-text.json), [`shared/profiles/structural.json`](shared/profiles/structural.json)), pair each project with a `build.json` manifest + `README.md` containing a 1-line rebuild command via [`shared/scripts/build-3mf.mjs`](shared/scripts/build-3mf.mjs), and document reasoning in `DESCRIPTION.md` / `README.md`.

## Workspace Map
- `shared/fonts/` — Bundled static Barlow `.ttf` fonts + `OFL.txt` (SIL OFL 1.1)
- `shared/my-filaments.json` — Starter owned filament spool inventory schema
- `shared/local-config.example.json` — Schema for gitignored `shared/local-config.json`
- `shared/catalogs/` — Read-only brand color lookup catalogs (used by `filament-inventory` skill)
- `shared/profiles/` — Reusable slicer override JSON profiles (`fine-text.json`, `structural.json`)
- `shared/scripts/` — Cross-platform tool resolver (`env.mjs`) & zero-dependency `.3mf` build pipeline (`build-3mf.mjs`)
- `swatch/` — Clean-room original MIT-licensed starter project: parametric build-plate filament swatch card with centered hanger tab, 4-step transparency strip, built-in icons/custom SVG & 3-line Barlow text (`.scad`, `build.json`, `views.json`, `README.md`, `AGENTS.md`, `exports/` PNGs & `DESCRIPTION.md`)
- `.agents/skills/` — On-demand agent workflows (`workspace-setup`, `filament-inventory`, `openscad-model-design`, `openscad-3mf-verify`, `makerworld-release`)
