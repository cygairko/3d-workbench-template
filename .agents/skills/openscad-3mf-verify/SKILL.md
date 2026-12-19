---
name: openscad-3mf-verify
description: >-
  Use this skill when exporting OpenSCAD models to .3mf, .stl, or PNG renders,
  validating .3mf mesh topology (watertightness, non-manifold/boundary/reversed
  edges, embedded colors), or assembling and slicing multi-color .3mf files
  with Bambu Studio CLI.
---

# OpenSCAD Export, 3MF Verification & Bambu Studio CLI

## 0. Preferred Automated Build Entrypoint (`build-3mf.mjs`)
Every project defines a `build.json` manifest extending `shared/profiles/*.json`. Use the unified zero-dependency JS script (`bun` or `node >= 18`) to export, assemble, patch, slice, and verify in one command (substitute `node` if using Node.js):

```bash
bun shared/scripts/build-3mf.mjs <project>/build.json
bun shared/scripts/build-3mf.mjs <project>/build.json --list
bun shared/scripts/build-3mf.mjs <project>/build.json --preset <name> --set key=value --out <path>
```

Supports both `openscad-3mf` mode (raw watertight `.3mf` exports — requires only OpenSCAD) and `bambu-sliced` mode (full OpenSCAD → Bambu Studio CLI → patch → re-slice → verify pipeline — optional, for Bambu Lab printers). Tool paths are resolved automatically via [`shared/scripts/env.mjs`](../../../shared/scripts/env.mjs) (env vars → gitignored `shared/local-config.json` → OS auto-detection). Run the `workspace-setup` skill if a tool is missing.

Use the low-level sections below only when debugging or adding a new build mode.

---

## 1. OpenSCAD Commands (Cross-Platform)

Resolve the executable via `shared/local-config.json` / `OPENSCAD_BIN` / auto-detection (`openscad.com` on Windows for synchronous CLI output, `OpenSCAD` inside `/Applications/OpenSCAD.app/Contents/MacOS/` on macOS, or `openscad` / `openscad-nightly` on Linux).

- Always pass `--backend=Manifold` (requires a modern OpenSCAD Development Snapshot / RC, not `2021.01`).
- Modern snapshots have `textmetrics()` built-in — **do NOT pass** `--enable=textmetrics` (rejected flag on newer builds).
- Prefer a **UTF-8 JSON preset file** (`-p presets.json -P preset_name`) over `-D` string arguments (PowerShell strips inner quotes inside `-D` passed via `Start-Process`).
  - Gotcha: `-p/-P` only overrides parameters on the **top-level** `.scad` file, not files pulled in via `include <...>`.
- Use **Bun / Node.js** (`fs.writeFileSync(..., 'utf8')`) to generate JSON presets (avoids UTF-8 BOM added by PowerShell `Set-Content -Encoding UTF8`).

### Export `.3mf` (or transient `.stl` in scratch/temp dirs)
- **Workspace policy:** Never commit `.stl` files (`*.stl` is gitignored). Use `.stl` only temporarily when feeding Bambu Studio CLI `--assemble`.
- Save finalized `.3mf` outputs inside `<project>/exports/` (tracked in Git LFS) alongside a `DESCRIPTION.md`. Keep WIP/intermediate `.3mf` files outside `exports/` (automatically gitignored).

```bash
# macOS / Linux / Git Bash
openscad --backend=Manifold -p presets.json -P preset_name -o out.3mf model.scad

# Windows PowerShell (replace path if custom in shared/local-config.json)
& '<path-to-openscad.com>' --backend=Manifold -p presets.json -P preset_name -o out.3mf model.scad
```

### Render Preview PNG
```bash
openscad --backend=Manifold --imgsize=1200,800 --autocenter --viewall -o preview.png model.scad
```

---

## 2. Verify `.3mf` Topology & Colors

Run the bundled zero-dependency JS verifier on every exported `.3mf` (substitute `node` if using Node.js):

```bash
bun .agents/skills/openscad-3mf-verify/scripts/verify-3mf.mjs path/to/model.3mf
```

