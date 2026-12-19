// =============================================================================
// Clean-Room Parametric Build-Plate Filament Swatch Card
// =============================================================================
// Original parametric OpenSCAD design (not a remix of any existing .3mf/.stl).
// Designed for 0.4 mm nozzle / 0.20 mm layer height printing on a flat Z = 0
// print bed with zero supports and only two AMS filament swaps (or a single
// manual color change at Z = 1.60 mm).
//
// Default footprint: 40.0 (W) x 45.6 (H) x 2.0 (T) mm
//   - Main body:          40.0 x 40.0 mm rounded square (r = 2.5 mm)
//   - Top hanger tab:     +2.8 mm, strictly centered at X = 0 with pill cutout
//   - Bottom handle tab:  +2.8 mm, right ~62% edge with dual slots & angled strut
//
// Default Z-stackup (0.20 mm layer multiples):
//   - Z = 0.0 mm:           Flat print bed face
//   - Z = 0.4/0.6/0.8/1.0:  4-step transparency strip (2 / 3 / 4 / 5 layers)
//   - Z = 1.6 mm:           Recessed card floor (8 layers)
//   - Z = 2.0 mm:           Outer rim, divider, tabs & embossed logo/text (10 layers)
// =============================================================================

/* [Label Text] */
// Line 1: Material + type (supports "|" for manual line breaks; empty lines auto-recenter)
line_1 = "PLA Basic";
// Line 2: Color name (supports "|" for manual line breaks; leave empty to omit)
line_2 = "Black";
// Line 3: Hex code or extra note (supports "|" for manual line breaks; leave empty to omit)
line_3 = "#000000";

/* [Typography] */
// Font family and style (Barlow TTFs bundled in ../shared/fonts/)
text_font = "Barlow Semi Condensed:style=SemiBold"; // [Barlow Semi Condensed:style=SemiBold, Barlow Semi Condensed:style=Bold, Barlow Condensed:style=SemiBold, Barlow Condensed:style=Bold]
// Horizontal text alignment in bottom window
text_align = "left"; // [left, center]
// Target font size for Line 1 (mm, auto-shrinks to fit)
line1_size = 5.0; // [2.6:0.2:7.0]
// Target font size for Line 2 (mm, auto-shrinks to fit)
line2_size = 4.6; // [2.6:0.2:7.0]
// Target font size for Line 3 (mm, auto-shrinks to fit)
line3_size = 4.2; // [2.4:0.2:6.0]

/* [Logo & Transparency] */
// Built-in parametric icon ("none" expands transparency strip across full window width)
logo = "spool"; // [spool, nozzle, cube, none]
// Optional local SVG logo path (used instead of built-in icon when logo != "none")
custom_logo_svg = "";
// Scale factor for custom SVG logo
custom_logo_scale = 1.0; // [0.05:0.05:5.0]
// Transparency step thicknesses (mm, multiples of 0.20 mm)
transparency_steps = [1.0, 0.8, 0.6, 0.4];
// Reverse transparency strip order (false = as listed, true = reversed)
reverse_transparency = false;

/* [Card Dimensions] */
// Main body width (mm)
card_w = 40.0; // [36.0:1.0:60.0]
// Main body height (mm, excluding top and bottom tabs)
card_h = 40.0; // [36.0:1.0:60.0]
// Outer corner radius of main square body (mm)
corner_r = 2.5; // [1.0:0.5:5.0]
// Total card thickness (mm)
card_t = 2.0; // [1.6:0.2:3.0]
// Recessed floor height under logo and text (mm)
floor_t = 1.6; // [1.2:0.2:2.6]
// Outer raised frame rim width (mm)
rim_w = 2.0; // [1.4:0.2:3.0]
// Horizontal divider bar height between top and bottom windows (mm)
divider_h = 1.6; // [1.2:0.2:2.4]

/* [Preview & Export] */
// Export mode or cross-section view
part_to_export = "all"; // [all, base, accent, merged, section_x, section_y]
// Preview color for card base (slate gray keeps steps legible; #000000 used in build.json)
base_color = "#424852";
// Preview color for embossed logo & text
accent_color = "#F5F5F5";

