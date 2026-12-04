// Checks a Desk Pet drawn-pet file and prints it as text with its eyes in place.
// The rules match Desk Pet's own check, so a file that passes here loads there.
//   node check-pet.mjs <pet.json>
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const W = 16,
  H = 15,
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
  if (!Array.isArray(g.rows) || g.rows.length !== H)
    out.push(
      `needs ${H} rows, has ${Array.isArray(g.rows) ? g.rows.length : "none"}`,
    );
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
  const e = g.eyes,
    int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
  if (
    !e ||
    !int(e.y, 1, 12) ||
    !int(e.l, 1, 11) ||
    !int(e.r, (e.l ?? 0) + 3, 13)
  )
    out.push(
      "eyes need y from 1 to 12, l from 1 to 11, and r at least l + 3 and at most 13",
    );
  if (e?.c !== undefined && !HEX.test(e.c))
    out.push("eyes.c must be a #rrggbb colour");
  const t = g.tail;
  if (t != null && (!HEX.test(t?.c) || !HEX.test(t?.tip)))
    out.push("tail needs c and tip as #rrggbb colours, or null");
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
  const { y, l, r } = g.eyes;
  for (const x of [l, l + 1, r, r + 1])
    for (const yy of [y, y + 1])
      if (rows[yy]?.[x] !== undefined) rows[yy][x] = "@";
  const lines = rows.map((r) => r.join(""));
  if (g.tail) lines[9] += "  ~ tail";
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
