#!/usr/bin/env node
// Unified, zero-dependency .3mf build pipeline.
// Modes:
//   - "openscad-3mf": exports & verifies watertight .3mf parts via OpenSCAD Manifold.
//   - "bambu-sliced": exports STLs via OpenSCAD, assembles with Bambu Studio CLI,
//                     patches project_settings.config / model_settings.config,
//                     re-slices, optionally embeds aux pictures, and verifies.

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { REPO_ROOT, resolveToolchain } from "./env.mjs";

const RUNTIME = process.versions.bun ? "bun" : "node";
const TOOLCHAIN = resolveToolchain();
const VERIFY_SCRIPT = path.join(
  REPO_ROOT,
  ".agents",
  "skills",
  "openscad-3mf-verify",
  "scripts",
  "verify-3mf.mjs"
);

// Known per-filament array keys in Bambu Studio project_settings.config (plus all filament_* keys of length 1).
const KNOWN_PER_FILAMENT_KEYS = new Set([
  "activate_air_filtration",
  "additional_cooling_fan_speed",
  "additional_fan_full_speed_layer",
  "chamber_temperatures",
  "circle_compensation_speed",
  "close_additional_fan_first_x_layers",
  "close_fan_the_first_x_layers",
  "close_optional_fan_first_x_layers",
  "complete_print_exhaust_fan_speed",
  "cool_plate_temp",
  "cool_plate_temp_initial_layer",
  "cooling_perimeter_transition_distance",
  "cooling_slowdown_logic",
  "counter_coef_1",
  "counter_coef_2",
  "counter_coef_3",
  "counter_limit_max",
  "counter_limit_min",
  "default_filament_colour",
  "diameter_limit",
  "during_print_exhaust_fan_speed",
  "enable_overhang_bridge_fan",
  "enable_pressure_advance",
  "eng_plate_temp",
  "eng_plate_temp_initial_layer",
  "fan_cooling_layer_time",
  "fan_max_speed",
  "fan_min_speed",
  "fins_extrude_safe_temp",
  "first_x_layer_fan_speed",
  "first_x_layer_optional_fan_speed",
  "first_x_layer_part_fan_speed",
  "full_fan_speed_layer",
  "hole_coef_1",
  "hole_coef_2",
  "hole_coef_3",
  "hole_limit_max",
  "hole_limit_min",
  "hot_plate_temp",
  "hot_plate_temp_initial_layer",
  "impact_strength_z",
  "ironing_fan_speed",
  "no_slow_down_for_cooling_on_outwalls",
  "nozzle_temperature",
  "nozzle_temperature_initial_layer",
  "nozzle_temperature_range_high",
  "nozzle_temperature_range_low",
  "optional_cooling_fan_speed",
  "optional_fan_full_speed_layer",
  "overhang_fan_speed",
  "overhang_fan_threshold",
  "overhang_threshold_participating_cooling",
  "pre_start_fan_time",
  "pressure_advance",
  "reduce_fan_stop_start_freq",
  "required_nozzle_HRC",
  "slow_down_for_layer_cooling",
  "slow_down_layer_time",
  "slow_down_min_speed",
  "supertack_plate_temp",
  "supertack_plate_temp_initial_layer",
  "temperature_vitrification",
  "textured_plate_temp",
  "textured_plate_temp_initial_layer",
]);

// Machine/nozzle length-1 arrays that must NOT be expanded to filament count.
const NEVER_EXPAND_KEYS = new Set([
  "ams_nozzle_idx",
  "bed_exclude_area",
  "default_filament_profile",
  "effect_plate_temp",
  "effect_plate_temp_initial_layer",
  "extruder_colour",
  "extruder_max_nozzle_count",
  "extruder_nozzle_diameter",
  "extruder_nozzle_slot",
  "extruder_nozzle_volume_type",
  "extruder_offset",
  "first_layer_print_sequence",
  "flush_multiplier",
  "flush_multiplier_fast",
  "grab_length",
  "long_retractions_when_ec",
  "max_layer_height",
  "min_layer_height",
  "other_layers_print_sequence",
  "override_process_overhang_speed",
  "physical_extruder_map",
  "print_compatible_printers",
  "thumbnail_size",
  "volumetric_speed_coefficients",
]);