/* [Hidden] */
$fn = 64;
eps = 0.08;

// Bundled static Barlow fonts (SIL OFL 1.1) — placed after /* [Hidden] */
use <../shared/fonts/BarlowSemiCondensed-SemiBold.ttf>
use <../shared/fonts/BarlowSemiCondensed-Bold.ttf>
use <../shared/fonts/BarlowCondensed-Bold.ttf>
use <../shared/fonts/BarlowCondensed-SemiBold.ttf>

// Tab geometry
top_tab_h = 2.8;
bot_tab_h = 2.8;
tab_r     = 1.0;

total_w   = card_w;
total_h   = card_h + top_tab_h + bot_tab_h;
emboss_h  = card_t - floor_t;

// Top hanger tab (strictly centered at x = 0)
top_tab_base_w = min(24.0, card_w - 2 * corner_r - 4.0);
top_tab_top_w  = top_tab_base_w - 4.8;
top_slot_w     = min(12.0, top_tab_top_w - 5.0);
top_slot_h     = 2.0;
top_slot_cy    = card_h / 2 + 0.3;

// Bottom handle tab (right ~62% of bottom edge, angled left shoulder)
bot_tab_x_left = card_w / 2 - card_w * 0.62;
bot_slot_h     = 1.4;
bot_slot_cy    = -card_h / 2 - 0.4;
bot_slot_x0    = bot_tab_x_left + 5.2;
bot_slot_x1    = card_w / 2 - 4.4;
bot_slot_cx    = (bot_slot_x0 + bot_slot_x1) / 2;
bot_strut_w    = 1.8;
bot_strut_ang  = -30;

// Window layout inside outer rim
inner_w     = card_w - 2 * rim_w;
inner_h     = card_h - 2 * rim_w;
win_r       = 1.2;
pad_x       = 1.2;
pad_y       = 1.2;

top_win_h   = 11.4;
top_win_top = card_h / 2 - rim_w;
top_win_bot = top_win_top - top_win_h;
top_win_cy  = (top_win_top + top_win_bot) / 2;

bot_win_top = top_win_bot - divider_h;
bot_win_bot = -card_h / 2 + rim_w;
bot_win_h   = bot_win_top - bot_win_bot;
bot_win_cy  = (bot_win_top + bot_win_bot) / 2;

// Logo & transparency strip layout in top window
content_x0   = -inner_w / 2 + pad_x;
content_x1   =  inner_w / 2 - pad_x;
content_w    = content_x1 - content_x0;
logo_box     = top_win_h - 2 * pad_y;
logo_gap     = 1.6;
logo_cx      = content_x0 + logo_box / 2;
logo_cy      = top_win_cy;

has_custom_svg = len(custom_logo_svg) > 0;
has_logo       = (logo != "none");

strip_x0     = has_logo ? (content_x0 + logo_box + logo_gap) : -inner_w / 2;
strip_x1     = inner_w / 2;
strip_w      = strip_x1 - strip_x0;
strip_h      = top_win_h;
strip_y_top  = top_win_top;

n_steps      = len(transparency_steps);
eff_steps    = reverse_transparency
    ? [for (i = [n_steps - 1 : -1 : 0]) transparency_steps[i]]
    : transparency_steps;
step_w       = n_steps > 0 ? strip_w / n_steps : 0;

// Text window layout
max_text_w         = content_w * 0.98;
max_text_h         = bot_win_h - 2 * pad_y;
min_font_size      = 2.2;
row_gap_default    = 2.0;
row_gap_min        = 1.0;

// =============================================================================
// Validation Assertions
// =============================================================================

_valid_modes = ["all", "base", "accent", "merged", "section_x", "section_y"];
_valid_logos = ["spool", "nozzle", "cube", "none"];
_valid_align = ["left", "center"];

function _steps_valid(arr, i = 0) =
    i >= len(arr) ? true :
    (is_num(arr[i]) && arr[i] >= 0.2 && arr[i] < floor_t && _steps_valid(arr, i + 1));

assert(len([for (m = _valid_modes) if (m == part_to_export) m]) == 1,
    str("Invalid part_to_export: ", part_to_export));
