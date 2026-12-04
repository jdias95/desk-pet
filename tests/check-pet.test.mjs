// The make-pet skill's checker and Desk Pet's own check must agree, so a pet
// that passes the skill loads in the app, and one the app refuses never passes.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";
import { problemsOf } from "../desk-pet-feed/skills/make-pet/check-pet.mjs";
import { loadPage } from "./page.mjs";

const { api } = await loadPage();
const CHECKER = fileURLToPath(
  new URL("../desk-pet-feed/skills/make-pet/check-pet.mjs", import.meta.url),
);
const fixture = (name) =>
  fileURLToPath(new URL(`fixtures/${name}`, import.meta.url));
const good = JSON.parse(readFileSync(fixture("good.json"), "utf8"));

const appAccepts = (grid) => {
  try {
    api.checkGrid(grid);
    return true;
  } catch {
    return false;
  }
};
const withGrid = (over) => ({ ...good, grid: { ...good.grid, ...over } });

// One rule broken at a time, each against both checks.
const BROKEN = {
  "no grid": { pet: good.pet },
  "an upper-case palette key": withGrid({
    pal: { ...good.grid.pal, F: "#000000" },
  }),
  "a colour name": withGrid({ pal: { ...good.grid.pal, f: "orange" } }),
  "too few rows": withGrid({ rows: good.grid.rows.slice(1) }),
  "a short row": withGrid({
    rows: good.grid.rows.map((r, i) => (i === 2 ? r.slice(1) : r)),
  }),
  "a letter not in the palette": withGrid({
    rows: good.grid.rows.map((r, i) => (i === 4 ? r.replace("f", "q") : r)),
  }),
  "no eyes": withGrid({ eyes: undefined }),
  "eyes too low": withGrid({ eyes: { y: 13, l: 4, r: 10 } }),
  "eyes too close": withGrid({ eyes: { y: 5, l: 4, r: 6 } }),
  "right eye off the face": withGrid({ eyes: { y: 5, l: 4, r: 14 } }),
  "a bad glow colour": withGrid({ eyes: { ...good.grid.eyes, c: "blue" } }),
  "a tail without a tip": withGrid({ tail: { c: "#ffffff" } }),
};

describe("the make-pet checker", () => {
  it("passes a good pet, as the app does", () => {
    assert.deepEqual(problemsOf(good), []);
    assert.ok(appAccepts(good.grid));
  });

  for (const [rule, spec] of Object.entries(BROKEN)) {
    it(`refuses ${rule}, as the app does`, () => {
      assert.notDeepEqual(problemsOf(spec), [], "the checker passed it");
      assert.equal(appAccepts(spec.grid), false, "the app loaded it");
    });
  }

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
});