// -----------------------------------------------------------------------------
// CRC-32 & Minimal Zero-Dependency ZIP Reader / Writer (standard + ZIP64 read)
// -----------------------------------------------------------------------------
const CRC_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[i] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function readZip(buf) {
  const minEocdSize = 22;
  const searchStart = Math.max(0, buf.length - (minEocdSize + 65535));
  let eocdOffset = -1;
  for (let i = buf.length - minEocdSize; i >= searchStart; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) throw new Error("Invalid ZIP/3MF: EOCD not found.");

  let totalEntries = buf.readUInt16LE(eocdOffset + 10);
  let cdOffset = buf.readUInt32LE(eocdOffset + 16);
  if (totalEntries === 0xffff || cdOffset === 0xffffffff) {
    const loc = eocdOffset - 20;
    if (loc < 0 || buf.readUInt32LE(loc) !== 0x07064b50) {
      throw new Error("Invalid ZIP64 EOCD locator.");
    }
    const eocd64Offset = Number(buf.readBigUInt64LE(loc + 8));
    if (buf.readUInt32LE(eocd64Offset) !== 0x06064b50) {
      throw new Error("Invalid ZIP64 EOCD record.");
    }
    totalEntries = Number(buf.readBigUInt64LE(eocd64Offset + 32));
    cdOffset = Number(buf.readBigUInt64LE(eocd64Offset + 48));
  }

  const out = new Map();
  let ptr = cdOffset;
  for (let i = 0; i < totalEntries; i++) {
    if (buf.readUInt32LE(ptr) !== 0x02014b50) {
      throw new Error(`Invalid CD header at offset ${ptr}.`);
    }
    const method = buf.readUInt16LE(ptr + 10);
    let compSize = buf.readUInt32LE(ptr + 20);
    let uncompSize = buf.readUInt32LE(ptr + 24);
    const nameLen = buf.readUInt16LE(ptr + 28);
    const extraLen = buf.readUInt16LE(ptr + 30);
    const commentLen = buf.readUInt16LE(ptr + 32);
    let lh = buf.readUInt32LE(ptr + 42);
    const name = buf.toString("utf8", ptr + 46, ptr + 46 + nameLen);

    if (
      uncompSize === 0xffffffff ||
      compSize === 0xffffffff ||
      lh === 0xffffffff
    ) {
      let ep = ptr + 46 + nameLen;
      const eEnd = ep + extraLen;
      while (ep + 4 <= eEnd) {
        const tag = buf.readUInt16LE(ep);
        const size = buf.readUInt16LE(ep + 2);
        let fp = ep + 4;
        if (tag === 0x0001) {
          if (uncompSize === 0xffffffff && fp + 8 <= ep + 4 + size) {
            uncompSize = Number(buf.readBigUInt64LE(fp));
            fp += 8;
          }
          if (compSize === 0xffffffff && fp + 8 <= ep + 4 + size) {
            compSize = Number(buf.readBigUInt64LE(fp));
            fp += 8;
          }
          if (lh === 0xffffffff && fp + 8 <= ep + 4 + size) {
            lh = Number(buf.readBigUInt64LE(fp));
            fp += 8;
          }
          break;
        }
        ep += 4 + size;
      }
    }

    if (buf.readUInt32LE(lh) !== 0x04034b50) {
      throw new Error(`Invalid local header for "${name}".`);
    }
    const lnl = buf.readUInt16LE(lh + 26);
    const lel = buf.readUInt16LE(lh + 28);
    const raw = buf.subarray(lh + 30 + lnl + lel, lh + 30 + lnl + lel + compSize);
    if (method === 0) out.set(name, Buffer.from(raw));
    else if (method === 8) out.set(name, zlib.inflateRawSync(raw));
    else throw new Error(`Unsupported compression method ${method} for "${name}".`);

    ptr += 46 + nameLen + extraLen + commentLen;
  }
  return out;
}

