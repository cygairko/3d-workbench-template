---
name: filament-inventory
description: >-
  Use this skill when adding, updating, importing, removing, auditing, or
  consuming owned filament spools in shared/my-filaments.json — including from
  chat lists, screenshots (3D Filament Profiles, AMS, spool labels), CSV/JSON
  exports, or after printing a .3mf model.
---

# Filament Inventory Maintenance (`shared/my-filaments.json`)

Manage your owned filament spools cleanly using the zero-dependency helper [`scripts/manage-filaments.mjs`](./scripts/manage-filaments.mjs).

---

## 1. Golden Rules

- **`shared/my-filaments.json` = owned spools only.** Never merge it with or overwrite the read-only brand color catalogs in `shared/catalogs/*.json`.
- **Always mutate via `manage-filaments.mjs`** (or Bun / Node.js UTF-8 without BOM) so sorting, `total_spools`, uppercase `#RRGGBB` hex codes, and `updated` stay consistent. Never use PowerShell `Set-Content -Encoding UTF8`.
- **Always run `validate` after making changes.**

---

## 2. Inspect & Validate Current Inventory

*Examples use `bun`; substitute `node` if your workspace uses Node.js `>= 18`.*

```bash
# Pretty-printed table of owned spools (supports --brand, --material, --json)
bun .agents/skills/filament-inventory/scripts/manage-filaments.mjs list
bun .agents/skills/filament-inventory/scripts/manage-filaments.mjs list --material PLA

# Schema, total_spools, duplicate, hex, and starter-default check
bun .agents/skills/filament-inventory/scripts/manage-filaments.mjs validate
```

---

## 3. Adding & Importing Spools

### A. From chat (e.g., *"Add Bambu PLA Matte Charcoal"*)
1. Search read-only brand color catalogs first to auto-fill exact names, codes, and hex values:
   ```bash
   bun .agents/skills/filament-inventory/scripts/manage-filaments.mjs lookup "Charcoal"
   ```
2. If not found in `shared/catalogs/*.json`, look up or ask the user for the exact `#RRGGBB` hex code (and optional `color_code` / `td`).
3. Add the spool (pass `--replace-starter` on the first real import if replacing the placeholder starter inventory):
   ```bash
   bun .agents/skills/filament-inventory/scripts/manage-filaments.mjs add \
     --brand "Bambu Lab" --material PLA --type Basic --color "Black" \
     --hex "#000000" --color-code "10101" --td 0.6 --spools 1 --remaining-g 1000 \
     --replace-starter
   ```
   *(If a matching `brand | material | type | color` entry already exists, `add` merges `spools` and `remaining_g` cleanly.)*

### B. From a screenshot or photo (3D Filament Profiles, Bambu Handy / AMS, spool labels)
1. Extract every visible spool (`brand`, `material`, `type`, `color`, `color_code`, `hex`, `td`, `spools`, `remaining_g`).
2. Cross-check ambiguous names/hex codes with `lookup` and ask the user to confirm anything uncertain (especially remaining grams or blurry codes).
3. Run `add` for each spool with `--source "3D Filament Profiles"` (or `"AMS screenshot"` / `"Manual inventory"`), passing `--replace-starter` on the first entry if replacing the starter placeholders.

### C. From CSV / JSON / text exports
1. Parse and normalize fields to match the schema below.
2. Add entries with `manage-filaments.mjs add` (preserving `--source`) and validate.

### D. Source & Date Hygiene
- Every mutating command automatically sets `updated` to today's `YYYY-MM-DD`, sorts `spools` by `brand → material → type → color`, recomputes `total_spools`, and replaces starter source text with `"Manual inventory"` unless `--source` is supplied.

---

## 4. Maintaining Stock After Prints

```bash
# Subtract filament weight reported by build-3mf.mjs slice summary (clamped >= 0)
bun .agents/skills/filament-inventory/scripts/manage-filaments.mjs update \
  --brand "Bambu Lab" --color "Black" --consume 42.5

# Set exact remaining weight, spool count, or TD measurement (use --index <n> if ambiguous)
bun .agents/skills/filament-inventory/scripts/manage-filaments.mjs update \
  --index 1 --remaining-g 650 --td 0.6

# Remove a finished spool (or set --remaining-g 0 if keeping history)
bun .agents/skills/filament-inventory/scripts/manage-filaments.mjs remove \
  --brand "Bambu Lab" --color "Black" --material PLA --type Basic
```

Finish every batch of updates with:
```bash
bun .agents/skills/filament-inventory/scripts/manage-filaments.mjs validate
```

---

## 5. Schema Reference (`shared/my-filaments.json`)

| Field | Type | Notes |
| --- | --- | --- |
| `updated` | `string` | `YYYY-MM-DD` (starter placeholder uses `"YYYY-MM-DD"`) |
| `source` | `string` | Origin label (e.g., `"Manual inventory"`, `"3D Filament Profiles"`) |
| `total_spools` | `integer` | Must equal sum of `spools[].spools` |
| `spools[].brand` | `string` | Manufacturer (e.g., `"Bambu Lab"`, `"Das Filament"`, `"Extrudr"`) |
| `spools[].material` | `string` | Base polymer (e.g., `"PLA"`, `"PETG"`, `"ASA"`, `"TPU"`) |
| `spools[].type` | `string` | Finish/line (e.g., `"Basic"`, `"Matte"`, `"Translucent"`) |
| `spools[].color` | `string` | Color name |
| `spools[].color_code` | `string \| null` | Manufacturer SKU/code or `null` |
| `spools[].hex` | `string` | Uppercase `#RRGGBB` preview color |
| `spools[].td` | `number \| null` | Transmission distance in `mm` (`>= 0`) or `null` |
| `spools[].spools` | `integer` | Spool count (`>= 0`) |
| `spools[].remaining_g` | `number` | Estimated grams remaining across those spools (`>= 0`) |
