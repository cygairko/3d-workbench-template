#!/usr/bin/env node
// Zero-dependency JS (Bun or Node.js >= 18) local environment & workspace configuration validator.
// Zero external dependencies. Supports human-readable output and --json.

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { LOCAL_CONFIG_PATH, REPO_ROOT, resolveToolchain } from "../../../../shared/scripts/env.mjs";

const JSON_MODE = process.argv.includes("--json");

function runCmd(cmd, args) {
  const res = spawnSync(cmd, args, { encoding: "utf8" });
  return {
    ok: !res.error && res.status === 0,
    status: res.status,
    stdout: (res.stdout || "").trim(),
    stderr: (res.stderr || "").trim(),
    error: res.error ? res.error.message : null,
  };
}

function checkRuntime() {
  if (process.versions.bun) {
    const version = process.versions.bun;
    const major = Number(version.split(".")[0]);
    if (major >= 1) {
      return {
        name: "JS Runtime",
        runtime: "bun",
        required: true,
        status: "PASS",
        version,
        detail: `Bun v${version} (Node.js >= 18 also supported)`,
      };
    }
    return {
      name: "JS Runtime",
      runtime: "bun",
      required: true,
      status: "FAIL",
      version,
      detail: `Bun v${version} is too old. Install Bun 1.0+ or Node.js 18+.`,
    };
  }

  const version = process.versions.node;
  const major = Number(version.split(".")[0]);
  if (major >= 18) {
    return {
      name: "JS Runtime",
      runtime: "node",
      required: true,
      status: "PASS",
      version,
      detail: `Node.js v${version} (>= 18 required; Bun also supported)`,
    };
  }
  return {
    name: "JS Runtime",
    runtime: "node",
    required: true,
    status: "FAIL",
    version,
    detail: `Node.js v${version} is too old. Install Bun (recommended) or Node.js 18+.`,
  };
}

function checkGit() {
  const r = runCmd("git", ["--version"]);
  if (r.ok) {
    return { name: "Git", required: false, status: "PASS", version: r.stdout, detail: r.stdout };
  }
  return {
    name: "Git",
    required: false,
    status: "WARN",
    version: null,
    detail: "git not found on PATH. Optional for local builds, recommended for version control.",
  };
}

function checkGitLfs() {
  const r = runCmd("git", ["lfs", "version"]);
  if (r.ok) {
    return { name: "Git LFS", required: false, status: "PASS", version: r.stdout, detail: r.stdout };
  }
  return {
    name: "Git LFS",
    required: false,
    status: "WARN",
    version: null,
    detail: "git-lfs not found. Install it before committing finalized *.3mf exports (.gitattributes uses LFS).",
  };
}