function writeZip(entriesMap) {
  const localParts = [];
  const cdParts = [];
  let offset = 0;

  for (const [name, contentBuf] of entriesMap.entries()) {
    const nameBuf = Buffer.from(name, "utf8");
    const dataBuf = Buffer.isBuffer(contentBuf)
      ? contentBuf
      : Buffer.from(contentBuf, "utf8");
    const crc = crc32(dataBuf);
    const deflated = zlib.deflateRawSync(dataBuf);
    const useDeflate = deflated.length < dataBuf.length;
    const method = useDeflate ? 8 : 0;
    const payload = useDeflate ? deflated : dataBuf;

    const lfh = Buffer.alloc(30);
    lfh.writeUInt32LE(0x04034b50, 0);
    lfh.writeUInt16LE(20, 4);
    lfh.writeUInt16LE(0x0800, 6);
    lfh.writeUInt16LE(method, 8);
    lfh.writeUInt16LE(0, 10);
    lfh.writeUInt16LE(0, 12);
    lfh.writeUInt32LE(crc, 14);
    lfh.writeUInt32LE(payload.length, 18);
    lfh.writeUInt32LE(dataBuf.length, 22);
    lfh.writeUInt16LE(nameBuf.length, 26);
    lfh.writeUInt16LE(0, 28);
    localParts.push(lfh, nameBuf, payload);

    const cdh = Buffer.alloc(46);
    cdh.writeUInt32LE(0x02014b50, 0);
    cdh.writeUInt16LE(20, 4);
    cdh.writeUInt16LE(20, 6);
    cdh.writeUInt16LE(0x0800, 8);
    cdh.writeUInt16LE(method, 10);
    cdh.writeUInt16LE(0, 12);
    cdh.writeUInt16LE(0, 14);
    cdh.writeUInt32LE(crc, 16);
    cdh.writeUInt32LE(payload.length, 20);
    cdh.writeUInt32LE(dataBuf.length, 24);
    cdh.writeUInt16LE(nameBuf.length, 28);
    cdh.writeUInt16LE(0, 30);
    cdh.writeUInt16LE(0, 32);
    cdh.writeUInt16LE(0, 34);
    cdh.writeUInt16LE(0, 36);
    cdh.writeUInt32LE(0, 38);
    cdh.writeUInt32LE(offset, 42);
    cdParts.push(cdh, nameBuf);

    offset += lfh.length + nameBuf.length + payload.length;
  }

  const cdBuf = Buffer.concat(cdParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entriesMap.size, 8);
  eocd.writeUInt16LE(entriesMap.size, 10);
  eocd.writeUInt32LE(cdBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, cdBuf, eocd]);
}

// -----------------------------------------------------------------------------
// CLI Parsing & Helpers
// -----------------------------------------------------------------------------
function usage() {
  console.log(
    `Usage: ${RUNTIME} shared/scripts/build-3mf.mjs <build.json> [--preset <name>] [--out <path>] [--set key=value ...] [--list] [--skip-verify] [--keep-tmp]`
  );
}

function parseSetValue(raw) {
  if (raw === "true") return true;
  if (raw === "false") return false;
  if (raw === "null") return null;
  if (/^-?\d+(\.\d+)?$/.test(raw)) return Number(raw);
  if ((raw.startsWith("[") && raw.endsWith("]")) || (raw.startsWith("{") && raw.endsWith("}"))) {
    try {
      return JSON.parse(raw);
    } catch {
      return raw;
    }
  }
  return raw;
}

function parseArgs(argv) {
  const opts = {
    manifestPath: null,
    preset: null,
    out: null,
    list: false,
    skipVerify: false,
    keepTmp: false,
    setParams: {},
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--help" || a === "-h") {
      usage();
      process.exit(0);
    } else if (a === "--list") {
      opts.list = true;
    } else if (a === "--skip-verify") {
      opts.skipVerify = true;
    } else if (a === "--keep-tmp") {
      opts.keepTmp = true;
    } else if (a === "--preset") {
      opts.preset = argv[++i];
    } else if (a === "--out") {
      opts.out = argv[++i];
    } else if (a === "--set") {
      const kv = argv[++i] || "";
      const eq = kv.indexOf("=");
      if (eq <= 0) throw new Error(`Invalid --set argument "${kv}" (expected key=value).`);
      opts.setParams[kv.slice(0, eq)] = parseSetValue(kv.slice(eq + 1));
    } else if (!opts.manifestPath && !a.startsWith("--")) {
      opts.manifestPath = a;
    } else {
      throw new Error(`Unknown argument: ${a}`);
    }
  }
  return opts;
}

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8").replace(/^\uFEFF/, ""));
}

function writeJson(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2) + "\n", "utf8");
}