assert(len([for (l = _valid_logos) if (l == logo) l]) == 1,
    str("Invalid logo: ", logo));
assert(len([for (a = _valid_align) if (a == text_align) a]) == 1,
    str("Invalid text_align: ", text_align));
assert(card_w >= 36.0 && card_h >= 36.0, "card_w and card_h must be >= 36.0 mm.");
assert(corner_r >= 0.5 && corner_r < min(card_w, card_h) / 4,
    "corner_r out of safe range.");
assert(card_t > floor_t && (card_t - floor_t) >= 0.2,
    "card_t must be at least 0.2 mm greater than floor_t.");
assert(floor_t >= 0.8, "floor_t must be >= 0.8 mm.");
assert(inner_w > 20.0 && bot_win_h > 12.0, "Rim/divider leave insufficient window space.");
assert(n_steps >= 1 && _steps_valid(transparency_steps),
    "transparency_steps must be non-empty numbers in [0.2, floor_t).");
assert(strip_w >= n_steps * 2.0, "Transparency strip too narrow for step count.");

// =============================================================================
// String & Auto-Fit Text Helpers (safe textmetrics() fallback)
// =============================================================================

function _str_sub(s, a, b) =
    a >= b ? "" : str(s[a], _str_sub(s, a + 1, b));

function _trim_l(s, i = 0) =
    i >= len(s) ? "" : (s[i] == " " ? _trim_l(s, i + 1) : _str_sub(s, i, len(s)));

function _trim_r(s, i = undef) =
    let(j = is_undef(i) ? len(s) - 1 : i)
    j < 0 ? "" : (s[j] == " " ? _trim_r(s, j - 1) : _str_sub(s, 0, j + 1));

function _str_trim(s) = _trim_r(_trim_l(s));

function _find_chars(s, ch) =
    len(s) == 0 ? [] : [for (i = [0 : len(s) - 1]) if (s[i] == ch) i];

function _split_char(s, ch) =
    let(
        idxs = _find_chars(s, ch),
        bounds = concat([-1], idxs, [len(s)])
    )
    [for (i = [0 : len(bounds) - 2])
        let(part = _str_trim(_str_sub(s, bounds[i] + 1, bounds[i + 1])))
        if (len(part) > 0) part
    ];

function _tm_probe_ok() =
    let(tm = textmetrics("Ag", size = 5.0, font = text_font))
    !(is_undef(tm) || is_undef(tm.size) || !is_num(tm.size[0]));

function _tm_width(s, sz) =
    len(s) == 0 ? 0 :
    let(tm = textmetrics(s, size = sz, font = text_font))
    (is_undef(tm) || is_undef(tm.size) || !is_num(tm.size[0]))
        ? (len(s) * sz * 0.54)
        : tm.size[0];

function _sum_vec(v, i = 0, acc = 0) =
    i >= len(v) ? acc : _sum_vec(v, i + 1, acc + v[i]);

function _prefix_sum(v, n, i = 0, acc = 0) =
    i >= n ? acc : _prefix_sum(v, n, i + 1, acc + v[i]);

// Expand [text, target_size] groups into individual non-empty [line_str, target_size] rows
function _expand_rows(entries) =
    [for (e = entries)
        let(s = _str_trim(e[0]))
        if (len(s) > 0)
            for (part = _split_char(s, "|"))
                [part, e[1]]
    ];

function _fit_row_size(txt, target_sz, max_w) =
    let(w = _tm_width(txt, target_sz))
    w <= max_w ? target_sz : max(min_font_size, target_sz * (max_w / w));

