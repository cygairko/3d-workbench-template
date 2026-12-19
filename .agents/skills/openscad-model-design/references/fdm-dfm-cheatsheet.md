# FDM & DFM Cheatsheet (`0.4 mm` Nozzle, `0.20 mm` Layers Baseline)

Quick reference constants for designing support-free, dimensionally reliable parametric OpenSCAD models. Adjust clearances if your configured printer (see root `AGENTS.md`) uses a different nozzle diameter or material.

---

## 1. Clearances & Fit Tolerances

| Fit Type | Clearance (total or per-side) | Typical Use |
| --- | --- | --- |
| Press-fit mechanical | `0.20 mm` | Bowtie keys, dowels, tight plugs |
| Sliding alignment lip | `0.25 mm` per side | Self-centering box/lid lips |
| Drop-in battery well | `+0.60 mm` diameter over IEC max | AA/AAA cells (accounts for label wraps & seam variance) |
| Embedded magnet XY | `+0.30 mm` width/length/diameter | Easy drop-in during pause without forcing or rattling |
| Embedded magnet Z | `+0.40 mm` (2 layers @ `0.20 mm`) | Guarantees nozzle never clips a proud magnet on resume |
| Fastener clearance (M3 / M4) | `Ø3.4 mm` / `Ø4.4 mm` | Free pass-through holes |

---

## 2. Embedded Magnets & Print Pauses

- **Roof cap over magnet pocket:** `0.60 mm` (3 layers @ `0.20 mm`) balances reliable bridging + crisp snap strength. (`0.40 mm` / 2 layers gives maximum snap force but requires clean bridging and leaves a thinner plastic skin.)
- **Minimum surrounding walls:** `1.6 mm` outer wall (`4` perimeters at `0.4 mm`), `1.4 mm` inner wall behind magnet pocket, `>= 1.6 mm` solid floor below pocket.
- **Bridge orientation for rectangular magnets:** Orient the **shorter** dimension across the X span or along the thinner wall direction to minimize bridge span and keep end walls compact.
- **Single-Pause Trick:** When mating parts both hold magnets (e.g., upright Base + upside-down Lid), match their outer shell height to `mating_z` and set both pocket ceilings to `pocket_top_z = mating_z - magnet_roof_thickness`. Both parts pause together on **one** layer!
- **Polarity rule:**
  - Always check polarity using a stack of magnets (or a permanent marker dot) before pressing into pockets.
  - Because the lid is printed **upside-down**, drop **Base pockets N-up** and **Lid pockets S-up** (or opposite consistently) so they attract when flipped closed.
  - *Optional self-keying:* Put left-side magnets opposite to right-side magnets (Base: L=`N↑` R=`S↑`; Lid while upside-down: L=`S↑` R=`N↑`) so the lid only snaps cleanly in the correct orientation and gently repels if reversed 180°.
- **Pause G-code verification (Bambu Studio):** `Metadata/custom_gcode_per_layer.xml` uses `type="1"` for `PausePrint` (`type="2"` is `tool_change`!) and `top_z="<Z>"` specifies the layer that pauses **before** it starts extruding (e.g., `top_z="28"` pauses right after `Z = 27.8 mm` finishes, right before `Z = 28.0 mm` bridges the pocket). Also ensure `machine_pause_gcode` is `"M400 U1"` in `project_settings.config`, and verify `M400 U1` appears inside `Metadata/plate_1.gcode`. `build-3mf.mjs` handles all of this automatically when `pause_layers` is declared in `build.json`.
- **Steel nozzle tip:** Hardened steel nozzles are less magnetic than plain steel tools, but avoid loose stacked magnets jumping out during travel—drop them firmly flat to the pocket floor (a tiny dab of CA glue is optional for loose fits).

---

## 3. Support-Free Geometry Rules

| Feature | Recommended Rule |
| --- | --- |
| Internal wall step / boss | `<= 45°` corbel/chamfer (build with `hull()` of bottom and top inner rounded-rect slices) |
| Bottom outer edge (on bed) | `0.6–1.0 mm × 45°` chamfer instead of a fillet (avoids curling & elephant foot) |
| Mating seam aesthetic | `0.6 mm × 45°` shadow-line bevel on both halves |
| Horizontal bridge span | `<= 10–15 mm` cleanly supported on both sides |
| Thumb-lift / finger scoop | `<= 45°` sloped recess (`0.8–1.0 mm` deep) near lid seam |
| Vertical lead-in (wells/lips) | `0.8 mm × 45°` chamfer at entry/tip |

---

## 4. Multi-Color Flush Inlays (Face-Down on Bed)

- **Inlay depth:** `0.60 mm` (3 layers @ `0.20 mm`) for solid opaque color over dark or light bases.
- **Minimum stroke width:** `>= 0.8–1.0 mm` for crisp `0.4 mm` nozzle `Arachne` generation (never rely on sub-`0.4 mm` hairlines).
- **Orientation:** Author the graphic in **upright assembled coordinates** on the lid's top face, then transform the lid body AND accent together via `rotate([180, 0, 0])` for the print plate. This guarantees right-reading labels positioned accurately over internal compartments.
- **Boolean separation:** Subtract the exact inlay volume from the base body (`inlay_cutout`) so the two meshes are strictly complementary (zero overlapping solids in the slicer).
- **Slicer settings:**
  - Base profile: Extend `shared/profiles/structural.json` for tall boxes/cases (keep structural wall speeds rather than flat-card `30 mm/s` speeds so prints stay fast).
  - Add `wall_generator: "arachne"`, `min_bead_width: "75%"`, `elefant_foot_compensation: "0.15"`, `top_surface_pattern: "monotonicline"`, `bottom_surface_pattern: "monotonic"`, `enable_prime_tower: "1"`.
  - Tune `filament_flow_ratio`: `["0.98", "0.93"]` (slightly reduced flow on fine accent slot prevents puffing/bleeding on the first layer).
  - Asymmetric AMS flush volumes for dark ↔ bright (e.g., Black → Yellow `550 mm³`, Yellow → Black `220 mm³`; Black → White `600 mm³`, White → Black `200 mm³`).

---

## 5. Common Real-World Object Dimensions (Nominal / IEC Max)

| Object | Standard Dimensions | Suggested Print Cavity |
| --- | --- | --- |
| **AA battery (LR6)** | max `Ø14.5 × 50.5 mm` | `Ø15.1 mm` (`+0.6` clearance), seat height `50.5 mm` |
| **AAA battery (LR03)** | max `Ø10.5 × 44.5 mm` | `Ø11.1 mm` (`+0.6` clearance), seat height `44.5 mm` |
| **18650 Li-ion** | `Ø18.4 × 65.2 mm` (unprotected) / up to `70 mm` protected | `Ø19.0–19.2 mm` |
| **9V (6LR61)** | `26.5 × 17.5 × 48.5 mm` | `27.3 × 18.3 mm` |
| **CR2032 coin cell** | `Ø20.0 × 3.2 mm` | `Ø20.6 × 3.6 mm` |
| **Disc magnet `6 × 2 mm`** | `Ø6.0 × 2.0 mm` | `Ø6.3 × 2.4 mm` (`+0.3` XY, `+0.4` Z) |
| **Bar magnet `5.5 × 10 × 2 mm`** | `5.5 × 10.0 × 2.0 mm` | `5.8 × 10.3 × 2.4 mm` (`+0.3` XY, `+0.4` Z) |
| **Disc magnet `8 × 3 mm`** | `Ø8.0 × 3.0 mm` | `Ø8.3 × 3.4 mm` (`+0.3` XY, `+0.4` Z) |