function requireOpenScad() {
  if (!TOOLCHAIN.openscadBin || !fs.existsSync(TOOLCHAIN.openscadBin)) {
    throw new Error(
      `OpenSCAD executable not found (checked: ${TOOLCHAIN.openscadBin || "auto-detect"}).\n` +
        `Run "${RUNTIME} .agents/skills/workspace-setup/scripts/check-env.mjs" or configure shared/local-config.json.`
    );
  }
  return TOOLCHAIN.openscadBin;
}

function requireBambuStudio() {
  if (!TOOLCHAIN.bambuStudioBin || !fs.existsSync(TOOLCHAIN.bambuStudioBin)) {
    throw new Error(
      `Bambu Studio executable not found (checked: ${TOOLCHAIN.bambuStudioBin || "auto-detect"}).\n` +
        `Run "${RUNTIME} .agents/skills/workspace-setup/scripts/check-env.mjs" or configure shared/local-config.json.\n` +
        `Tip: Use an "openscad-3mf" preset (e.g. --preset openscad-raw) if you don't use Bambu Studio.`
    );
  }
  if (!TOOLCHAIN.bambuProfilesRoot || !fs.existsSync(TOOLCHAIN.bambuProfilesRoot)) {
    throw new Error(
      `Bambu Studio profiles directory not found (checked: ${TOOLCHAIN.bambuProfilesRoot || "auto-detect"}).\n` +
        `Set "bambuProfilesRoot" in shared/local-config.json or BAMBU_PROFILES_ROOT env var.`
    );
  }
  return {
    bambuBin: TOOLCHAIN.bambuStudioBin,
    profilesRoot: TOOLCHAIN.bambuProfilesRoot,
  };
}