function checkOpenScad(toolchain) {
  const bin = toolchain.openscadBin;
  if (!bin || !fs.existsSync(bin)) {
    return {
      name: "OpenSCAD",
      required: true,
      status: "FAIL",
      path: bin,
      source: toolchain.openscadSource,
      version: null,
      manifold: false,
      textmetrics: false,
      detail:
        "OpenSCAD not found. Install a recent OpenSCAD Development Snapshot / RC (2025+ with Manifold) " +
        "or set openscadBin in shared/local-config.json / OPENSCAD_BIN env var.",
    };
  }

  const verRes = runCmd(bin, ["--version"]);
  const rawVer = [verRes.stdout, verRes.stderr].filter(Boolean).join(" ").trim() || "unknown version";

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "scad-check-"));
  let manifold = false;
  let textmetrics = false;
  let dryRunErr = null;
  try {
    const scadFile = path.join(tmpDir, "check.scad");
    const out3mf = path.join(tmpDir, "check.3mf");
    fs.writeFileSync(
      scadFile,
      'cube([1, 1, 1]);\ntm = textmetrics("A");\necho(str("TM_OK=", !is_undef(tm)));\n',
      "utf8"
    );
    const run = runCmd(bin, ["--backend=Manifold", "-o", out3mf, scadFile]);
    const combined = [run.stdout, run.stderr].join("\n");
    if (run.ok && fs.existsSync(out3mf) && fs.statSync(out3mf).size > 0) {
      manifold = true;
    } else {
      dryRunErr = combined.trim() || run.error || `exit ${run.status}`;
    }
    textmetrics = /TM_OK=true/i.test(combined);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  if (!manifold) {
    return {
      name: "OpenSCAD",
      required: true,
      status: "FAIL",
      path: bin,
      source: toolchain.openscadSource,
      version: rawVer,
      manifold: false,
      textmetrics,
      detail:
        `${rawVer} failed --backend=Manifold dry-run. OpenSCAD 2021.01 lacks Manifold; ` +
        `install a recent Development Snapshot / RC from openscad.org. (${dryRunErr})`,
    };
  }

  const status = textmetrics ? "PASS" : "WARN";
  const detail = textmetrics
    ? `${rawVer} (${bin}, source=${toolchain.openscadSource}) | Manifold=OK | textmetrics()=OK`
    : `${rawVer} (${bin}, source=${toolchain.openscadSource}) | Manifold=OK | textmetrics()=unavailable (fallback will be used)`;

  return {
    name: "OpenSCAD",
    required: true,
    status,
    path: bin,
    source: toolchain.openscadSource,
    version: rawVer,
    manifold: true,
    textmetrics,
    detail,
  };
}

function listMatchingJsonIds(dir, filterFn) {
  if (!dir || !fs.existsSync(dir)) return [];
  try {
    return fs
      .readdirSync(dir)
      .filter((f) => f.toLowerCase().endsWith(".json") && filterFn(f))
      .map((f) => f.slice(0, -5))
      .sort();
  } catch {
    return [];
  }
}

function checkBambuStudio(toolchain) {
  const bin = toolchain.bambuStudioBin;
  const profilesRoot = toolchain.bambuProfilesRoot;
  const hasBin = Boolean(bin && fs.existsSync(bin));
  const hasProfiles = Boolean(profilesRoot && fs.existsSync(profilesRoot));

  if (!hasBin) {
    return {
      name: "Bambu Studio",
      required: false,
      status: "WARN",
      path: bin,
      source: toolchain.bambuStudioSource,
      profilesRoot: hasProfiles ? profilesRoot : null,
      profilesSource: toolchain.bambuProfilesSource,
      availableMachines: [],
      availableProcesses: [],
      availableFilaments: [],
      detail:
        "Bambu Studio not found (optional). OpenSCAD-only exports (openscad-3mf) work without it. " +
        "Set bambuStudioBin in shared/local-config.json if installed in a custom path.",
    };
  }

  const machines = hasProfiles
    ? listMatchingJsonIds(
        path.join(profilesRoot, "machine"),
        (f) => /\d\.\d nozzle\.json$/i.test(f) && !/template/i.test(f)
      )
    : [];
  const processes = hasProfiles
    ? listMatchingJsonIds(path.join(profilesRoot, "process"), (f) => /^0\.20mm/i.test(f))
    : [];
  const filaments = hasProfiles
    ? listMatchingJsonIds(path.join(profilesRoot, "filament"), (f) => /^Bambu PLA Basic/i.test(f))
    : [];

  if (!hasProfiles) {
    return {
      name: "Bambu Studio",
      required: false,
      status: "WARN",
      path: bin,
      source: toolchain.bambuStudioSource,
      profilesRoot,
      profilesSource: toolchain.bambuProfilesSource,
      availableMachines: [],
      availableProcesses: [],
      availableFilaments: [],
      detail:
        `Found binary at ${bin}, but profiles directory (resources/profiles/BBL) was not found. ` +
        `Set bambuProfilesRoot in shared/local-config.json.`,
    };
  }

  return {
    name: "Bambu Studio",
    required: false,
    status: "PASS",
    path: bin,
    source: toolchain.bambuStudioSource,
    profilesRoot,
    profilesSource: toolchain.bambuProfilesSource,
    availableMachines: machines,
    availableProcesses: processes,
    availableFilaments: filaments,
    detail:
      `Found (${bin}, source=${toolchain.bambuStudioSource}) | ` +
      `profiles=${profilesRoot} (${machines.length} machine nozzle profile(s))`,
  };
}