// Compute final laid-out rows: [ [text, final_sz, center_y], ... ]
function _compute_text_layout() =
    let(
        raw_rows = _expand_rows([
            [line_1, line1_size],
            [line_2, line2_size],
            [line_3, line3_size]
        ]),
        k = len(raw_rows)
    )
    k == 0 ? [] :
    let(
        h_sizes = [for (r = raw_rows) _fit_row_size(r[0], r[1], max_text_w)],
        sum_h = _sum_vec(h_sizes),
        n_gaps = max(0, k - 1),
        // Try comfortable gap first, compress gap down to row_gap_min before shrinking font
        raw_gap = n_gaps == 0 ? 0 :
            min(row_gap_default, max(row_gap_min, (max_text_h - sum_h) / n_gaps)),
        total_raw_h = sum_h + n_gaps * raw_gap,
        v_scale = total_raw_h > max_text_h ? (max_text_h / total_raw_h) : 1.0,
        f_sizes = [for (sz = h_sizes) max(min_font_size * 0.85, sz * v_scale)],
        f_gap = raw_gap * v_scale,
        f_total_h = _sum_vec(f_sizes) + n_gaps * f_gap,
        top_y = bot_win_cy + f_total_h / 2
    )
    [for (i = [0 : k - 1])
        let(
            y_above = _prefix_sum(f_sizes, i) + i * f_gap,
            cy = top_y - y_above - f_sizes[i] / 2
        )
        [raw_rows[i][0], f_sizes[i], cy]
    ];

_layout_rows = _compute_text_layout();
_tm_ok       = _tm_probe_ok();

// =============================================================================
// Diagnostics (ECHO)
// =============================================================================

echo(str(
    "Swatch footprint: ", total_w, " x ", total_h, " x ", card_t,
    " mm (body ", card_w, " x ", card_h, ", top tab +", top_tab_h,
    ", bot tab +", bot_tab_h, ")"
));
echo(str(
    "Z-stackup: bed=0.0 | steps=", eff_steps, " mm | floor=", floor_t,
    " mm | emboss=+", emboss_h, " mm | top=", card_t, " mm"
));
echo(str(
    "Top window: logo=", logo,
    (has_logo ? str(" (", logo_box, "x", logo_box, " @ X=", logo_cx, ")") : " (disabled)"),
    (has_logo && has_custom_svg ? str(" [SVG: ", custom_logo_svg, "]") : ""),
    " | strip=", strip_w, " mm (", n_steps, " x ", step_w, " mm)"
));
echo(str(
    "Text engine: textmetrics()=", (_tm_ok ? "active" : "UNDEF fallback"),
    " | font=\"", text_font, "\" | align=", text_align,
    " | active_rows=", len(_layout_rows)
));
for (i = [0 : max(0, len(_layout_rows) - 1)]) {
    if (len(_layout_rows) > 0) {
        r = _layout_rows[i];
        echo(str("  Row ", i + 1, ": \"", r[0], "\" size=", r[1], " mm cy=", r[2], " mm"));
    }
}

// =============================================================================
// 2D Primitives
// =============================================================================

module rounded_rect_2d(w, h, r) {
    cr = min(r, min(w, h) / 2 - 0.01);
    offset(r = cr)
        square([w - 2 * cr, h - 2 * cr], center = true);
}

module pill_2d(w, h) {
    r = h / 2;
    if (w <= h) {
        circle(r = r);
    } else {
        hull() {
            translate([-(w / 2 - r), 0]) circle(r = r);
            translate([ (w / 2 - r), 0]) circle(r = r);
        }
    }
}

// =============================================================================
// Card Silhouette & Cutouts
// =============================================================================

module swatch_outer_2d() {
    union() {
        // Main 40 x 40 mm rounded square body
        rounded_rect_2d(card_w, card_h, corner_r);

        // Strictly centered top hanger tab (+2.8 mm above top edge)
        hull() {
            translate([-top_tab_base_w / 2, card_h / 2 - 1.5])
                square([top_tab_base_w, 1.5]);
            translate([-(top_tab_top_w / 2 - tab_r), card_h / 2 + top_tab_h - tab_r])
                circle(r = tab_r);
            translate([ (top_tab_top_w / 2 - tab_r), card_h / 2 + top_tab_h - tab_r])
                circle(r = tab_r);
        }