Pass criteria (exit code `0`):
- At least one mesh object parsed (checks both `3D/3dmodel.model` and `3D/Objects/*.model`).
- `boundary = 0` (no open holes)
- `nonManifold = 0` (no undirected edge shared by > 2 triangles)
- `dupDirected = 0` (no duplicate or reversed half-edges)
- Confirm expected `V - E + F` (e.g., `2` for Genus-0 solids) and expected colors (`displaycolor` / `m:color`).

---

## 3. Bambu Studio CLI Multi-Color Assembly & Slicing (Optional)

Executable & system profiles (`resources/profiles/BBL/`) are resolved via `shared/scripts/env.mjs` (`BAMBU_STUDIO_BIN` / `BAMBU_PROFILES_ROOT` or `shared/local-config.json`). Example IDs for your configured printer are stored in `shared/profiles/fine-text.json` and `shared/profiles/structural.json`:
- `machine/<printer_settings_id>.json`
- `process/<print_settings_id>.json`
- `filament/<filament_settings_id_default>.json`

### Step A — Assemble STLs with Identical System Filament JSONs
Copy the system profiles to a **space-free** temp directory and keep `"from": "system"`:

```bash
"<bambu-studio-bin>" --debug 3 --datadir <dir>/datadir --outputdir <dir> \
  --load-settings "<dir>/machine.json;<dir>/process.json" \
  --load-filaments "<dir>/fila_sys.json;<dir>/fila_sys.json" \
  --load-filament-ids 1,2 --assemble --arrange 1 --slice 0 \
  --export-3mf assembled.3mf base.stl accent.stl
```

### Critical CLI Gotchas
1. Always pass `--outputdir <dir>` and a **bare filename** to `--export-3mf` (otherwise `result.json` leaks into the workspace root or export fails with `-13`).
2. Passing filaments with **different `filament_colour` values** via `--load-filaments` can trigger a `0xC0000005` crash inside `Plater::get_min_flush_volumes()`. Always assemble with identical system filament JSONs first, then patch `Metadata/project_settings.config`.
3. Never write JSON with PowerShell `Set-Content -Encoding UTF8` (adds a UTF-8 BOM that breaks Bambu Studio's JSON parser). Use **Bun / Node.js `fs.writeFileSync(..., 'utf8')`**.

### Step B — Patch `Metadata/project_settings.config` & `model_settings.config`
- Start from the baseline overrides in `shared/profiles/fine-text.json` (adjust project-specific keys such as `top_shell_layers`/`bottom_shell_layers` and `flush_presets`).
- Duplicate all 1-element per-filament arrays to match filament count (e.g., length `2`) — otherwise slicing fails with `-18 Invalid parameter value(s)`.
- Match scalar vs array speed fields to the printer schema (e.g., single-extruder printers use 1-element arrays, dual-extruder printers use 6-element arrays). `build-3mf.mjs` adapts these automatically.
- Keep `sparse_infill_pattern: "gyroid"` and `internal_solid_infill_pattern: "zig-zag"` (setting `sparse_infill_pattern: "monotonic"` fails with `-18`).
- Note spelling: `elefant_foot_compensation` (with an `f`, not `ph`).
- Update `filament_colour`, `default_filament_colour`, `filament_flow_ratio`, `flush_volumes_matrix` (asymmetric for dark ↔ white), `flush_volumes_vector`, and `different_settings_to_system` (`[0]` for process keys, `[2]` for filament keys).
- In `Metadata/model_settings.config`, rename part names, strip stale `gcode_file` line, and delete stale `plate_1.gcode`, `plate_1.gcode.md5`, and `slice_info.config`.

### Step C — Re-Slice & Verify
```bash
"<bambu-studio-bin>" --debug 3 --datadir <dir>/datadir --outputdir <dir> --slice 0 --export-3mf output.3mf ready.3mf
```

- Check `return_code=0, error_message=Success.`.
- Verify `Metadata/slice_info.config` for expected active filament colors on multi-color layers.
- Verify part offsets in **`3D/3dmodel.model`** `<component transform="...">` (note: `model_settings.config` `matrix` doubles on re-save, whereas `3D/3dmodel.model` keeps true offsets).
- Run `verify-3mf.mjs` on `output.3mf`.
- Known cosmetic CLI behavior: `Metadata/plate_1.png` keeps the assembly pass color until opened in Bambu Studio GUI.
