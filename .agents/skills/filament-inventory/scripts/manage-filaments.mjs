#!/usr/bin/env node
// Zero-dependency JS (Bun or Node.js >= 18) CLI for inspecting, validating, looking up, and maintaining
// shared/my-filaments.json (zero external dependencies).

import fs from "node:fs";
import path from "node:path";
import { REPO_ROOT } from "../../../../shared/scripts/env.mjs";

const RUNTIME = process.versions.bun ? "bun" : "node";
const INVENTORY_PATH = path.join(REPO_ROOT, "shared", "my-filaments.json");
const CATALOGS_DIR = path.join(REPO_ROOT, "shared", "catalogs");
const HEX_RE = /^#[0-9A-Fa-f]{6}$/;

function usage() {
  console.log(`Usage: ${RUNTIME} .agents/skills/filament-inventory/scripts/manage-filaments.mjs <command> [options]

Commands:
  validate [--json]
      Validate shared/my-filaments.json schema, totals, hex codes, and duplicates.

  list [--brand <str>] [--material <str>] [--json]
      List owned filament spools (optional case-insensitive substring filters).

  lookup <query> [--json]
      Search read-only shared/catalogs/*.json brand color catalogs for color/code/hex matches.

  add --brand <v> --material <v> --type <v> --color <v> --hex <#RRGGBB>
      [--color-code <v>] [--td <n>] [--spools <n>] [--remaining-g <n>]
      [--source <v>] [--replace-starter]
      Add a spool (or merge with an existing matching brand/material/type/color entry).

  update (--index <1-based> | --brand <v> --color <v> [--material <v>] [--type <v>])
         [--spools <n>] [--remaining-g <n>] [--consume <grams>]
         [--hex <#RRGGBB>] [--td <n|null>] [--color-code <v|null>] [--source <v>]
      Update an existing spool entry or subtract printed grams with --consume.

  remove (--index <1-based> | --brand <v> --color <v> [--material <v>] [--type <v>])
      Remove a single matching spool entry.

  --help, -h
      Show this help message.`);
}

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function readJsonFile(filePath) {
  const raw = fs.readFileSync(filePath, "utf8").replace(/^\uFEFF/, "");
  return JSON.parse(raw);
}

function writeInventory(data) {
  fs.mkdirSync(path.dirname(INVENTORY_PATH), { recursive: true });
  fs.writeFileSync(INVENTORY_PATH, JSON.stringify(data, null, 2) + "\n", "utf8");
}

function isStarterInventory(data) {
  if (!data || typeof data !== "object") return false;
  return data.updated === "YYYY-MM-DD" || /starter inventory/i.test(String(data.source || ""));
}

function normKey(s) {
  return String(s ?? "").trim().toLowerCase();
}

function entryKey(s) {
  return `${normKey(s.brand)}|${normKey(s.material)}|${normKey(s.type)}|${normKey(s.color)}`;
}

function sortSpools(spools) {
  return [...spools].sort((a, b) => {
    for (const field of ["brand", "material", "type", "color"]) {
      const cmp = String(a[field] || "").localeCompare(String(b[field] || ""), undefined, {
        sensitivity: "base",
      });
      if (cmp !== 0) return cmp;
    }
    return 0;
  });
}

function normalizeHex(val) {
  const s = String(val || "").trim();
  if (!HEX_RE.test(s)) {
    throw new Error(`Invalid hex color "${val}" (expected #RRGGBB).`);
  }
  return s.toUpperCase();
}

function parseFlags(argv) {
  const positional = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--json" || a === "--replace-starter" || a === "--help" || a === "-h") {
      flags[a.replace(/^-+/, "")] = true;
    } else if (a.startsWith("--")) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (next === undefined || (next.startsWith("--") && key !== "consume" && key !== "remaining-g")) {
        throw new Error(`Missing value for flag --${key}`);
      }
      flags[key] = next;
      i++;
    } else {
      positional.push(a);
    }
  }
  return { positional, flags };
}

function requireNonEmpty(val, name) {
  if (val === undefined || val === null || String(val).trim() === "") {
    throw new Error(`Missing required option --${name}`);
  }
  return String(val).trim();
}

