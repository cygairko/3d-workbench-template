#!/usr/bin/env node
// Zero-dependency cross-platform toolchain & local-config resolver.
// Resolution priority for each tool path:
//   1. Environment variable (OPENSCAD_BIN, BAMBU_STUDIO_BIN, BAMBU_PROFILES_ROOT)
//   2. Local gitignored config file: shared/local-config.json
//   3. OS-aware auto-detection (standard install paths + PATH)

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const REPO_ROOT = path.resolve(__dirname, "..", "..");
export const LOCAL_CONFIG_PATH = path.join(REPO_ROOT, "shared", "local-config.json");

function isExistingFile(p) {
  if (!p || typeof p !== "string") return false;
  try {
    return fs.statSync(p).isFile();
  } catch {
    return false;
  }
}

function isExistingDir(p) {
  if (!p || typeof p !== "string") return false;
  try {
    return fs.statSync(p).isDirectory();
  } catch {
    return false;
  }
}

export function findInPath(names) {
  const pathEnv = process.env.PATH || "";
  const sep = process.platform === "win32" ? ";" : ":";
  const dirs = pathEnv.split(sep).filter(Boolean);
  for (const dir of dirs) {
    for (const name of names) {
      const candidate = path.join(dir, name);
      if (isExistingFile(candidate)) return candidate;
    }
  }
  return null;
}

export function readLocalConfig() {
  if (!isExistingFile(LOCAL_CONFIG_PATH)) return {};
  try {
    const raw = fs.readFileSync(LOCAL_CONFIG_PATH, "utf8").replace(/^\uFEFF/, "");
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function writeLocalConfig(cfg) {
  fs.mkdirSync(path.dirname(LOCAL_CONFIG_PATH), { recursive: true });
  fs.writeFileSync(LOCAL_CONFIG_PATH, JSON.stringify(cfg, null, 2) + "\n", "utf8");
}

function firstExisting(candidates, checkFn = isExistingFile) {
  for (const c of candidates) {
    if (c && checkFn(c)) return c;
  }
  return null;
}

function detectOpenScadCandidates() {
  if (process.platform === "win32") {
    const localAppData = process.env.LOCALAPPDATA || "";
    const programFiles = process.env.ProgramFiles || "C:\\Program Files";
    const programFilesX86 = process.env["ProgramFiles(x86)"] || "C:\\Program Files (x86)";
    return [
      path.join(programFiles, "OpenSCAD", "openscad.com"),
      path.join(programFiles, "OpenSCAD", "openscad.exe"),
      path.join(programFiles, "OpenSCAD (Nightly)", "openscad.com"),
      path.join(programFiles, "OpenSCAD (Nightly)", "openscad.exe"),
      localAppData ? path.join(localAppData, "Programs", "OpenSCAD", "openscad.com") : null,
      localAppData ? path.join(localAppData, "Programs", "OpenSCAD", "openscad.exe") : null,
      path.join(programFilesX86, "OpenSCAD", "openscad.com"),
      path.join(programFilesX86, "OpenSCAD", "openscad.exe"),
      findInPath(["openscad.com", "openscad.exe"]),
    ];
  }
  if (process.platform === "darwin") {
    return [
      "/Applications/OpenSCAD.app/Contents/MacOS/OpenSCAD",
      "/Applications/OpenSCAD-Snapshot.app/Contents/MacOS/OpenSCAD",
      "/opt/homebrew/bin/openscad",
      "/usr/local/bin/openscad",
      findInPath(["openscad", "openscad-nightly"]),
    ];
  }
  return [
    findInPath(["openscad-nightly", "openscad"]),
    "/usr/bin/openscad",
    "/usr/local/bin/openscad",
  ];
}

function detectBambuStudioCandidates() {
  if (process.platform === "win32") {
    const programFiles = process.env.ProgramFiles || "C:\\Program Files";
    return [
      path.join(programFiles, "Bambu Studio", "bambu-studio.exe"),
      findInPath(["bambu-studio.exe"]),
    ];
  }
  if (process.platform === "darwin") {
    return [
      "/Applications/BambuStudio.app/Contents/MacOS/BambuStudio",
      findInPath(["BambuStudio", "bambu-studio"]),
    ];
  }
  return [
    findInPath(["bambu-studio", "BambuStudio"]),
    "/usr/bin/bambu-studio",
  ];
}

function detectBambuProfilesCandidates(bambuStudioBin) {
  const derived = [];
  if (bambuStudioBin) {
    if (process.platform === "darwin") {
      derived.push(path.resolve(path.dirname(bambuStudioBin), "..", "Resources", "profiles", "BBL"));
    } else {
      derived.push(path.join(path.dirname(bambuStudioBin), "resources", "profiles", "BBL"));
    }
  }
  if (process.platform === "win32") {
    const programFiles = process.env.ProgramFiles || "C:\\Program Files";
    return [
      ...derived,
      path.join(programFiles, "Bambu Studio", "resources", "profiles", "BBL"),
    ];
  }
  if (process.platform === "darwin") {
    return [
      ...derived,
      "/Applications/BambuStudio.app/Contents/Resources/profiles/BBL",
    ];
  }
  return [
    ...derived,
    "/usr/share/BambuStudio/resources/profiles/BBL",
    path.join(os.homedir(), ".config", "BambuStudio", "system", "BBL"),
  ];
}

function resolveItem({ envVar, configKey, localConfig, candidates, checkFn }) {
  const envVal = process.env[envVar];
  if (envVal && envVal.trim()) {
    return { value: envVal.trim(), source: `env:${envVar}` };
  }
  const cfgVal = localConfig[configKey];
  if (cfgVal && typeof cfgVal === "string" && cfgVal.trim()) {
    return { value: cfgVal.trim(), source: "shared/local-config.json" };
  }
  const detected = firstExisting(candidates(), checkFn);
  if (detected) {
    return { value: detected, source: "auto-detected" };
  }
  return { value: null, source: "not-found" };
}

export function resolveToolchain() {
  const localConfig = readLocalConfig();

  const openscad = resolveItem({
    envVar: "OPENSCAD_BIN",
    configKey: "openscadBin",
    localConfig,
    candidates: detectOpenScadCandidates,
    checkFn: isExistingFile,
  });

  const bambuStudio = resolveItem({
    envVar: "BAMBU_STUDIO_BIN",
    configKey: "bambuStudioBin",
    localConfig,
    candidates: detectBambuStudioCandidates,
    checkFn: isExistingFile,
  });

  const bambuProfiles = resolveItem({
    envVar: "BAMBU_PROFILES_ROOT",
    configKey: "bambuProfilesRoot",
    localConfig,
    candidates: () => detectBambuProfilesCandidates(bambuStudio.value),
    checkFn: isExistingDir,
  });

  return {
    openscadBin: openscad.value,
    openscadSource: openscad.source,
    bambuStudioBin: bambuStudio.value,
    bambuStudioSource: bambuStudio.source,
    bambuProfilesRoot: bambuProfiles.value,
    bambuProfilesSource: bambuProfiles.source,
    localConfig,
    localConfigExists: isExistingFile(LOCAL_CONFIG_PATH),
  };
}
