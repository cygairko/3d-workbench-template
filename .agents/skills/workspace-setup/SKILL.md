---
name: workspace-setup
description: >-
  Use this skill on first-time setup, when validating the local 3D-printing
  environment, installing or locating OpenSCAD (Manifold) and Bambu Studio,
  configuring printer specs (model, nozzle, build plate, AMS), or
  troubleshooting missing tool paths.
---

# Workspace Setup & Environment Validation

Interactive onboarding workflow that validates the user's machine, guides installation of missing tools, collects machine-local paths and printer specs, writes `shared/local-config.json`, updates `AGENTS.md` and `shared/profiles/*.json`, initializes `shared/my-filaments.json`, and runs an end-to-end smoke test against `swatch/`.

---

## Step 1 — Run Environment Diagnostics

First check whether **Bun** (`bun`) is installed; if not, fall back to **Node.js** (`node >= 18`) if already installed — do **not** require installing Bun when Node.js `>= 18` is already present. If neither runtime is installed, recommend installing **Bun** (`powershell -c "irm bun.sh/install.ps1 | iex"` or `winget install Oven-sh.Bun` on Windows; `curl -fsSL https://bun.sh/install | bash` or `brew install oven-sh/bun/bun` on macOS/Linux), or Node.js `>= 18` LTS if preferred.

Run the zero-dependency validator in JSON mode to inspect everything at once (substitute `node` if using Node.js):

```bash
bun .agents/skills/workspace-setup/scripts/check-env.mjs --json
```

Review the report for:
- **JS Runtime** (required — **Bun** recommended, or **Node.js `>= 18`** if already installed)
- **Git** & **Git LFS** (optional locally; LFS is required before committing finalized `*.3mf` files)
- **OpenSCAD** (required, **must** support `--backend=Manifold`; `textmetrics()` strongly recommended)
- **Bambu Studio** (optional — required only for `bambu-sliced` multi-color assembly & slicing)
- **Workspace Config** (`shared/local-config.json`, `AGENTS.md` setup marker, `shared/profiles/*.json` validity)
- **Filament Inventory** (`shared/my-filaments.json` validity & starter-default detection)

---

## Step 2 — Resolve OpenSCAD (Required)

If OpenSCAD is missing or fails the `--backend=Manifold` dry-run:

1. Explain clearly that OpenSCAD **`2021.01` stable is too old** — it lacks the fast Manifold CSG backend and built-in `textmetrics()`. A recent **OpenSCAD Development Snapshot / RC** (`2025+` / `2026+`) is required.
2. Provide OS-specific installation options:
   - **Windows:** Download the latest **Development Snapshot** installer from `https://openscad.org/downloads.html#snapshots` (prefer `openscad.com` for synchronous CLI scripting — `env.mjs` automatically picks `openscad.com` when present).
   - **macOS:** `brew install --cask openscad@snapshot` (or download from `https://openscad.org/downloads.html#snapshots`).
   - **Linux:** Download the snapshot AppImage / Nightly build from `https://openscad.org/downloads.html#snapshots` (or distro nightly package providing `openscad-nightly`).
3. Ask the user if OpenSCAD is already installed at a custom path. If they provide one, save it as `openscadBin` in `shared/local-config.json` (Step 4) and re-run `check-env.mjs` to verify Manifold + `textmetrics()`.

---

## Step 3 — Ask About Slicer, Printer & Hardware

Ask the user concisely (do not guess their hardware):

1. **Slicer workflow:** Do you use **Bambu Studio** (enables automated multi-color `.3mf` assembly & slicing via `bambu-sliced` mode), or **another slicer / OpenSCAD-only** (`openscad-3mf` mode)?
2. **Bambu Studio path (if used and not auto-detected):** Where is `bambu-studio.exe` (Windows), `BambuStudio.app/Contents/MacOS/BambuStudio` (macOS), or `bambu-studio` (Linux) installed? Also ask for the `resources/profiles/BBL` folder if installed in a non-standard location.
3. **Printer specifications:**
   - Printer model (if Bambu Studio profiles were detected by `check-env.mjs`, present the matching `availableMachines` IDs!)
   - Nozzle diameter (default `0.4 mm`)
   - Printable build volume (`X × Y × Z mm`, plus dual-nozzle bounds if applicable)
   - Multi-color / AMS capability (yes/no)