function parseNonNegNumber(val, name) {
  const n = Number(val);
  if (!Number.isFinite(n) || n < 0) {
    throw new Error(`Invalid --${name} value "${val}" (expected number >= 0).`);
  }
  return n;
}

function parseNonNegInt(val, name) {
  const n = Number(val);
  if (!Number.isInteger(n) || n < 0) {
    throw new Error(`Invalid --${name} value "${val}" (expected integer >= 0).`);
  }
  return n;
}

function parseNullableTd(val) {
  if (val === "null" || val === "") return null;
  return parseNonNegNumber(val, "td");
}

function parseNullableCode(val) {
  if (val === "null" || val === "") return null;
  return String(val).trim();
}

function loadInventoryOrThrow() {
  if (!fs.existsSync(INVENTORY_PATH)) {
    throw new Error(`Inventory file not found: ${INVENTORY_PATH}`);
  }
  return readJsonFile(INVENTORY_PATH);
}

function validateData(data) {
  const errors = [];
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    return { valid: false, isStarterDefault: false, spoolEntries: 0, totalSpools: 0, computedSpools: 0, errors: ["Top-level JSON must be an object."] };
  }

  if (typeof data.updated !== "string" || data.updated.trim() === "") {
    errors.push('Top-level "updated" must be a non-empty string.');
  }
  if (typeof data.source !== "string" || data.source.trim() === "") {
    errors.push('Top-level "source" must be a non-empty string.');
  }
  if (!Number.isInteger(data.total_spools) || data.total_spools < 0) {
    errors.push('Top-level "total_spools" must be an integer >= 0.');
  }
  if (!Array.isArray(data.spools)) {
    errors.push('Top-level "spools" must be an array.');
    return {
      valid: false,
      isStarterDefault: isStarterInventory(data),
      spoolEntries: 0,
      totalSpools: data.total_spools ?? 0,
      computedSpools: 0,
      errors,
    };
  }

  let computedSpools = 0;
  const seenKeys = new Map();

  for (let i = 0; i < data.spools.length; i++) {
    const s = data.spools[i];
    const label = `spools[${i}]`;
    if (!s || typeof s !== "object" || Array.isArray(s)) {
      errors.push(`${label} must be an object.`);
      continue;
    }
    for (const reqField of ["brand", "material", "type", "color"]) {
      if (typeof s[reqField] !== "string" || s[reqField].trim() === "") {
        errors.push(`${label}.${reqField} must be a non-empty string.`);
      }
    }
    if (typeof s.hex !== "string" || !HEX_RE.test(s.hex.trim())) {
      errors.push(`${label}.hex "${s.hex}" must match #RRGGBB.`);
    }
    if (s.color_code !== null && typeof s.color_code !== "string") {
      errors.push(`${label}.color_code must be a string or null.`);
    }
    if (s.td !== null && (typeof s.td !== "number" || !Number.isFinite(s.td) || s.td < 0)) {
      errors.push(`${label}.td must be a number >= 0 or null.`);
    }
    if (!Number.isInteger(s.spools) || s.spools < 0) {
      errors.push(`${label}.spools must be an integer >= 0.`);
    } else {
      computedSpools += s.spools;
    }
    if (typeof s.remaining_g !== "number" || !Number.isFinite(s.remaining_g) || s.remaining_g < 0) {
      errors.push(`${label}.remaining_g must be a number >= 0.`);
    }

    if (s.brand && s.material && s.type && s.color) {
      const k = entryKey(s);
      if (seenKeys.has(k)) {
        errors.push(
          `${label} duplicates spools[${seenKeys.get(k)}] (${s.brand} / ${s.material} / ${s.type} / ${s.color}).`
        );
      } else {
        seenKeys.set(k, i);
      }
    }
  }

  if (Number.isInteger(data.total_spools) && data.total_spools !== computedSpools) {
    errors.push(
      `Top-level "total_spools" (${data.total_spools}) does not match sum of spools[].spools (${computedSpools}).`
    );
  }

  return {
    valid: errors.length === 0,
    isStarterDefault: isStarterInventory(data),
    spoolEntries: data.spools.length,
    totalSpools: data.total_spools,
    computedSpools,
    errors,
  };
}

