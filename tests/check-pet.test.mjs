// The make-pet skill's checker and Desk Pet's own check must agree, so a pet
// that passes the skill loads in the app, and one the app refuses never passes.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";
import {
  problemsOf,
  warningsOf,
} from "../desk-pet-feed/skills/make-pet/check-pet.mjs";
import { loadPage } from "./page.mjs";

const { api } = await loadPage();
const CHECKER = fileURLToPath(
  new URL("../desk-pet-feed/skills/make-pet/check-pet.mjs", import.meta.url),
);
const fixture = (name) =>
  fileURLToPath(new URL(`fixtures/${name}`, import.meta.url));
const read = (name) => JSON.parse(readFileSync(fixture(name), "utf8"));
// good.json is a small pet, 16 x 15; large.json is 32 x 30.
const good = read("good.json"),
  large = read("large.json");

const appAccepts = (grid) => {
  try {
    api.checkGrid(grid);
    return true;
  } catch {
    return false;
  }
};

// One rule broken at a time, each against both checks; k is the pet's detail.
const broken = (pet, k) => {
  const withGrid = (over) => ({ ...pet, grid: { ...pet.grid, ...over } });
  const { y, l } = pet.grid.eyes;
  return {
    "no grid": { pet: pet.pet },
    "an upper-case palette key": withGrid({
      pal: { ...pet.grid.pal, F: "#000000" },
    }),
    "a colour name": withGrid({ pal: { ...pet.grid.pal, f: "orange" } }),
    "too few rows": withGrid({ rows: pet.grid.rows.slice(1) }),
    "a short row": withGrid({
      rows: pet.grid.rows.map((r, i) => (i === 2 ? r.slice(1) : r)),
    }),
    "a letter not in the palette": withGrid({
      rows: pet.grid.rows.map((r, i) => (i === 4 ? r.replace("f", "z") : r)),
    }),
    "no eyes": withGrid({ eyes: undefined }),
    "eyes too high": withGrid({ eyes: { y: k - 1, l, r: l + 3 * k } }),
    "eyes too low": withGrid({ eyes: { y: 12 * k + 1, l, r: l + 3 * k } }),
    "eyes too close": withGrid({ eyes: { y, l, r: l + 3 * k - 1 } }),
    "right eye off the face": withGrid({ eyes: { y, l, r: 13 * k + 1 } }),
    "a bad glow colour": withGrid({ eyes: { ...pet.grid.eyes, c: "blue" } }),
    "a tail without a tip": withGrid({ tail: { c: "#ffffff" } }),
    "paws without a colour": withGrid({ paws: {} }),
    "paws as a colour name": withGrid({ paws: { c: "pink" } }),
    "work as a list": withGrid({ work: [pet.grid.rows[0]] }),
    "a work row past the last": withGrid({
      work: { [pet.grid.rows.length]: pet.grid.rows[0] },
    }),
    "a work row that is not a number": withGrid({
      work: { top: pet.grid.rows[0] },
    }),
    "a short work row": withGrid({ work: { 0: pet.grid.rows[0].slice(1) } }),
    "a work row with a letter not in the palette": withGrid({
      work: { 0: "z".repeat(pet.grid.rows[0].length) },
    }),
  };
};

