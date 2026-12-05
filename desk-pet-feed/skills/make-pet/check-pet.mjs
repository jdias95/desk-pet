// Checks a Desk Pet drawn-pet file and prints it as text with its eyes in place.
// The rules match Desk Pet's own check, so a file that passes here loads there.
//   node check-pet.mjs <pet.json>
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

// A pet is 32 x 30, or 16 x 15 for a small one; its detail k is 2 or 1.
const SIZES = [
    { w: 32, h: 30 },
    { w: 16, h: 15 },
  ],
  HEX = /^#[0-9a-f]{6}$/i,
  OUTLINE = "#2b2233";

export function problemsOf(spec) {
  const out = [];
  const g = spec?.grid;
  if (!g || typeof g !== "object") return ['needs a "grid" object'];
  const pal = {
    o: OUTLINE,
    ...(g.pal && typeof g.pal === "object" ? g.pal : {}),
  };
  for (const [k, v] of Object.entries(pal)) {
    if (!/^[a-z]$/.test(k) || !HEX.test(v))
      out.push(
        `palette entry "${k}": "${v}" needs one lowercase letter and a #rrggbb colour`,
      );
  }
  const size = Array.isArray(g.rows)
    ? SIZES.find((z) => z.h === g.rows.length)
    : undefined;
  if (!size)
    out.push(
      `needs 30 rows (or 15 for a small pet), has ${Array.isArray(g.rows) ? g.rows.length : "none"}`,
    );
  const W = size?.w ?? 32;
  for (const [y, row] of (Array.isArray(g.rows) ? g.rows : []).entries()) {
    if (typeof row !== "string" || row.length !== W) {
      out.push(
        `row ${y + 1} needs ${W} characters, has ${typeof row === "string" ? row.length : "none"}`,
      );
      continue;
    }
    const unknown = [...new Set(row)].filter(
      (ch) => ch !== "." && !Object.hasOwn(pal, ch),
    );
    if (unknown.length)
      out.push(
        `row ${y + 1} uses ${unknown.map((c) => `"${c}"`).join(", ")}, not in the palette`,
      );
  }
  const k = (size?.h ?? 30) / 15,
    e = g.eyes,
    int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
  if (
    !e ||
    !int(e.y, k, 12 * k) ||
    !int(e.l, 1, 12 * k - 1) ||
    !int(e.r, (e.l ?? 0) + 3 * k, 13 * k)
  )
    out.push(
      `eyes need y from ${k} to ${12 * k}, l from 1 to ${12 * k - 1}, and r at least l + ${3 * k} and at most ${13 * k}`,
    );
  if (e?.c !== undefined && !HEX.test(e.c))
    out.push("eyes.c must be a #rrggbb colour");
  const t = g.tail;
  if (t != null && (!HEX.test(t?.c) || !HEX.test(t?.tip)))
    out.push("tail needs c and tip as #rrggbb colours, or null");
  const p = g.paws;
  if (p !== undefined && p !== null && !HEX.test(p?.c))
    out.push("paws needs c as a #rrggbb colour, or null");
  const w = g.work,
    H = size?.h ?? 30;
  if (w !== undefined && (!w || typeof w !== "object" || Array.isArray(w)))
    out.push("work needs an object of row numbers and rows");
  else
    for (const [key, row] of Object.entries(w ?? {})) {
      if (!/^\d+$/.test(key) || Number(key) >= H) {
        out.push(
          `work row "${key}" needs to be a row number from 0 to ${H - 1}`,
        );
        continue;
      }
      if (typeof row !== "string" || row.length !== W) {
        out.push(`work row "${key}" needs ${W} characters`);
        continue;
      }
      const unknown = [...new Set(row)].filter(
        (ch) => ch !== "." && !Object.hasOwn(pal, ch),
      );
      if (unknown.length)
        out.push(
          `work row "${key}" uses ${unknown.map((c) => `"${c}"`).join(", ")}, not in the palette`,
        );
    }
  const name = spec.pet?.name;
  if (name !== undefined && (typeof name !== "string" || !name.trim()))
    out.push("pet.name must be a non-empty string");
  const speed = spec.pet?.speed;
  if (speed !== undefined && !(Number(speed) >= 10 && Number(speed) <= 300))
    out.push("pet.speed must be from 10 to 300");
  return out;
}

function preview(g) {
  const rows = g.rows.map((r) => [...r]);
  const k = g.rows.length / 15,
    { y, l, r } = g.eyes;
  for (let i = 0; i < 2 * k; i++)
    for (let j = 0; j < 2 * k; j++)
      for (const x of [l + i, r + i])
        if (rows[y + j]?.[x] !== undefined) rows[y + j][x] = "@";
  const lines = rows.map((r) => r.join(""));
  if (g.tail) lines[9 * k] += "  ~ tail";
  for (const [y, row] of Object.entries(g.work ?? {}))
    lines[y] += `  working: ${row}`;
  return lines.join("\n");
}

function main(path) {
  if (!path) {
    console.error("Usage: node check-pet.mjs <pet.json>");
    process.exit(2);
  }
  let spec;
  try {
    spec = JSON.parse(readFileSync(path, "utf8"));
  } catch (e) {
    console.error(`Cannot read ${path}: ${e.message}`);
    process.exit(1);
  }

  const problems = problemsOf(spec);
  if (problems.length) {
    console.error(
      `${path} breaks ${problems.length} rule${problems.length === 1 ? "" : "s"}:\n- ${problems.join("\n- ")}`,
    );
    process.exit(1);
  }
  console.log(
    `${spec.pet?.name ?? "Unnamed"} (${spec.pet?.kind ?? "pet"}) is ready. Eyes show as @:\n\n${preview(spec.grid)}\n\nColours: ${Object.entries(
      spec.grid.pal,
    )
      .map(([k, v]) => `${k} ${v}`)
      .join(", ")}`,
  );
}

// Run as a command; imported by Desk Pet's tests for problemsOf alone.
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href)
  main(process.argv[2]);