function cmdValidate(flags) {
  let data;
  try {
    data = loadInventoryOrThrow();
  } catch (err) {
    const out = { valid: false, path: INVENTORY_PATH, errors: [err.message] };
    if (flags.json) console.log(JSON.stringify(out, null, 2));
    else console.error(`FAIL: ${err.message}`);
    process.exit(1);
  }

  const res = validateData(data);
  const report = {
    path: INVENTORY_PATH,
    updated: data.updated ?? null,
    source: data.source ?? null,
    ...res,
  };

  if (flags.json) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(`Inventory: ${INVENTORY_PATH}`);
    console.log(
      `Entries: ${res.spoolEntries} | Total spools: ${res.computedSpools} | Updated: ${data.updated} | Starter default: ${res.isStarterDefault}`
    );
    if (res.valid) {
      console.log("Result: PASS");
    } else {
      console.error("Errors:");
      for (const e of res.errors) console.error(`  - ${e}`);
      console.error("Result: FAIL");
    }
  }
  process.exit(res.valid ? 0 : 1);
}

function printTable(headers, rows) {
  const widths = headers.map((h, i) =>
    Math.max(h.length, ...rows.map((r) => String(r[i] ?? "").length))
  );
  const line = (cols) => cols.map((c, i) => String(c ?? "").padEnd(widths[i])).join(" | ");
  console.log(line(headers));
  console.log(widths.map((w) => "-".repeat(w)).join("-+-"));
  for (const r of rows) console.log(line(r));
}

function cmdList(flags) {
  const data = loadInventoryOrThrow();
  const spools = Array.isArray(data.spools) ? data.spools : [];
  const brandFilter = flags.brand ? normKey(flags.brand) : null;
  const matFilter = flags.material ? normKey(flags.material) : null;

  const indexed = spools
    .map((s, i) => ({ index: i + 1, ...s }))
    .filter((s) => {
      if (brandFilter && !normKey(s.brand).includes(brandFilter)) return false;
      if (matFilter && !normKey(s.material).includes(matFilter)) return false;
      return true;
    });

  const totalSpools = indexed.reduce((acc, s) => acc + (Number(s.spools) || 0), 0);
  const totalGrams = indexed.reduce((acc, s) => acc + (Number(s.remaining_g) || 0), 0);

  if (flags.json) {
    console.log(
      JSON.stringify(
        {
          path: INVENTORY_PATH,
          updated: data.updated,
          source: data.source,
          isStarterDefault: isStarterInventory(data),
          count: indexed.length,
          totalSpools,
          totalRemainingG: totalGrams,
          spools: indexed,
        },
        null,
        2
      )
    );
    return;
  }

  if (indexed.length === 0) {
    console.log("No matching filament spools found.");
    return;
  }

  printTable(
    ["#", "Brand", "Material", "Type", "Color", "Code", "Hex", "TD", "Spools", "Rem (g)"],
    indexed.map((s) => [
      s.index,
      s.brand,
      s.material,
      s.type,
      s.color,
      s.color_code ?? "-",
      s.hex,
      s.td ?? "-",
      s.spools,
      s.remaining_g,
    ])
  );
  console.log("");
  console.log(
    `Showing ${indexed.length} entry(ies) | ${totalSpools} spool(s) | ${totalGrams} g remaining` +
      (isStarterInventory(data) ? "  [starter placeholder inventory]" : "")
  );
}

function cmdLookup(positional, flags) {
  const query = positional.join(" ").trim();
  if (!query) {
    throw new Error("Usage: lookup <query> [--json]");
  }
  const q = normKey(query);

  if (!fs.existsSync(CATALOGS_DIR)) {
    throw new Error(`Brand color catalogs directory not found: ${CATALOGS_DIR}`);
  }

  const files = fs
    .readdirSync(CATALOGS_DIR)
    .filter((f) => f.toLowerCase().endsWith(".json"))
    .sort();

  const matches = [];
  for (const file of files) {
    const full = path.join(CATALOGS_DIR, file);
    const items = readJsonFile(full);
    if (!Array.isArray(items)) continue;
    for (const item of items) {
      const hay = [
        item.brand,
        item.material,
        item.type,
        item.color,
        item.color_code,
        item.hex,
      ]
        .map((v) => String(v ?? "").toLowerCase())
        .join(" ");
      if (hay.includes(q)) {
        matches.push({ catalog: file, ...item });
      }
    }
  }

  if (flags.json) {
    console.log(JSON.stringify({ query, count: matches.length, matches }, null, 2));
    return;
  }

  if (matches.length === 0) {
    console.log(`No catalog matches for "${query}" in shared/catalogs/*.json.`);
    return;
  }

  const shown = matches.slice(0, 30);
  printTable(
    ["Catalog", "Brand", "Material", "Type", "Color", "Code", "Hex"],
    shown.map((m) => [
      m.catalog,
      m.brand,
      m.material,
      m.type,
      m.color,
      m.color_code ?? "-",
      m.hex,
    ])
  );
  if (matches.length > shown.length) {
    console.log(`... and ${matches.length - shown.length} more match(es) (use --json for full list).`);
  }
}