function createSpaceFreeTempDir() {
  const stamp = `bambu-build-${Date.now()}-${process.pid}`;
  let base = os.tmpdir();
  if (base.includes(" ")) {
    if (process.platform === "win32" && fs.existsSync("C:\\Temp")) {
      base = "C:\\Temp";
    } else {
      base = path.join(REPO_ROOT, "tmp");
    }
  }
  const dir = path.join(base, stamp);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function runChecked(exe, args, label) {
  const res = spawnSync(exe, args, { encoding: "utf8" });
  if (res.error) {
    throw new Error(`${label} failed to start (${exe}): ${res.error.message}`);
  }
  if (res.status !== 0) {
    const out = [res.stdout, res.stderr].filter(Boolean).join("\n").trim();
    throw new Error(`${label} exited with code ${res.status}.\n${out}`);
  }
  return res;
}

function toScadPresetValue(v) {
  if (typeof v === "boolean") return v ? "true" : "false";
  if (typeof v === "string") return v;
  if (Array.isArray(v)) return JSON.stringify(v);
  return String(v);
}

function exportOpenScad(scadPath, paramsObj, outPath, tmpDir, label) {
  const openscadBin = requireOpenScad();
  const presetFile = path.join(tmpDir, `${label}-presets.json`);
  const paramSet = {};
  for (const [k, v] of Object.entries(paramsObj)) {
    paramSet[k] = toScadPresetValue(v);
  }
  writeJson(presetFile, {
    fileFormatVersion: "1",
    parameterSets: { build: paramSet },
  });
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  runChecked(
    openscadBin,
    ["--backend=Manifold", "-p", presetFile, "-P", "build", "-o", outPath, scadPath],
    `OpenSCAD (${label})`
  );
}

function runVerify(threeMfPath) {
  const res = spawnSync(process.execPath, [VERIFY_SCRIPT, threeMfPath], {
    encoding: "utf8",
  });
  process.stdout.write(res.stdout || "");
  if (res.stderr) process.stderr.write(res.stderr);
  if (res.status !== 0) {
    throw new Error(`Verification failed for ${threeMfPath}`);
  }
}

function adaptOverrideValue(existing, value, targetArrayLen = null) {
  if (Array.isArray(existing)) {
    const len = targetArrayLen ?? existing.length;
    if (!Array.isArray(value)) {
      return Array(len).fill(String(value));
    }
    if (value.length === len) {
      return value.map((x) => String(x));
    }
    if (value.length > len) {
      return value.slice(0, len).map((x) => String(x));
    }
    const last = value.length > 0 ? String(value[value.length - 1]) : "";
    return [...value.map((x) => String(x)), ...Array(len - value.length).fill(last)];
  }
  if (Array.isArray(value)) {
    return value.length > 0 ? String(value[0]) : "";
  }
  return value;
}

function escapeXmlAttr(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function patchModelSettings(xml, assemblyName, parts) {
  let out = xml;
  if (assemblyName) {
    out = out.replace(
      /(<object\b[^>]*>\s*<metadata\s+key="name"\s+value=")[^"]*(")/i,
      `$1${escapeXmlAttr(assemblyName)}$2`
    );
  }
  for (let i = 0; i < parts.length; i++) {
    const partId = String(i + 1);
    const pName = escapeXmlAttr(parts[i].name);
    const partRe = new RegExp(`(<part\\b[^>]*\\bid="${partId}"[^>]*>[\\s\\S]*?<\\/part>)`, "i");
    out = out.replace(partRe, (block) => {
      let updated = block.replace(
        /(<metadata\s+key="name"\s+value=")[^"]*(")/i,
        `$1${pName}$2`
      );
      updated = updated.replace(
        /(<metadata\s+key="source_file"\s+value=")[^"]*(")/i,
        `$1${pName}$2`
      );
      return updated;
    });
  }
  out = out.replace(/^[ \t]*<metadata\s+key="gcode_file"[^>]*\/>\r?\n?/gim, "");
  return out;
}

function buildCustomGcodePerLayerXml(pauseLayers, numFilaments) {
  const mode = numFilaments > 1 ? "MultiAsSingle" : "SingleExtruder";
  const layerLines = pauseLayers.map((p) => {
    const z = typeof p === "number" ? p : p.z;
    if (typeof z !== "number" || !Number.isFinite(z)) {
      throw new Error(`Invalid pause_layers entry: ${JSON.stringify(p)} (expected numeric z).`);
    }
    const extra = typeof p === "object" && p.extra ? String(p.extra) : "Pause";
    return `<layer top_z="${z}" type="1" extruder="1" color="" extra="${escapeXmlAttr(extra)}" gcode=""/>`;
  });
  return (
    `<?xml version="1.0" encoding="utf-8"?>\n` +
    `<custom_gcodes_per_layer>\n` +
    `<plate>\n` +
    `<plate_info id="1"/>\n` +
    layerLines.join("\n") +
    `\n<mode value="${mode}"/>\n` +
    `</plate>\n` +
    `</custom_gcodes_per_layer>\n`
  );
}

function findPauseEvents(threeMfPath) {
  const zip = readZip(fs.readFileSync(threeMfPath));
  const gcodeBuf = zip.get("Metadata/plate_1.gcode");
  if (!gcodeBuf) return [];
  const lines = gcodeBuf.toString("utf8").split(/\r?\n/);
  const events = [];
  let curZ = null;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i].trim();
    if (l.startsWith("; Z_HEIGHT:")) {
      curZ = l.slice(11).trim();
    } else if (l === "M400 U1") {
      events.push(curZ ?? "?");
    }
  }
  return events;
}

function printSliceSummary(threeMfPath) {
  const zip = readZip(fs.readFileSync(threeMfPath));
  const sliceBuf = zip.get("Metadata/slice_info.config");
  const bits = [];
  if (sliceBuf) {
    const xml = sliceBuf.toString("utf8");
    const predMatch = xml.match(/key="prediction"\s+value="([^"]+)"/i);
    const weightMatch = xml.match(/key="weight"\s+value="([^"]+)"/i);
    const colorMatches = [...xml.matchAll(/<filament\b[^>]*color="([^"]+)"/gi)].map((m) =>
      m[1].toUpperCase()
    );
    if (predMatch) bits.push(`time=${predMatch[1]}s`);
    if (weightMatch) bits.push(`weight=${weightMatch[1]}g`);
    if (colorMatches.length > 0) bits.push(`colors=${colorMatches.join(",")}`);
  }
  const pauses = findPauseEvents(threeMfPath);
  if (pauses.length > 0) {
    bits.push(`pauses=${pauses.length}@Z${pauses.join(",Z")}`);
  }
  if (bits.length > 0) console.log(`Slice summary: ${bits.join(" | ")}`);
  return pauses;
}

