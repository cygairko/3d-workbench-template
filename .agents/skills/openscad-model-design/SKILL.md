---
name: openscad-model-design
description: >-
  Use this skill when designing and creating a new parametric 3D printable model
  from scratch in OpenSCAD — covering requirements discovery, support-free DFM
  and embedded hardware (magnets, inserts, print pauses), parametric OpenSCAD
  authoring, iterative visual and cross-section inspection, build.json
  slicing/verification, stress testing, and release documentation.
---

# Parametric OpenSCAD Model Design

End-to-end runbook for taking a new 3D print idea from concept to verified, ready-to-print `.3mf` exports for your configured printer (see root [`AGENTS.md`](../../../AGENTS.md)).

- For CLI export flags, `.3mf` topology checks, and Bambu Studio CLI gotchas, see [`openscad-3mf-verify`](../openscad-3mf-verify/SKILL.md).
- For MakerWorld listing structure and release checklist, see [`makerworld-release`](../makerworld-release/SKILL.md).
- For tolerances, embedded magnets, overhangs, multi-color flush inlays, and common hardware specs, see [`references/fdm-dfm-cheatsheet.md`](./references/fdm-dfm-cheatsheet.md).

---

## Phase 1 — Requirements & Physical Specs

1. **Real-world object dimensions:** Measure or look up exact nominal/max dimensions (e.g., IEC battery sizes, card sleeves, drinkware, PCBs) and record them with clearances.
2. **Hardware embeds:** Confirm exact shape, width, length, diameter, and thickness of magnets, nuts, heat-set inserts, or fasteners. Make hardware dimensions parametric whenever alternatives may be used.
3. **Ergonomics & orientation:** Confirm how parts sit, open, snap, and are grabbed (e.g., 2-finger exposure, lid lift grooves, anti-rattle fit) without wasting footprint.
4. **Material, colors & printer limits:**
   - Choose owned filament colors/hexes/materials from [`shared/my-filaments.json`](../../../shared/my-filaments.json) (never confuse with read-only brand color catalogs in `shared/catalogs/*.json`).
   - Respect your configured printer's build volume, nozzle size, and layer height baseline in root [`AGENTS.md`](../../../AGENTS.md) (defaults: `256 × 256 mm` plate, `0.4 mm` nozzle, `0.20 mm` layer height).
   - Leave margin for the prime tower (`~25 × 25 mm` footprint) on multi-color plates.

---

## Phase 2 — Support-Free DFM & Z-Stackup

Design for printability **before** writing CSG:

1. **Choose print orientation first** so functional surfaces are clean, loads avoid weak Z-interlayer shear, and overhangs stay `<= 45°`.
2. **Snap functional Z heights to `0.20 mm` layer multiples** (floors, magnet pockets, roofs, text inlays, mating planes).
3. **Design out supports:** Use `<= 45°` internal corbels for thick wall steps, `0.6–1.0 mm × 45°` bottom outer chamfers (instead of curling bottom fillets), and short straight bridges (`<= 10–15 mm`).
4. **Single-Pause Trick (for embedded hardware in mating parts):** Align the cavity ceiling Z height of mating parts (e.g., upright base and upside-down lid) to the exact same `pocket_top_z` so every magnet/nut drops in during **one** print pause (`M400 U1`) right before the bridging layer closes them.
5. **Nozzle-aware multi-color seams:** Keep `>= 0.4 mm` accent shoulders or buried overlaps (`0.05–0.20 mm`) so two-color exports never collapse to `0.000 mm` knife-edge non-manifold seams.

---

## Phase 3 — Parametric OpenSCAD Authoring

1. **Single self-contained `.scad` file** with MakerWorld Customizer tabs (`/* [Tab Name] */`) and internal derived constants under `/* [Hidden] */`. Place `use <../shared/fonts/...>` **after** `/* [Hidden] */` so font paths never clutter Customizer.
2. **Zero magic numbers & bounded sliders:** Every user parameter has a tooltip comment right above it and explicit bounds (`// [min:step:max]` or `// [opt1, opt2]`). Derive every dependent dimension from parameters.
3. **Validation & diagnostics:**
   - Use `assert()` to reject impossible combinations (e.g., oversized magnets colliding with corners, corbels exceeding lid height, plate exceeding your build plate).
   - Use `echo()` to print outer dimensions (`L × W × H`), capacity/counts, clearance/exposure margins, exact `pause_z` + layer number, and print-plate bounding box.