function recomputeAndSave(data, sourceOverride) {
  data.spools = sortSpools(data.spools);
  data.total_spools = data.spools.reduce((sum, s) => sum + s.spools, 0);
  data.updated = todayIso();
  if (sourceOverride) {
    data.source = sourceOverride;
  } else if (/starter inventory/i.test(String(data.source || ""))) {
    data.source = "Manual inventory";
  }
  writeInventory(data);
}

function findSingleSpoolIndex(spools, flags) {
  if (flags.index !== undefined) {
    const idx = parseNonNegInt(flags.index, "index");
    if (idx < 1 || idx > spools.length) {
      throw new Error(`--index ${idx} is out of range (1..${spools.length}).`);
    }
    return idx - 1;
  }

  const brand = requireNonEmpty(flags.brand, "brand");
  const color = requireNonEmpty(flags.color, "color");
  const mat = flags.material !== undefined ? normKey(flags.material) : null;
  const type = flags.type !== undefined ? normKey(flags.type) : null;

  const hits = [];
  for (let i = 0; i < spools.length; i++) {
    const s = spools[i];
    if (normKey(s.brand) !== normKey(brand)) continue;
    if (normKey(s.color) !== normKey(color)) continue;
    if (mat !== null && normKey(s.material) !== mat) continue;
    if (type !== null && normKey(s.type) !== type) continue;
    hits.push(i);
  }

  if (hits.length === 0) {
    throw new Error(`No spool matched brand="${brand}" color="${color}".`);
  }
  if (hits.length > 1) {
    const details = hits
      .map((i) => {
        const s = spools[i];
        return `  #${i + 1}: ${s.brand} | ${s.material} | ${s.type} | ${s.color}`;
      })
      .join("\n");
    throw new Error(
      `Multiple spools matched (${hits.length}). Narrow with --material / --type or pass --index:\n${details}`
    );
  }
  return hits[0];
}

function cmdAdd(flags) {
  const brand = requireNonEmpty(flags.brand, "brand");
  const material = requireNonEmpty(flags.material, "material");
  const type = requireNonEmpty(flags.type, "type");
  const color = requireNonEmpty(flags.color, "color");
  const hex = normalizeHex(requireNonEmpty(flags.hex, "hex"));
  const spoolsCount = flags.spools !== undefined ? parseNonNegInt(flags.spools, "spools") : 1;
  const remainingG =
    flags["remaining-g"] !== undefined
      ? parseNonNegNumber(flags["remaining-g"], "remaining-g")
      : 1000 * spoolsCount;
  const colorCode = flags["color-code"] !== undefined ? parseNullableCode(flags["color-code"]) : undefined;
  const td = flags.td !== undefined ? parseNullableTd(flags.td) : undefined;

  const data = fs.existsSync(INVENTORY_PATH)
    ? readJsonFile(INVENTORY_PATH)
    : { updated: "YYYY-MM-DD", source: "Manual inventory", total_spools: 0, spools: [] };

  if (!Array.isArray(data.spools)) data.spools = [];

  if (flags["replace-starter"] && isStarterInventory(data)) {
    data.spools = [];
    if (!flags.source) data.source = "Manual inventory";
  }

  const candidate = {
    brand,
    material,
    type,
    color,
    color_code: colorCode ?? null,
    hex,
    td: td ?? null,
    spools: spoolsCount,
    remaining_g: remainingG,
  };
  const key = entryKey(candidate);
  const existingIdx = data.spools.findIndex((s) => entryKey(s) === key);

  if (existingIdx >= 0) {
    const existing = data.spools[existingIdx];
    existing.spools += spoolsCount;
    existing.remaining_g = Math.round((existing.remaining_g + remainingG) * 100) / 100;
    existing.hex = hex;
    if (colorCode !== undefined) existing.color_code = colorCode;
    if (td !== undefined) existing.td = td;
    recomputeAndSave(data, flags.source);
    console.log(
      `Merged into existing spool: ${existing.brand} ${existing.material} ${existing.type} ${existing.color} (spools=${existing.spools}, remaining_g=${existing.remaining_g})`
    );
  } else {
    data.spools.push(candidate);
    recomputeAndSave(data, flags.source);
    console.log(
      `Added spool: ${candidate.brand} ${candidate.material} ${candidate.type} ${candidate.color} (${candidate.hex}, spools=${candidate.spools}, remaining_g=${candidate.remaining_g})`
    );
  }
  console.log(`Saved ${INVENTORY_PATH} (total_spools=${data.total_spools}, updated=${data.updated})`);
}