describe("the make-pet checker", () => {
  for (const [size, pet, k] of [
    ["32 x 30", large, 2],
    ["16 x 15", good, 1],
  ]) {
    it(`passes a good ${size} pet, as the app does`, () => {
      assert.deepEqual(problemsOf(pet), []);
      assert.ok(appAccepts(pet.grid));
    });

    it(`passes ${size} paws and work rows, as the app does`, () => {
      for (const over of [
        { paws: null },
        { paws: { c: "#123456" } },
        { work: {} },
        { work: { 0: pet.grid.rows[1], [15 * k - 1]: pet.grid.rows[0] } },
      ]) {
        const spec = { ...pet, grid: { ...pet.grid, ...over } };
        assert.deepEqual(problemsOf(spec), [], JSON.stringify(over));
        assert.ok(appAccepts(spec.grid), JSON.stringify(over));
      }
    });

    it(`passes ${size} eyes at the edges of their limits, as the app does`, () => {
      for (const eyes of [
        { y: k, l: 1, r: 1 + 3 * k },
        { y: 12 * k, l: 10 * k, r: 13 * k },
      ]) {
        const spec = { ...pet, grid: { ...pet.grid, eyes } };
        assert.deepEqual(problemsOf(spec), [], JSON.stringify(eyes));
        assert.ok(appAccepts(spec.grid), JSON.stringify(eyes));
      }
    });

    for (const [rule, spec] of Object.entries(broken(pet, k))) {
      it(`refuses ${rule} in a ${size} pet, as the app does`, () => {
        assert.notDeepEqual(problemsOf(spec), [], "the checker passed it");
        assert.equal(appAccepts(spec.grid), false, "the app loaded it");
      });
    }
  }

  it("refuses rows of one size in the count of the other, as the app does", () => {
    const spec = {
      ...good,
      grid: { ...good.grid, rows: [...good.grid.rows, ...good.grid.rows] },
    };
    assert.match(problemsOf(spec).join(), /row 1 needs 32 characters/);
    assert.throws(() => api.checkGrid(spec.grid), /row 1 needs 32 characters/);
  });

  it("also checks the name and speed the app would quietly replace", () => {
    assert.match(
      problemsOf({ ...good, pet: { name: " " } }).join(),
      /pet\.name/,
    );
    assert.match(
      problemsOf({ ...good, pet: { speed: 5 } }).join(),
      /pet\.speed/,
    );
  });

  it("lists every rule a file breaks, and exits 1", () => {
    const run = () =>
      execFileSync(process.execPath, [CHECKER, fixture("bad.json")], {
        encoding: "utf8",
        stdio: "pipe",
      });
    assert.throws(
      run,
      (e) => e.status === 1 && /breaks \d+ rules/.test(e.stderr),
    );
  });

  it("prints a good file with its eyes in place, and exits 0", () => {
    const out = execFileSync(
      process.execPath,
      [CHECKER, fixture("good.json")],
      { encoding: "utf8" },
    );
    assert.match(out, /Toast \(Cat\) is ready/);
    assert.equal(out.split("\n")[7], ".off@@ffff@@ffo.");
  });

  it("prints a pet with no palette, which is all outline", () => {
    const grid = {
      ...good.grid,
      pal: undefined,
      rows: good.grid.rows.map((r) => r.replace(/[^.]/g, "o")),
    };
    const path = join(mkdtempSync(join(tmpdir(), "check-pet-")), "pet.json");
    writeFileSync(path, JSON.stringify({ ...good, grid }));
    const out = execFileSync(process.execPath, [CHECKER, path], {
      encoding: "utf8",
    });
    assert.match(out, /Colours: o #2b2233$/m);
  });
});

describe("the make-pet checker's warnings", () => {
  // large.json is a clean 32 x 30 cat but for the two tabby marks on its brow.
  const grid = (over = {}, edit) => {
    const rows = [...large.grid.rows];
    for (const [y, x, s] of edit ?? [])
      rows[y] = rows[y].slice(0, x) + s + rows[y].slice(x + s.length);
    return { ...large, grid: { ...large.grid, rows, ...over } };
  };
  const warned = (spec, pattern) =>
    assert.ok(
      warningsOf(spec).some((w) => pattern.test(w)),
      `no warning like ${pattern}: ${JSON.stringify(warningsOf(spec))}`,
    );

  it("finds only the deliberate details in a clean pet", () => {
    assert.deepEqual(warningsOf(large), [
      '2 lone pixels, unlike all eight around: "d" at row 5, column 14; "d" at row 5, column 17. Keep one only for a detail, such as a rivet or a nostril',
    ]);
  });

  it("warns of an eye on more than the face colour", () =>
    warned(
      grid({}, [[10, 21, "d"]]),
      /right eye touches "d" at row 10, column 21/,
    ));

  it("warns of eyes behind the laptop", () =>
    warned(grid({ eyes: { y: 20, l: 8, r: 20 } }), /behind the laptop/));

  it("warns of a tail with nothing to join", () =>
    warned(grid({}, [[22, 29, "f"]]), /row 22 has no outline there/));

  it("warns of gaps in the outline", () =>
    warned(
      grid({}, [[10, 30, "f"]]),
      /1 gap in the outline, where colour meets see-through: row 10, column 30/,
    ));

  it("warns of too many colours", () => {
    const pal = { ...large.grid.pal, a: "#000001", b: "#000002" };
    warned(
      grid({ pal }, [
        [24, 3, "a"],
        [24, 4, "aa"],
        [25, 3, "bb"],
      ]),
      /9 colours/,
    );
  });

  it("warns of a palette without d, or l for paws unless paws are set", () => {
    const { d, l, ...pal } = large.grid.pal;
    const rows = large.grid.rows.map((r) => r.replaceAll(/[dl]/g, "f"));
    warned({ grid: { ...large.grid, pal, rows } }, /no "d"/);
    warned({ grid: { ...large.grid, pal, rows } }, /no "l"/);
    const set = warningsOf({ grid: { ...large.grid, pal, rows, paws: null } });
    assert.ok(!set.some((w) => /no "l"/.test(w)), JSON.stringify(set));
    assert.ok(d && l);
  });

  it("asks whether arms are drawn, and for work rows when they are", () => {
    warned(grid({ arms: undefined }), /no "arms"/);
    warned(grid({ arms: true }), /"arms" is true but there are no "work" rows/);
    const fine = [
      grid({ arms: undefined, paws: null }),
      grid({ arms: true, work: { 20: large.grid.rows[20] } }),
    ].flatMap(warningsOf);
    assert.ok(!fine.some((w) => /arms/.test(w)), JSON.stringify(fine));
    assert.match(problemsOf(grid({ arms: 1 })).join(), /arms needs/);
  });

  it("match the app's, which asks Claude to fix them in Make a pet", () => {
    const specs = [
      large,
      good,
      grid({}, [[10, 21, "d"]]),
      grid({ eyes: { y: 20, l: 8, r: 20 } }),
      grid({}, [[22, 29, "f"]]),
      grid({}, [[10, 30, "f"]]),
      grid({ arms: undefined }),
      grid({ arms: true }),
    ];
    for (const spec of specs)
      assert.deepEqual(api.warningsOf(spec.grid), warningsOf(spec));
  });

  it("prints its warnings under the preview, and still exits 0", () => {
    const out = execFileSync(
      process.execPath,
      [CHECKER, fixture("good.json")],
      {
        encoding: "utf8",
      },
    );
    assert.match(out, /\nWorth a look:\n- the left eye touches/);
  });
});