function checkWorkspaceConfig(toolchain, bambuCheck) {
  const issues = [];
  const agentsPath = path.join(REPO_ROOT, "AGENTS.md");
  const agentsUnconfigured =
    fs.existsSync(agentsPath) &&
    fs.readFileSync(agentsPath, "utf8").includes("<!-- WORKSPACE_SETUP_UNCONFIGURED -->");

  if (!toolchain.localConfigExists) {
    issues.push("shared/local-config.json has not been created yet");
  }
  if (agentsUnconfigured) {
    issues.push("AGENTS.md still contains <!-- WORKSPACE_SETUP_UNCONFIGURED -->");
  }

  const profileFiles = ["fine-text.json", "structural.json"];
  const profilesStatus = [];
  for (const file of profileFiles) {
    const p = path.join(REPO_ROOT, "shared", "profiles", file);
    if (!fs.existsSync(p)) {
      profilesStatus.push({ file, exists: false, templateDefault: false, missingIds: [] });
      issues.push(`shared/profiles/${file} is missing`);
      continue;
    }
    const data = JSON.parse(fs.readFileSync(p, "utf8").replace(/^\uFEFF/, ""));
    const templateDefault = Boolean(data._template_note);
    if (templateDefault) {
      issues.push(`shared/profiles/${file} still uses template defaults (_template_note present)`);
    }
    const missingIds = [];
    if (bambuCheck.profilesRoot) {
      const mapping = [
        ["machine", data.printer_settings_id],
        ["process", data.print_settings_id],
        ["filament", data.filament_settings_id_default],
      ];
      for (const [cat, id] of mapping) {
        if (!id) continue;
        const target = path.join(bambuCheck.profilesRoot, cat, `${id}.json`);
        if (!fs.existsSync(target)) missingIds.push(`${cat}/${id}.json`);
      }
      if (missingIds.length > 0) {
        issues.push(`shared/profiles/${file} references missing Bambu profile(s): ${missingIds.join(", ")}`);
      }
    }
    profilesStatus.push({
      file,
      exists: true,
      templateDefault,
      printerSettingsId: data.printer_settings_id || null,
      printSettingsId: data.print_settings_id || null,
      filamentSettingsIdDefault: data.filament_settings_id_default || null,
      missingIds,
    });
  }

  return {
    name: "Workspace Config",
    required: false,
    status: issues.length === 0 ? "PASS" : "WARN",
    localConfigPath: LOCAL_CONFIG_PATH,
    localConfigExists: toolchain.localConfigExists,
    agentsUnconfigured,
    profiles: profilesStatus,
    issues,
    detail:
      issues.length === 0
        ? "Workspace is configured and all referenced profiles exist."
        : issues.join("; "),
  };
}