        // Right-aligned bottom handle tab (~62% width, +2.8 mm below bottom edge)
        hull() {
            translate([bot_tab_x_left, -card_h / 2])
                square([card_w / 2 - bot_tab_x_left - corner_r, corner_r]);
            // Match main body bottom-right corner circle for a seamless notch-free tangent edge
            translate([card_w / 2 - corner_r, -card_h / 2 + corner_r])
                circle(r = corner_r);
            // Smooth ~45 deg angled left shoulder
            translate([bot_tab_x_left + 3.0 + tab_r, -card_h / 2 - bot_tab_h + tab_r])
                circle(r = tab_r);
            translate([card_w / 2 - 1.8 - tab_r, -card_h / 2 - bot_tab_h + tab_r])
                circle(r = tab_r);
        }
    }
}

module swatch_cutouts_2d() {
    // Centered top hanger pill cutout
    translate([0, top_slot_cy])
        pill_2d(top_slot_w, top_slot_h);

    // Dual horizontal bottom slots separated by angled "/" strut
    offset(r = 0.25) offset(r = -0.25)
        difference() {
            translate([bot_slot_cx, bot_slot_cy])
                pill_2d(bot_slot_x1 - bot_slot_x0, bot_slot_h);
            translate([bot_slot_cx, bot_slot_cy])
                rotate([0, 0, bot_strut_ang])
                    square([bot_strut_w, 6.0], center = true);
        }
}

// =============================================================================
// Clean-Room Parametric Built-In Icons (9.0 x 9.0 mm nominal box, >= 0.8 mm strokes)
// =============================================================================

module icon_spool_2d(sz = 9.0) {
    s = sz / 9.0;
    scale([s, s])
        union() {
            difference() {
                circle(r = 4.35);
                // Center arbor hole
                circle(r = 1.25);
                // 3 balanced flange windows (>= 0.80 mm rim & hub walls)
                for (a = [90, 210, 330]) {
                    rotate([0, 0, a])
                        translate([2.80, 0])
                            circle(r = 0.72);
                }
            }
            // Horizontal tangential filament tail at bottom-right
            translate([0.2, -4.35])
                square([4.15, 0.90]);
        }
}

module icon_nozzle_2d(sz = 9.0) {
    s = sz / 9.0;
    scale([s, s])
        difference() {
            union() {
                // Top threaded collar
                translate([-3.1, 2.5])
                    square([6.2, 1.7]);
                // Neck transition
                translate([-2.5, 1.9])
                    square([5.0, 0.7]);
                // Hex nut body
                translate([-3.8, -0.8])
                    square([7.6, 2.8]);
                // Tapered nozzle cone to 1.6 mm tip
                polygon(points = [
                    [-3.2, -0.8],
                    [ 3.2, -0.8],
                    [ 0.8, -4.2],
                    [-0.8, -4.2]
                ]);
            }
            // Crisp horizontal pill highlight inside hex body (>= 0.85 mm walls)
            translate([0, 0.6])
                pill_2d(2.6, 1.0);
        }
}

module icon_cube_2d(sz = 9.0) {
    s = sz / 9.0;
    scale([s, s])
        difference() {
            // Regular flat-sided isometric hexagon
            polygon(points = [for (i = [0 : 5])
                let(a = 30 + i * 60)
                [4.35 * cos(a), 4.35 * sin(a)]
            ]);
            // Crisp Y-seam channels (>= 0.85 mm wide) dividing 3 isometric faces
            for (a = [30, 150, 270]) {
                rotate([0, 0, a])
                    translate([0, -0.425])
                        square([4.6, 0.85]);
            }
        }
}

module logo_2d() {
    translate([logo_cx, logo_cy]) {
        if (has_custom_svg) {
            intersection() {
                square([logo_box, logo_box], center = true);
                scale([custom_logo_scale, custom_logo_scale])
                    import(file = custom_logo_svg, center = true, dpi = 96);
            }
        } else if (logo == "spool") {
            icon_spool_2d(logo_box);
        } else if (logo == "nozzle") {
            icon_nozzle_2d(logo_box);
        } else if (logo == "cube") {
            icon_cube_2d(logo_box);
        }
    }
}

// =============================================================================
// 3D Geometry: Base Card & Embossed Accent Layer
// =============================================================================