4. **Filament inventory (optional):** Ask whether they want to customize `shared/my-filaments.json` with their owned spools now or later.

---

## Step 4 — Write Local & Workspace Configuration

Use **Bun** or **Node.js** (`fs.writeFileSync(..., 'utf8')`) — never PowerShell `Set-Content -Encoding UTF8`, which adds a UTF-8 BOM that breaks Bambu Studio's JSON parser.

1. **Write `shared/local-config.json` (gitignored):**
   Use [`shared/local-config.example.json`](../../../shared/local-config.example.json) as the schema:
   ```json
   {
     "openscadBin": "<verified path or empty string to auto-detect>",
     "bambuStudioBin": "<verified path or empty string>",
     "bambuProfilesRoot": "<verified path or empty string>",
     "printer": {
       "name": "<printer model>",
       "nozzleMm": 0.4,
       "buildPlateMm": [256, 256, 256],
       "multiColor": true
     }
   }
   ```
2. **Update root [`AGENTS.md`](../../../AGENTS.md):**
   - Fill in the **Printer & Hardware** section with the user's exact model, build plate, printable volume, nozzle diameter, and multi-color capability.
   - Update **Local Toolchain** notes for the user's OS and record their active JS runtime (`bun` or `node`).
   - Remove the `<!-- WORKSPACE_SETUP_UNCONFIGURED -->` marker line once done.
3. **Update `shared/profiles/fine-text.json` & `shared/profiles/structural.json` (if using Bambu Studio):**
   - Verify exact filenames inside `<bambuProfilesRoot>/machine/`, `process/`, and `filament/` (use `availableMachines`, `availableProcesses`, and `availableFilaments` from `check-env.mjs --json`).
   - Update `printer_settings_id`, `print_settings_id`, and `filament_settings_id_default` to match the user's printer & nozzle.
   - Remove the `"_template_note"` key from both profile files once customized.

---

## Step 5 — First Filament Inventory Check & Update

Inspect the `Filament Inventory` entry from `check-env.mjs --json`:

1. If `isStarterDefault` is `true` (still using the placeholder starter inventory) or `issues` is non-empty, ask the user how they want to initialize `shared/my-filaments.json`:
   - **List owned spools in chat** (use `manage-filaments.mjs lookup` to pull exact hex/codes from `shared/catalogs/*.json`, then `add --replace-starter`).
   - **Import from a screenshot / CSV / text export** (e.g., 3D Filament Profiles "My Spools", Bambu Handy / AMS, spool labels).
   - **Keep the starter inventory for now** (skip and update later using the [`filament-inventory`](../filament-inventory/SKILL.md) skill).
2. If any updates are made, run:
   ```bash
   bun .agents/skills/filament-inventory/scripts/manage-filaments.mjs validate
   ```
   and confirm `Result: PASS`.

---

## Step 6 — End-to-End Smoke Test

Run all verification commands against the bundled `swatch/` example (writing `.3mf` outputs into gitignored `tmp/`; substitute `node` for `bun` if using Node.js):

1. **Re-run diagnostics:**
   ```bash
   bun .agents/skills/workspace-setup/scripts/check-env.mjs
   ```
   Confirm `Result: PASS` and zero unexpected warnings.
2. **Render preview PNGs:**
   ```bash
   bun .agents/skills/openscad-model-design/scripts/render-views.mjs swatch/filament-swatch.scad swatch/views.json
   ```
   Confirm all 4 PNGs render cleanly (refreshes previews inside `swatch/exports/`).
3. **Export & verify raw `.3mf` (works for all users):**
   ```bash
   bun shared/scripts/build-3mf.mjs swatch/build.json --preset openscad-raw --out tmp/smoke-swatch.3mf
   ```
   Confirm `verify-3mf.mjs` outputs `Result: PASS`.
4. **If Bambu Studio is configured, test full CLI assembly & slicing:**
   ```bash
   bun shared/scripts/build-3mf.mjs swatch/build.json --preset pla-basic-black --out tmp/smoke-swatch-sliced.3mf
   ```
   Confirm slice summary prints time/colors and `verify-3mf.mjs` outputs `Result: PASS`.
5. **Clean up:** Delete `tmp/smoke-swatch*.3mf` (or the `tmp/` folder) once verified.