4. **Standard `part_to_export` modes:**
   - `"print_plate"` — All printable parts laid out as printed at `Z = 0` (multi-color preview).
   - `"assembly"` — Closed/assembled product upright.
   - `"open"` (optional) — Exploded/open view with translucent ghost reference objects to verify ergonomics.
   - Export splits matching `build.json` (e.g., `"body"`, `"accent"`, individual parts).
   - `"section_x"` and `"section_y"` — Cross-section cutaways through critical features (stepped floors, magnet pockets, alignment lips, corbels).
5. **Manifold CSG hygiene:** Slightly extend subtracted cutters (`eps = 0.05–0.20 mm`) past outer faces to eliminate coplanar Z-fighting. For exact `45°` internal corbels in hollow enclosures, `hull()` thin slices of the lower and upper rounded-rect inner profiles.
6. **Typography safety:** Use bundled Barlow fonts from `shared/fonts/` (`Barlow Semi Condensed` SemiBold/Bold), support UTF-8 (`ä ö ü ß`), and guard every `textmetrics()` call with an `is_undef(tm)` width fallback so builds survive environments without `textmetrics()`.

---

## Phase 4 — Iterative Visual & Cutaway Inspection (Mandatory)

Never export final `.3mf` files sight unseen. Render multi-angle previews and cutaways using the bundled helper:

```bash
bun .agents/skills/openscad-model-design/scripts/render-views.mjs <project>/<model>.scad <views.json>
```

Required views to generate and visually inspect:
1. **Closed/hero isometric view** (`assembly`)
2. **Open/ergonomic view** (`open`, with ghost reference objects if applicable)
3. **Top-down graphic view** (if labeled — confirm right-reading orientation, centering, and legibility)
4. **Print-plate view** (`print_plate` — confirm parts sit flat at `Z = 0` with ample spacing)
5. **Cross-sections** (`section_x` and `section_y` — verify pocket roofs, Z headroom, wall thicknesses, `45°` corbels, lip clearances, and stepped floors)

Fix any visual, orientation, clearance, or overhang defect in the `.scad` and re-render until every view is clean.

---

## Phase 5 — Automated Build (`build.json`) & Print-Pause Verification

1. Create `<project>/build.json` extending [`shared/profiles/structural.json`](../../../shared/profiles/structural.json) (tall/structural parts, optionally adding `wall_generator: "arachne"` and flow tuning for flush text) or [`shared/profiles/fine-text.json`](../../../shared/profiles/fine-text.json) (thin flat text/cards).
   - For embedded hardware pauses, declare `pause_layers: [{ "z": <layer_z>, "extra": "Insert magnets" }]` in the manifest/preset.
2. Run:
   ```bash
   bun shared/scripts/build-3mf.mjs <project>/build.json
   ```
   (Run once per preset when shipping multiple variants.)
3. Confirm all checks pass:
   - `verify-3mf.mjs` reports `PASS` (`boundary=0`, `nonManifold=0`, `dupDirected=0`).
   - If using `bambu-sliced` mode, `Metadata/slice_info.config` shows expected filament colors, zero supports, and sane print time/weight.
   - If `pause_layers` is configured, confirm `M400 U1` appears in `Metadata/plate_1.gcode` immediately **after** the open cavity top layer finishes and **before** the bridging layer closes it.

---

## Phase 6 — Parametric Stress Testing

Before releasing, export and run `verify-3mf.mjs` on non-default parameter combinations into a temporary directory:
- Alternative hardware shapes/sizes (e.g., thicker rectangular magnets, larger round magnets)
- Minimum/maximum grid or item counts
- Feature toggles (e.g., label disabled)
- `textmetrics()` fallback (prepend `function textmetrics(text, size, font) = undef;` to a temp copy and confirm clean export/render)

Every stress-test export must exit `0` and pass topology verification.

---

## Phase 7 — Project Documentation & Workspace Integration

1. Save clean release renders (e.g., `cover-*.png`, `open-*.png`, `section-*.png`) in `<project>/exports/` and embed key renders as `aux_pictures` in `build.json` (rebuild `.3mf` after updating renders).
2. Create:
   - `<project>/AGENTS.md` — concise geometry invariants, Z datums, clearances, and pause invariants.
   - `<project>/README.md` — overview + 1-line `bun shared/scripts/build-3mf.mjs` (or `node`) rebuild commands.
   - `<project>/exports/DESCRIPTION.md` — MakerWorld-ready listing, included files table (`File | Qty | Size | Notes`), print settings, step-by-step print-pause/assembly guide (polarity rules if magnetic), parameter reference table, and font/remix attribution.
3. Update root [`AGENTS.md`](../../../AGENTS.md) Workspace Map to register the new project folder and ensure `.gitignore` / Git LFS policies are respected (no committed `.stl`, no stray `.3mf` outside `exports/`).