function cmdUpdate(flags) {
  const data = loadInventoryOrThrow();
  if (!Array.isArray(data.spools)) throw new Error('Invalid inventory: "spools" is not an array.');
  const idx = findSingleSpoolIndex(data.spools, flags);
  const s = data.spools[idx];

  let changed = false;
  if (flags.spools !== undefined) {
    s.spools = parseNonNegInt(flags.spools, "spools");
    changed = true;
  }
  if (flags["remaining-g"] !== undefined) {
    s.remaining_g = parseNonNegNumber(flags["remaining-g"], "remaining-g");
    changed = true;
  }
  if (flags.consume !== undefined) {
    const grams = parseNonNegNumber(flags.consume, "consume");
    s.remaining_g = Math.max(0, Math.round((s.remaining_g - grams) * 100) / 100);
    changed = true;
  }
  if (flags.hex !== undefined) {
    s.hex = normalizeHex(flags.hex);
    changed = true;
  }
  if (flags.td !== undefined) {
    s.td = parseNullableTd(flags.td);
    changed = true;
  }
  if (flags["color-code"] !== undefined) {
    s.color_code = parseNullableCode(flags["color-code"]);
    changed = true;
  }
  if (flags.source !== undefined) {
    changed = true;
  }
  if (!changed) {
    throw new Error("No update fields provided (use --spools, --remaining-g, --consume, --hex, --td, --color-code, or --source).");
  }

  recomputeAndSave(data, flags.source);
  console.log(
    `Updated spool: ${s.brand} ${s.material} ${s.type} ${s.color} (${s.hex}, spools=${s.spools}, remaining_g=${s.remaining_g})`
  );
  console.log(`Saved ${INVENTORY_PATH} (total_spools=${data.total_spools}, updated=${data.updated})`);
}

function cmdRemove(flags) {
  const data = loadInventoryOrThrow();
  if (!Array.isArray(data.spools)) throw new Error('Invalid inventory: "spools" is not an array.');
  const idx = findSingleSpoolIndex(data.spools, flags);
  const [removed] = data.spools.splice(idx, 1);
  recomputeAndSave(data, flags.source);
  console.log(
    `Removed spool: ${removed.brand} ${removed.material} ${removed.type} ${removed.color}`
  );
  console.log(`Saved ${INVENTORY_PATH} (total_spools=${data.total_spools}, updated=${data.updated})`);
}

function main() {
  const [sub, ...rest] = process.argv.slice(2);
  if (!sub || sub === "--help" || sub === "-h") {
    usage();
    process.exit(0);
  }
  const { positional, flags } = parseFlags(rest);
  if (flags.help || flags.h) {
    usage();
    process.exit(0);
  }

  switch (sub) {
    case "validate":
      cmdValidate(flags);
      break;
    case "list":
      cmdList(flags);
      break;
    case "lookup":
      cmdLookup(positional, flags);
      break;
    case "add":
      cmdAdd(flags);
      break;
    case "update":
      cmdUpdate(flags);
      break;
    case "remove":
      cmdRemove(flags);
      break;
    default:
      throw new Error(`Unknown command "${sub}". Run with --help for usage.`);
  }
}

try {
  main();
} catch (err) {
  console.error(`ERROR: ${err.message}`);
  process.exit(1);
}