function copySystemProfile(profilesRoot, category, profileId, dstPath) {
  const srcPath = path.join(profilesRoot, category, `${profileId}.json`);
  if (!fs.existsSync(srcPath)) {
    throw new Error(
      `Bambu Studio ${category} profile not found: "${profileId}.json"\n` +
        `  Expected at: ${srcPath}\n` +
        `  Run "${RUNTIME} .agents/skills/workspace-setup/scripts/check-env.mjs" to list available profiles.`
    );
  }
  fs.copyFileSync(srcPath, dstPath);
}

// -----------------------------------------------------------------------------
// Build Modes
// -----------------------------------------------------------------------------
function buildOpenScad3mf(manifest, manifestDir, preset, presetName, opts, tmpDir) {
  const scadRel = preset.scad || manifest.scad;
  const scadPath = path.resolve(manifestDir, scadRel);
  const parts = preset.parts || manifest.parts;
  if (!Array.isArray(parts) || parts.length === 0) {
    throw new Error("openscad-3mf mode requires a non-empty 'parts' array.");
  }

  console.log(`Building "${presetName}" (openscad-3mf) from ${path.relative(REPO_ROOT, scadPath)}`);
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    const mergedParams = {
      ...(manifest.base_params || {}),
      ...(preset.params || {}),
      ...(part.params || {}),
      ...opts.setParams,
    };
    let outPath;
    if (opts.out) {
      outPath =
        parts.length === 1 && opts.out.toLowerCase().endsWith(".3mf")
          ? path.resolve(opts.out)
          : path.resolve(opts.out, `${part.name}.3mf`);
    } else {
      outPath = path.resolve(manifestDir, part.output);
    }
    exportOpenScad(scadPath, mergedParams, outPath, tmpDir, part.name);
    console.log(`  Exported: ${path.relative(REPO_ROOT, outPath)}`);
    if (!opts.skipVerify) {
      runVerify(outPath);
    }
  }
}

