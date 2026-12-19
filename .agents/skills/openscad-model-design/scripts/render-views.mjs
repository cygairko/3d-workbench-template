#!/usr/bin/env node
// Zero-dependency JS (Bun or Node.js >= 18) multi-view OpenSCAD PNG renderer.
// Uses UTF-8 JSON preset files (-p / -P) to avoid shell/PowerShell quoting issues.
//
// Usage:
//   bun .agents/skills/openscad-model-design/scripts/render-views.mjs <model.scad> <views.json>  (or node)
//
// views.json schema (array of view objects, or { "views": [...] }):
// [
//   {
//     "name": "hero",
//     "out": "exports/cover.png",          // resolved relative to views.json dir
//     "imgsize": [1400, 1000],             // optional, default [1200, 800]
//     "camera": [0, 0, 0, 62, 0, 32, 0],   // optional OpenSCAD --camera values (tx,ty,tz,rx,ry,rz,dist)
//     "projection": "p",                   // optional: "p" (perspective) or "o" (ortho)
//     "colorscheme": "Tomorrow Night",     // optional OpenSCAD colorscheme
//     "autocenter": true,                  // optional, default true
//     "viewall": true,                     // optional, default true
//     "params": { "part_to_export": "assembly" }
//   }
// ]

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { resolveToolchain } from "../../../../shared/scripts/env.mjs";

const RUNTIME = process.versions.bun ? "bun" : "node";
const { openscadBin } = resolveToolchain();

function toScadPresetValue(v) {
  if (typeof v === "boolean") return v ? "true" : "false";
  if (typeof v === "string") return v;
  if (Array.isArray(v)) return JSON.stringify(v);
  return String(v);
}

function main() {
  const [scadArg, viewsArg] = process.argv.slice(2);
  if (!scadArg || !viewsArg) {
    console.error(`Usage: ${RUNTIME} render-views.mjs <model.scad> <views.json>`);
    process.exit(2);
  }

  if (!openscadBin || !fs.existsSync(openscadBin)) {
    throw new Error(
      `OpenSCAD executable not found (checked: ${openscadBin || "auto-detect"}).\n` +
        `Run "${RUNTIME} .agents/skills/workspace-setup/scripts/check-env.mjs" or configure shared/local-config.json.`
    );
  }

  const scadPath = path.resolve(scadArg);
  const viewsPath = path.resolve(viewsArg);
  const viewsDir = path.dirname(viewsPath);
  const raw = JSON.parse(fs.readFileSync(viewsPath, "utf8").replace(/^\uFEFF/, ""));
  const views = Array.isArray(raw) ? raw : raw.views;
  if (!Array.isArray(views) || views.length === 0) {
    throw new Error("views.json must contain a non-empty array of view objects.");
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "scad-views-"));
  try {
    let echoedHeader = false;
    for (const v of views) {
      if (!v.name || !v.out) {
        throw new Error(`Each view requires "name" and "out". Invalid entry: ${JSON.stringify(v)}`);
      }
      const outPath = path.resolve(viewsDir, v.out);
      fs.mkdirSync(path.dirname(outPath), { recursive: true });

      const args = ["--backend=Manifold"];
      if (v.params && Object.keys(v.params).length > 0) {
        const paramSet = {};
        for (const [k, val] of Object.entries(v.params)) {
          paramSet[k] = toScadPresetValue(val);
        }
        const presetFile = path.join(tmpDir, `${v.name}-presets.json`);
        fs.writeFileSync(
          presetFile,
          JSON.stringify({ fileFormatVersion: "1", parameterSets: { view: paramSet } }, null, 2) + "\n",
          "utf8"
        );
        args.push("-p", presetFile, "-P", "view");
      }

      const [w, h] = Array.isArray(v.imgsize) ? v.imgsize : [1200, 800];
      args.push(`--imgsize=${w},${h}`);

      if (v.projection) args.push(`--projection=${v.projection}`);
      if (v.colorscheme) args.push(`--colorscheme=${v.colorscheme}`);
      if (v.camera) {
        const camStr = Array.isArray(v.camera) ? v.camera.join(",") : String(v.camera);
        args.push(`--camera=${camStr}`);
      }
      if (v.autocenter !== false) args.push("--autocenter");
      if (v.viewall !== false) args.push("--viewall");

      args.push("-o", outPath, scadPath);

      const res = spawnSync(openscadBin, args, { encoding: "utf8" });
      if (res.error) throw new Error(`Failed to launch OpenSCAD: ${res.error.message}`);

      const stderr = res.stderr || "";
      const echoLines = stderr
        .split(/\r?\n/)
        .filter((l) => l.startsWith("ECHO:") || l.startsWith("WARNING:") || l.startsWith("ERROR:"));
      if (!echoedHeader && echoLines.length > 0) {
        console.log(`[${v.name}] OpenSCAD messages:`);
        for (const line of echoLines) console.log(`  ${line}`);
        echoedHeader = true;
      } else {
        const warningsErrors = echoLines.filter((l) => !l.startsWith("ECHO:"));
        if (warningsErrors.length > 0) {
          console.log(`[${v.name}] Warnings/Errors:`);
          for (const line of warningsErrors) console.log(`  ${line}`);
        }
      }

      if (res.status !== 0) {
        throw new Error(`OpenSCAD failed for view "${v.name}" (exit ${res.status}):\n${stderr}`);
      }

      const bytes = fs.statSync(outPath).size;
      console.log(`Rendered ${v.name}: ${outPath} (${w}x${h}, ${(bytes / 1024).toFixed(1)} KB)`);
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

try {
  main();
} catch (err) {
  console.error(`ERROR: ${err.message}`);
  process.exit(1);
}