module transparency_cutter_3d() {
    // Single-polygon XZ extrusion avoids any internal coplanar faces between steps.
    // Extend outer clipped edges by eps; internal step boundaries remain exact.
    x_left_ext  = has_logo ? strip_x0 : strip_x0 - eps;
    x_right_ext = strip_x1 + eps;
    step_pts = concat(
        [[x_left_ext, card_t + 2 * eps]],
        [for (i = [0 : n_steps - 1]) each [
            [i == 0 ? x_left_ext : strip_x0 + i * step_w, eff_steps[i]],
            [i == n_steps - 1 ? x_right_ext : strip_x0 + (i + 1) * step_w, eff_steps[i]]
        ]],
        [[x_right_ext, card_t + 2 * eps]]
    );

    translate([0, top_win_top + eps, 0])
        rotate([90, 0, 0])
            linear_extrude(height = top_win_h + 2 * eps)
                polygon(points = step_pts);
}

module top_window_cavity_3d() {
    // Clip both the recessed floor (1.6 mm) and transparency steps cleanly to the
    // rounded inner top window so steps run flush to the top, right, and bottom rims
    // (and left rim when logo = "none").
    intersection() {
        translate([0, top_win_cy, -eps])
            linear_extrude(height = card_t + 3 * eps)
                rounded_rect_2d(inner_w, top_win_h, win_r);
        union() {
            translate([-inner_w / 2 - eps, top_win_bot - eps, floor_t])
                cube([inner_w + 2 * eps, top_win_h + 2 * eps, emboss_h + 2 * eps]);
            transparency_cutter_3d();
        }
    }
}

module swatch_base() {
    difference() {
        // Full 2.0 mm card body with through-cutouts
        linear_extrude(height = card_t)
            difference() {
                swatch_outer_2d();
                swatch_cutouts_2d();
            }

        // Top window recess + rim-to-rim transparency strip
        top_window_cavity_3d();

        // Bottom window recess down to floor_t (1.6 mm)
        translate([0, bot_win_cy, floor_t])
            linear_extrude(height = emboss_h + eps)
                rounded_rect_2d(inner_w, bot_win_h, win_r);
    }
}

module label_text_2d() {
    tx = (text_align == "left") ? content_x0 : 0;
    for (r = _layout_rows) {
        translate([tx, r[2]])
            text(
                r[0],
                size   = r[1],
                font   = text_font,
                halign = text_align,
                valign = "center"
            );
    }
}

module swatch_accent(embed = 0) {
    translate([0, 0, floor_t - embed])
        linear_extrude(height = emboss_h + embed) {
            if (has_logo) {
                logo_2d();
            }
            if (len(_layout_rows) > 0) {
                label_text_2d();
            }
        }
}

// =============================================================================
// Cross-Section Cutaways
// =============================================================================

module section_keep_x() {
    // Keep Y >= top_win_cy to slice through rim, logo, and all transparency steps
    translate([-total_w, top_win_cy, -1])
        cube([total_w * 2, total_h, card_t + 2]);
}

module section_keep_y() {
    // Keep X <= 0 to slice vertically through centered top hanger tab, windows, and divider
    translate([-total_w, -total_h, -1])
        cube([total_w, total_h * 2, card_t + 2]);
}

// =============================================================================
// Output Dispatch
// =============================================================================

if (part_to_export == "base") {
    color(base_color) swatch_base();
} else if (part_to_export == "accent") {
    color(accent_color) swatch_accent(embed = 0);
} else if (part_to_export == "merged") {
    union() {
        swatch_base();
        swatch_accent(embed = 0.15);
    }
} else if (part_to_export == "section_x") {
    color(base_color)
        render(convexity = 10)
            intersection() {
                swatch_base();
                section_keep_x();
            }
    color(accent_color)
        render(convexity = 10)
            intersection() {
                swatch_accent(embed = 0);
                section_keep_x();
            }
} else if (part_to_export == "section_y") {
    color(base_color)
        render(convexity = 10)
            intersection() {
                swatch_base();
                section_keep_y();
            }
    color(accent_color)
        render(convexity = 10)
            intersection() {
                swatch_accent(embed = 0);
                section_keep_y();
            }
} else {
    color(base_color) swatch_base();
    color(accent_color) swatch_accent(embed = 0);
}