function buildBambuSliced(manifest, manifestDir, preset, presetName, opts, tmpDir) {
  const { bambuBin, profilesRoot } = requireBambuStudio();
  const baseProfile = manifest.extends
    ? readJson(path.resolve(manifestDir, manifest.extends))
    : {};
  const scadRel = preset.scad || manifest.scad;
  const scadPath = path.resolve(manifestDir, scadRel);
  const parts = preset.parts || manifest.parts;
  if (!Array.isArray(parts) || parts.length === 0) {
    throw new Error("bambu-sliced mode requires a non-empty 'parts' array.");
  }
  const numFilaments = parts.length;

  const printerId =
    preset.printer_settings_id ||
    manifest.printer_settings_id ||
    baseProfile.printer_settings_id;
  const processId =
    preset.print_settings_id ||
    manifest.print_settings_id ||
    baseProfile.print_settings_id;
  const defaultFilamentId =
    manifest.filament_settings_id_default || baseProfile.filament_settings_id_default;

  const processOverrides = {
    ...(baseProfile.process_overrides || {}),
    ...(manifest.process_overrides || {}),
    ...(preset.process_overrides || {}),
  };
  const filamentOverrides = {
    ...(baseProfile.filament_overrides || {}),
    ...(manifest.filament_overrides || {}),
    ...(preset.filament_overrides || {}),
  };

  let flushMatrix = preset.flush_volumes_matrix || manifest.flush_volumes_matrix || null;
  if (!flushMatrix && (preset.flush_preset || manifest.flush_preset)) {
    const key = preset.flush_preset || manifest.flush_preset;
    flushMatrix = baseProfile.flush_presets?.[key] || null;
    if (!flushMatrix) throw new Error(`Unknown flush_preset "${key}".`);
  }

  const finalOut = opts.out
    ? path.resolve(opts.out)
    : path.resolve(manifestDir, preset.output || manifest.output);

  console.log(`Building "${presetName}" (bambu-sliced) -> ${path.relative(REPO_ROOT, finalOut)}`);

  // 1. Export transient STLs with OpenSCAD
  const stlPaths = [];
  for (const part of parts) {
    const mergedParams = {
      ...(manifest.base_params || {}),
      ...(preset.params || {}),
      ...(part.params || {}),
      ...opts.setParams,
    };
    const stlPath = path.join(tmpDir, `${part.name}.stl`);
    exportOpenScad(scadPath, mergedParams, stlPath, tmpDir, part.name);
    stlPaths.push(stlPath);
  }

  // 2. Copy system profiles to space-free scratch dir
  const datadir = path.join(tmpDir, "datadir");
  fs.mkdirSync(datadir, { recursive: true });
  const machineDst = path.join(tmpDir, "machine.json");
  const processDst = path.join(tmpDir, "process.json");
  const filamentDst = path.join(tmpDir, "filament.json");
  copySystemProfile(profilesRoot, "machine", printerId, machineDst);
  copySystemProfile(profilesRoot, "process", processId, processDst);
  copySystemProfile(profilesRoot, "filament", defaultFilamentId, filamentDst);

  // 3. Assemble with identical system filament JSONs (avoids 0xC0000005 CLI crash)
  const filamentList = Array(numFilaments).fill(filamentDst).join(";");
  const filamentIds = Array.from({ length: numFilaments }, (_, i) => String(i + 1)).join(",");
  runChecked(
    bambuBin,
    [
      "--debug",
      "3",
      "--datadir",
      datadir,
      "--outputdir",
      tmpDir,
      "--load-settings",
      `${machineDst};${processDst}`,
      "--load-filaments",
      filamentList,
      "--load-filament-ids",
      filamentIds,
      "--assemble",
      "--arrange",
      "1",
      "--slice",
      "0",
      "--export-3mf",
      "assembled.3mf",
      ...stlPaths,
    ],
    "Bambu Studio CLI (--assemble)"
  );

  // 4. Patch assembled.3mf -> ready.3mf
  const assembledPath = path.join(tmpDir, "assembled.3mf");
  const zipEntries = readZip(fs.readFileSync(assembledPath));
  const cfg = JSON.parse(zipEntries.get("Metadata/project_settings.config").toString("utf8"));

  // Expand 1-element per-filament arrays to numFilaments
  for (const [k, v] of Object.entries(cfg)) {
    if (!Array.isArray(v) || v.length !== 1) continue;
    if (NEVER_EXPAND_KEYS.has(k)) continue;
    if (k.startsWith("filament_") || KNOWN_PER_FILAMENT_KEYS.has(k)) {
      cfg[k] = Array(numFilaments).fill(v[0]);
    }
  }

  // Keep valid infill patterns
  cfg.sparse_infill_pattern = "gyroid";
  cfg.internal_solid_infill_pattern = "zig-zag";

  // Apply process overrides (adapting scalar/array shapes for single- and multi-extruder printers)
  for (const [k, v] of Object.entries(processOverrides)) {
    cfg[k] = adaptOverrideValue(cfg[k], v);
  }

  // Apply filament overrides (adapting to numFilaments when existing field is an array)
  for (const [k, v] of Object.entries(filamentOverrides)) {
    cfg[k] = adaptOverrideValue(cfg[k], v, numFilaments);
  }

  // Apply colors, filament settings IDs, and flush matrices
  const colours = preset.colours || manifest.colours;
  if (Array.isArray(colours) && colours.length === numFilaments) {
    cfg.filament_colour = colours;
    cfg.default_filament_colour = colours;
  }
  const filamentSettingsIds = preset.filament_settings_id || manifest.filament_settings_id;
  if (Array.isArray(filamentSettingsIds) && filamentSettingsIds.length === numFilaments) {
    cfg.filament_settings_id = filamentSettingsIds;
  }
  if (flushMatrix) {
    cfg.flush_volumes_matrix = flushMatrix;
  }
  cfg.flush_volumes_vector = Array(numFilaments * 2).fill("140");

  const procKeys = Object.keys(processOverrides).sort();
  const filaKeys = Object.keys(filamentOverrides).sort();
  cfg.different_settings_to_system = [
    procKeys.join(";"),
    "",
    filaKeys.join(";"),
    ...Array(Math.max(0, numFilaments - 1)).fill(""),
  ];

  const pauseLayers = preset.pause_layers || manifest.pause_layers || [];
  if (Array.isArray(pauseLayers) && pauseLayers.length > 0) {
    if (!cfg.machine_pause_gcode) {
      cfg.machine_pause_gcode = "M400 U1";
    }
    const pauseXml = buildCustomGcodePerLayerXml(pauseLayers, numFilaments);
    zipEntries.set("Metadata/custom_gcode_per_layer.xml", Buffer.from(pauseXml, "utf8"));
  }

  zipEntries.set(
    "Metadata/project_settings.config",
    Buffer.from(JSON.stringify(cfg, null, 4), "utf8")
  );

  if (zipEntries.has("Metadata/model_settings.config")) {
    const modelXml = zipEntries.get("Metadata/model_settings.config").toString("utf8");
    const patchedXml = patchModelSettings(modelXml, preset.assembly_name, parts);
    zipEntries.set("Metadata/model_settings.config", Buffer.from(patchedXml, "utf8"));
  }

  // Drop stale slice outputs from the assembly pass
  zipEntries.delete("Metadata/plate_1.gcode");
  zipEntries.delete("Metadata/plate_1.gcode.md5");
  zipEntries.delete("Metadata/slice_info.config");

  const readyPath = path.join(tmpDir, "ready.3mf");
  fs.writeFileSync(readyPath, writeZip(zipEntries));

  // 5. Re-slice patched ready.3mf -> output.3mf
  runChecked(
    bambuBin,
    [
      "--debug",
      "3",
      "--datadir",
      datadir,
      "--outputdir",
      tmpDir,
      "--slice",
      "0",
      "--export-3mf",
      "output.3mf",
      readyPath,
    ],
    "Bambu Studio CLI (--slice)"
  );

  const slicedPath = path.join(tmpDir, "output.3mf");
  fs.mkdirSync(path.dirname(finalOut), { recursive: true });

  // 6. Optional aux picture injection
  const auxPics = preset.aux_pictures || [];
  if (auxPics.length > 0) {
    const outZip = readZip(fs.readFileSync(slicedPath));
    for (const picRel of auxPics) {
      const picAbs = path.resolve(manifestDir, picRel);
      const entryName = `Auxiliaries/Model Pictures/${path.basename(picAbs)}`;
      outZip.set(entryName, fs.readFileSync(picAbs));
    }
    fs.writeFileSync(finalOut, writeZip(outZip));
  } else {
    fs.copyFileSync(slicedPath, finalOut);
  }

  const pauses = printSliceSummary(finalOut);
  if (Array.isArray(pauseLayers) && pauseLayers.length > 0) {
    if (pauses.length < pauseLayers.length) {
      throw new Error(
        `Expected ${pauseLayers.length} M400 U1 pause(s) in Metadata/plate_1.gcode, found ${pauses.length} (${pauses.join(", ")}).`
      );
    }
  }
  if (!opts.skipVerify) {
    runVerify(finalOut);
  }
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (!opts.manifestPath) {
    usage();
    process.exit(2);
  }

  const manifestAbs = path.resolve(opts.manifestPath);
  const manifestDir = path.dirname(manifestAbs);
  const manifest = readJson(manifestAbs);
  const presets = manifest.presets || {};

  if (opts.list) {
    console.log(`Presets in ${path.relative(REPO_ROOT, manifestAbs)}:`);
    for (const [name, p] of Object.entries(presets)) {
      const marker = name === manifest.default_preset ? " (default)" : "";
      const mode = p.mode || manifest.mode;
      const out = p.output || "(multi-part)";
      console.log(`  - ${name}${marker} [${mode}] -> ${out}`);
    }
    process.exit(0);
  }

  const presetName = opts.preset || manifest.default_preset;
  const preset = presets[presetName];
  if (!preset) {
    throw new Error(
      `Preset "${presetName}" not found. Available: ${Object.keys(presets).join(", ")}`
    );
  }

  const mode = preset.mode || manifest.mode;
  const tmpDir = createSpaceFreeTempDir();
  try {
    if (mode === "openscad-3mf") {
      buildOpenScad3mf(manifest, manifestDir, preset, presetName, opts, tmpDir);
    } else if (mode === "bambu-sliced") {
      buildBambuSliced(manifest, manifestDir, preset, presetName, opts, tmpDir);
    } else {
      throw new Error(`Unsupported build mode "${mode}".`);
    }
  } finally {
    if (opts.keepTmp) {
      console.log(`Kept temp dir: ${tmpDir}`);
    } else {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  }
}

try {
  main();
} catch (err) {
  console.error(`ERROR: ${err.message}`);
  process.exit(1);
}
