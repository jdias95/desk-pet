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
  if (g.arms !== undefined && typeof g.arms !== "boolean")
    out.push("arms needs to be true or false");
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

// Things a file may do on purpose but usually shouldn't: printed under the
// preview, and the file still passes. Only for a file with no problems.
export function warningsOf(spec) {
  const out = [];
  const g = spec.grid,
    rows = g.rows,
    H = rows.length,
    W = rows[0].length,
    k = H / 15;
  const at = (x, y) => (y >= 0 && y < H && x >= 0 && x < W ? rows[y][x] : ".");
  const where = (x, y) => `row ${y}, column ${x}`;
  const some = (list) =>
    list.slice(0, 4).join("; ") + (list.length > 4 ? "; ..." : "");
  const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

  // Eyes need face colour under them and one cell around.
  const { y, l, r } = g.eyes;
  for (const [side, x0] of [
    ["left", l],
    ["right", r],
  ]) {
    const cells = [];
    for (let yy = y - 1; yy <= y + 2 * k; yy++)
      for (let xx = x0 - 1; xx <= x0 + 2 * k; xx++)
        cells.push([at(xx, yy), where(xx, yy)]);
    // The face is the colour most of those cells have.
    const tally = {};
    for (const [ch] of cells) tally[ch] = (tally[ch] ?? 0) + 1;
    const face = Object.keys(tally).sort((m, n) => tally[n] - tally[m])[0];
    const off = cells.filter(([ch]) => ch !== face);
    if (off.length)
      out.push(
        `the ${side} eye touches ${some(off.map(([ch, w]) => `"${ch}" at ${w}`))}: keep it, and one cell around it, on the face colour "${face}"`,
      );
  }

  // While working, a laptop covers rows 11k and down, columns 4k to 12k - 1.
  if (y + 2 * k > 11 * k && l < 12 * k && r + 2 * k > 4 * k)
    out.push(
      `the eyes reach row ${y + 2 * k - 1}, behind the laptop while working: keep the face above row ${11 * k}`,
    );

  // A 32 x 30 pet's tail joins its body at column 29, rows 21 to 23.
  if (g.tail && k === 2) {
    const loose = [21, 22, 23].filter((yy) => at(29, yy) !== "o");
    if (loose.length)
      out.push(
        `the tail joins at column 29, rows 21 to 23, but ${loose.length === 1 ? "row" : "rows"} ${loose.join(", ")} ${loose.length === 1 ? "has" : "have"} no outline there, so the tail floats`,
      );
  }

  // Colour that meets see-through with no outline between them.
  const gaps = [];
  for (let yy = 0; yy < H; yy++)
    for (let xx = 0; xx < W; xx++) {
      const ch = at(xx, yy);
      if (ch === "." || ch === "o") continue;
      const open = [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ].some(([a, b]) => at(xx + a, yy + b) === ".");
      if (open) gaps.push(where(xx, yy));
    }
  if (gaps.length)
    out.push(
      `${plural(gaps.length, "gap")} in the outline, where colour meets see-through: ${some(gaps)}`,
    );

  // A pixel unlike all eight around it, the outline aside, is usually noise.
  const lone = [];
  for (let yy = 0; yy < H; yy++)
    for (let xx = 0; xx < W; xx++) {
      const ch = at(xx, yy);
      if (ch === "." || ch === "o") continue;
      let alone = true;
      for (let b = -1; b <= 1; b++)
        for (let a = -1; a <= 1; a++)
          if ((a || b) && at(xx + a, yy + b) === ch) alone = false;
      if (alone) lone.push(`"${ch}" at ${where(xx, yy)}`);
    }
  if (lone.length)
    out.push(
      `${plural(lone.length, "lone pixel")}, unlike all eight around: ${some(lone)}. Keep one only for a detail, such as a rivet or a nostril`,
    );

  const used = new Set(rows.join("").replaceAll(".", ""));
  if (used.size > 8)
    out.push(
      `${used.size} colours, outline included: 3 to 8 read best at this size`,
    );
  if (!g.pal?.d)
    out.push(`no "d" in the palette, so closed eyelids are the outline colour`);
  if (!g.pal?.l && g.paws === undefined)
    out.push(
      `no "l" in the palette for the paws: add one, or give "paws" a colour or null`,
    );
  // Paws on a pet with its own arms drawn make four, so ask which it is.
  if (g.paws !== null && g.arms === undefined)
    out.push(
      `no "arms": give true when arms or hands are drawn on the body, false when none show beside the laptop`,
    );
  if (g.paws !== null && g.arms === true && !g.work)
    out.push(
      `"arms" is true but there are no "work" rows, so it types with its arms at its sides and no paws: give work rows that move the arms to reach the paws`,
    );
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
  // The outline is in every palette, given or not.
  const colours = Object.entries({ o: OUTLINE, ...spec.grid.pal })
    .map(([k, v]) => `${k} ${v}`)
    .join(", ");
  console.log(
    `${spec.pet?.name ?? "Unnamed"} (${spec.pet?.kind ?? "pet"}) is ready. Eyes show as @:\n\n${preview(spec.grid)}\n\nColours: ${colours}`,
  );
  const warnings = warningsOf(spec);
  if (warnings.length)
    console.log(`\nWorth a look:\n- ${warnings.join("\n- ")}`);
}

// Run as a command; imported by Desk Pet's tests for problemsOf and warningsOf.
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href)
  main(process.argv[2]);
