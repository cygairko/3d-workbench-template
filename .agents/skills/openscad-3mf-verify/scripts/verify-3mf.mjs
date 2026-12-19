#!/usr/bin/env node
// Zero-dependency JS (Bun or Node.js >= 18) .3mf mesh topology & color verifier.
// Parses ZIP EOCD + Central Directory (store=0, deflate=8), extracts
// 3D/3dmodel.model and 3D/Objects/*.model, checks watertightness per mesh object.

import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const RUNTIME = process.versions.bun ? "bun" : "node";

function readZipEntries(buf) {
  // Locate End of Central Directory (0x06054b50) searching backwards
  const minEocdSize = 22;
  const maxComment = 65535;
  const searchStart = Math.max(0, buf.length - (minEocdSize + maxComment));
  let eocdOffset = -1;
  for (let i = buf.length - minEocdSize; i >= searchStart; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) {
    throw new Error("Invalid ZIP/3MF: EOCD record not found.");
  }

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

  const entries = new Map();
  let ptr = cdOffset;
  for (let i = 0; i < totalEntries; i++) {
    if (buf.readUInt32LE(ptr) !== 0x02014b50) {
      throw new Error(`Invalid Central Directory header at offset ${ptr}.`);
    }
    const method = buf.readUInt16LE(ptr + 10);
    let compSize = buf.readUInt32LE(ptr + 20);
    let uncompSize = buf.readUInt32LE(ptr + 24);
    const nameLen = buf.readUInt16LE(ptr + 28);
    const extraLen = buf.readUInt16LE(ptr + 30);
    const commentLen = buf.readUInt16LE(ptr + 32);
    let localHeaderOffset = buf.readUInt32LE(ptr + 42);
    const name = buf.toString("utf8", ptr + 46, ptr + 46 + nameLen);

    if (
      uncompSize === 0xffffffff ||
      compSize === 0xffffffff ||
      localHeaderOffset === 0xffffffff
    ) {
      let extraPtr = ptr + 46 + nameLen;
      const extraEnd = extraPtr + extraLen;
      while (extraPtr + 4 <= extraEnd) {
        const tag = buf.readUInt16LE(extraPtr);
        const size = buf.readUInt16LE(extraPtr + 2);
        let fieldPtr = extraPtr + 4;
        if (tag === 0x0001) {
          if (uncompSize === 0xffffffff && fieldPtr + 8 <= extraPtr + 4 + size) {
            uncompSize = Number(buf.readBigUInt64LE(fieldPtr));
            fieldPtr += 8;
          }
          if (compSize === 0xffffffff && fieldPtr + 8 <= extraPtr + 4 + size) {
            compSize = Number(buf.readBigUInt64LE(fieldPtr));
            fieldPtr += 8;
          }
          if (
            localHeaderOffset === 0xffffffff &&
            fieldPtr + 8 <= extraPtr + 4 + size
          ) {
            localHeaderOffset = Number(buf.readBigUInt64LE(fieldPtr));
            fieldPtr += 8;
          }
          break;
        }
        extraPtr += 4 + size;
      }
    }

    entries.set(name, { method, compSize, uncompSize, localHeaderOffset });
    ptr += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}

function extractEntry(buf, entry, name) {
  const lh = entry.localHeaderOffset;
  if (buf.readUInt32LE(lh) !== 0x04034b50) {
    throw new Error(`Invalid local file header for "${name}".`);
  }
  const nameLen = buf.readUInt16LE(lh + 26);
  const extraLen = buf.readUInt16LE(lh + 28);
  const dataStart = lh + 30 + nameLen + extraLen;
  const compData = buf.subarray(dataStart, dataStart + entry.compSize);

  if (entry.method === 0) {
    return compData;
  }
  if (entry.method === 8) {
    return zlib.inflateRawSync(compData);
  }
  throw new Error(`Unsupported compression method ${entry.method} for "${name}".`);
}

function getAttr(attrText, attrName) {
  const re = new RegExp(`(?:^|\\s)${attrName}\\s*=\\s*"([^"]*)"`, "i");
  const m = attrText.match(re);
  return m ? m[1] : null;
}

function extractColors(xml) {
  const colors = new Set();
  const baseRe = /<base\b([^>]*?)\/?>/gi;
  let m;
  while ((m = baseRe.exec(xml)) !== null) {
    const c = getAttr(m[1], "displaycolor");
    if (c) colors.add(c.toUpperCase());
  }
  const mColorRe = /<m:color\b([^>]*?)\/?>/gi;
  while ((m = mColorRe.exec(xml)) !== null) {
    const c = getAttr(m[1], "color");
    if (c) colors.add(c.toUpperCase());
  }
  return [...colors];
}

function analyzeMesh(meshXml) {
  let vertexCount = 0;
  const vertexRe = /<vertex\b[^>]*?\/?>/gi;
  while (vertexRe.exec(meshXml) !== null) {
    vertexCount++;
  }

  const STRIDE = 0x4000000; // 67,108,864 -> u * STRIDE + v fits in safe float64 int
  const useNumeric = vertexCount < STRIDE;

  const undirected = new Map();
  const directed = new Map();
  let faceCount = 0;
  let degenerateFaces = 0;

  const triRe = /<triangle\b([^>]*?)\/?>/gi;
  let m;
  while ((m = triRe.exec(meshXml)) !== null) {
    const attrs = m[1];
    const v1 = Number(getAttr(attrs, "v1"));
    const v2 = Number(getAttr(attrs, "v2"));
    const v3 = Number(getAttr(attrs, "v3"));
    if (!Number.isInteger(v1) || !Number.isInteger(v2) || !Number.isInteger(v3)) {
      continue;
    }
    faceCount++;
    if (v1 === v2 || v2 === v3 || v3 === v1) {
      degenerateFaces++;
      continue;
    }
    const edges = [
      [v1, v2],
      [v2, v3],
      [v3, v1],
    ];
    for (const [a, b] of edges) {
      const dk = useNumeric ? a * STRIDE + b : `${a}:${b}`;
      directed.set(dk, (directed.get(dk) || 0) + 1);

      const lo = a < b ? a : b;
      const hi = a < b ? b : a;
      const uk = useNumeric ? lo * STRIDE + hi : `${lo}:${hi}`;
      undirected.set(uk, (undirected.get(uk) || 0) + 1);
    }
  }

  let boundaryEdges = 0;
  let nonManifoldEdges = 0;
  for (const count of undirected.values()) {
    if (count === 1) boundaryEdges++;
    else if (count > 2) nonManifoldEdges++;
  }

  let dupDirectedEdges = 0;
  for (const count of directed.values()) {
    if (count > 1) dupDirectedEdges++;
  }

  const edgeCount = undirected.size;
  return {
    V: vertexCount,
    E: edgeCount,
    F: faceCount,
    euler: vertexCount - edgeCount + faceCount,
    degenerateFaces,
    boundaryEdges,
    nonManifoldEdges,
    dupDirectedEdges,
    ok:
      faceCount > 0 &&
      degenerateFaces === 0 &&
      boundaryEdges === 0 &&
      nonManifoldEdges === 0 &&
      dupDirectedEdges === 0,
  };
}

function parseModelFile(fileName, xml) {
  const colors = extractColors(xml);
  const objects = [];
  const objRe = /<object\b([^>]*)>([\s\S]*?)<\/object>/gi;
  let m;
  while ((m = objRe.exec(xml)) !== null) {
    const attrs = m[1];
    const body = m[2];
    const meshMatch = body.match(/<mesh\b[^>]*>([\s\S]*?)<\/mesh>/i);
    if (!meshMatch) continue;
    const id = getAttr(attrs, "id") || "?";
    const name = getAttr(attrs, "name") || "";
    const stats = analyzeMesh(meshMatch[1]);
    objects.push({ file: fileName, id, name, ...stats });
  }
  return { colors, objects };
}

function main() {
  const target = process.argv[2];
  if (!target) {
    console.error(`Usage: ${RUNTIME} verify-3mf.mjs <path-to.3mf>`);
    process.exit(2);
  }

  const resolved = path.resolve(target);
  const buf = fs.readFileSync(resolved);
  const entries = readZipEntries(buf);

  const modelPaths = [...entries.keys()]
    .filter(
      (n) =>
        /^3D\/3dmodel\.model$/i.test(n) ||
        /^3D\/Objects\/[^/]+\.model$/i.test(n)
    )
    .sort();

  if (modelPaths.length === 0) {
    console.error(`ERROR: No 3D/*.model files found inside ${target}`);
    process.exit(1);
  }

  const allColors = new Set();
  const allObjects = [];
  for (const mp of modelPaths) {
    const xml = extractEntry(buf, entries.get(mp), mp).toString("utf8");
    const { colors, objects } = parseModelFile(mp, xml);
    colors.forEach((c) => allColors.add(c));
    allObjects.push(...objects);
  }

  if (allColors.size === 0 && entries.has("Metadata/project_settings.config")) {
    try {
      const cfgText = extractEntry(
        buf,
        entries.get("Metadata/project_settings.config"),
        "Metadata/project_settings.config"
      ).toString("utf8");
      const cfg = JSON.parse(cfgText);
      if (Array.isArray(cfg.filament_colour)) {
        for (const c of cfg.filament_colour) {
          if (typeof c === "string" && c.trim().length > 0) {
            allColors.add(c.trim().toUpperCase());
          }
        }
      }
    } catch {
      // Ignore malformed optional metadata config
    }
  }

  const ok = allObjects.length > 0 && allObjects.every((o) => o.ok);
  console.log(`File: ${target}`);
  console.log(`Model files checked: ${modelPaths.length}`);
  console.log(`Colors: ${allColors.size > 0 ? [...allColors].join(", ") : "(none)"}`);
  console.log(`Meshes (${allObjects.length}):`);
  for (const o of allObjects) {
    const label = o.name ? `${o.file}#${o.id} (${o.name})` : `${o.file}#${o.id}`;
    const status = o.ok ? "OK" : "FAIL";
    console.log(
      `  [${status}] ${label} | V=${o.V} E=${o.E} F=${o.F} euler=${o.euler} | boundary=${o.boundaryEdges} nonManifold=${o.nonManifoldEdges} dupDirected=${o.dupDirectedEdges} degen=${o.degenerateFaces}`
    );
  }
  console.log(`Result: ${ok ? "PASS" : "FAIL"}`);
  process.exit(ok ? 0 : 1);
}

main();