function checkFilaments() {
  const filPath = path.join(REPO_ROOT, "shared", "my-filaments.json");
  if (!fs.existsSync(filPath)) {
    return {
      name: "Filament Inventory",
      required: false,
      status: "WARN",
      path: filPath,
      exists: false,
      isStarterDefault: false,
      spoolEntries: 0,
      totalSpools: 0,
      issues: ["shared/my-filaments.json is missing"],
      detail: "shared/my-filaments.json is missing. Create it using the filament-inventory skill.",
    };
  }

  let data;
  try {
    data = JSON.parse(fs.readFileSync(filPath, "utf8").replace(/^\uFEFF/, ""));
  } catch (err) {
    return {
      name: "Filament Inventory",
      required: false,
      status: "WARN",
      path: filPath,
      exists: true,
      isStarterDefault: false,
      spoolEntries: 0,
      totalSpools: 0,
      issues: [`invalid JSON: ${err.message}`],
      detail: `shared/my-filaments.json failed to parse: ${err.message}`,
    };
  }

  const issues = [];
  const hexRe = /^#[0-9A-Fa-f]{6}$/;
  const isStarterDefault =
    data.updated === "YYYY-MM-DD" || /starter inventory/i.test(String(data.source || ""));
  if (!Array.isArray(data.spools)) {
    issues.push("spools must be an array");
    return {
      name: "Filament Inventory",
      required: false,
      status: "WARN",
      path: filPath,
      exists: true,
      isStarterDefault,
      spoolEntries: 0,
      totalSpools: 0,
      issues,
      detail: "shared/my-filaments.json is invalid: spools must be an array.",
    };
  }

  let sumSpools = 0;
  let badHex = 0;
  for (const s of data.spools) {
    if (s && Number.isInteger(s.spools)) sumSpools += s.spools;
    if (!s || typeof s.hex !== "string" || !hexRe.test(s.hex.trim())) badHex++;
  }
  if (data.total_spools !== sumSpools) {
    issues.push(`total_spools (${data.total_spools}) != sum of spools (${sumSpools})`);
  }
  if (badHex > 0) {
    issues.push(`${badHex} entry(ies) have invalid hex color`);
  }
  if (isStarterDefault) {
    issues.push("still using starter placeholder inventory");
  }

  const status = issues.length === 0 ? "PASS" : "WARN";
  const detail =
    issues.length === 0
      ? `${data.spools.length} entry(ies), ${sumSpools} total spool(s) (updated=${data.updated})`
      : `${data.spools.length} entry(ies), ${sumSpools} spool(s) — ${issues.join("; ")}`;

  return {
    name: "Filament Inventory",
    required: false,
    status,
    path: filPath,
    exists: true,
    isStarterDefault,
    spoolEntries: data.spools.length,
    totalSpools: sumSpools,
    issues,
    detail,
  };
}

function main() {
  const toolchain = resolveToolchain();
  const runtimeCheck = checkRuntime();
  const gitCheck = checkGit();
  const lfsCheck = checkGitLfs();
  const openscadCheck = checkOpenScad(toolchain);
  const bambuCheck = checkBambuStudio(toolchain);
  const configCheck = checkWorkspaceConfig(toolchain, bambuCheck);
  const filamentsCheck = checkFilaments();

  const checks = [runtimeCheck, gitCheck, lfsCheck, openscadCheck, bambuCheck, configCheck, filamentsCheck];
  const hasRequiredFailure = checks.some((c) => c.required && c.status === "FAIL");

  const report = {
    platform: process.platform,
    arch: process.arch,
    runtime: runtimeCheck.runtime,
    repoRoot: REPO_ROOT,
    ok: !hasRequiredFailure,
    checks,
  };

  if (JSON_MODE) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(`Environment Check — ${process.platform} (${process.arch})`);
    console.log(`Repo: ${REPO_ROOT}`);
    console.log("");
    for (const c of checks) {
      const reqTag = c.required ? "required" : "optional";
      console.log(`[${c.status}] ${c.name} (${reqTag})`);
      console.log(`       ${c.detail}`);
    }
    if (bambuCheck.availableMachines.length > 0) {
      console.log("");
      console.log(`Detected Bambu Studio machine profiles (${bambuCheck.availableMachines.length}):`);
      const preview = bambuCheck.availableMachines.slice(0, 12);
      for (const m of preview) console.log(`  - ${m}`);
      if (bambuCheck.availableMachines.length > preview.length) {
        console.log(`  ... and ${bambuCheck.availableMachines.length - preview.length} more (use --json for full list)`);
      }
    }
    console.log("");
    if (hasRequiredFailure) {
      console.log("Result: FAIL — fix required checks above or run the workspace-setup skill.");
    } else {
      console.log("Result: PASS — required toolchain is ready.");
      if (configCheck.issues.length > 0 || filamentsCheck.status !== "PASS") {
        console.log("Next step: run the workspace-setup skill (or ask your AI agent to set up the workspace).");
      }
    }
  }

  process.exit(hasRequiredFailure ? 1 : 0);
}

main();
