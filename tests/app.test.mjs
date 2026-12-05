import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it, mock } from "node:test";
import { loadPage, memoryFs } from "./page.mjs";

const { api, els } = await loadPage();
const SESSIONS = "~/.claude/pets/sessions",
  PACKS = "~/.claude/pets/packs";
const MIN = 60000;
const cat = api.DRAW_EXAMPLES[0];

const session = (over = {}) => ({
  sessionId: "s1",
  project: "Shop",
  status: "idle",
  updatedAt: Date.now(),
  ...over,
});

describe("built-in pets", () => {
  it("are 30 rows of 32 pixels that pass the drawn-pet check", () => {
    for (const p of api.BUILT_IN) {
      assert.equal(p.grid.length, 30, p.id);
      assert.ok(
        p.grid.every((r) => r.length === 32),
        p.id,
      );
      assert.doesNotThrow(() => api.checkGrid({ ...p, rows: p.grid }), p.id);
    }
  });

  it("draw on a 36 x 36 frame shown at 108 pixels", () => {
    const pet = api.bakeBuiltIn(api.BUILT_IN[0]);
    assert.deepEqual([pet.w, pet.h, pet.scale, pet.detail], [36, 36, 3, 2]);
    assert.equal(pet.tags.idle[0].img.width, 36);
  });

  it("have frames for every mood", () => {
    assert.deepEqual(Object.keys(api.roster.pets[0].tags), [
      "idle",
      "walk",
      "work",
      "waiting",
      "done",
      "error",
      "sleep",
      "drag",
    ]);
  });
});

// One frame's pixels, as a map from "x,y" to colour.
function pixels(pet, tag, t) {
  const px = new Map();
  api.drawBuiltIn(
    {
      fillStyle: "",
      clearRect: () => px.clear(),
      fillRect(x, y, w, h) {
        for (let yy = y; yy < y + h; yy++)
          for (let xx = x; xx < x + w; xx++)
            px.set(`${xx},${yy}`, this.fillStyle);
      },
    },
    pet,
    tag,
    t,
  );
  return px;
}
const count = (px, colour) =>
  [...px.values()].filter((c) => c === colour).length;

describe("the working pose", () => {
  const drawn = (over) =>
    api.checkGrid({
      ...cat.grid,
      pal: { ...cat.grid.pal, z: "#123456" },
      ...over,
    });

  it("taps the laptop with paws in the pet's colour, or none", () => {
    const paws = pixels(drawn({ paws: { c: "#654321" } }), "work", 0),
      none = pixels(drawn({ paws: null }), "work", 0),
      plain = pixels(drawn({}), "work", 0);
    assert.equal(count(paws, "#654321"), 8, "two 2 x 2 paws");
    for (const [at, colour] of paws)
      if (colour === "#654321") {
        assert.notEqual(none.get(at), colour);
        assert.equal(plain.get(at), cat.grid.pal.l, "light shade by default");
      } else assert.equal(none.get(at), colour, at);
  });

  it("swaps in the pet's work rows only while working", () => {
    const pet = drawn({ work: { 0: "z".repeat(32) } });
    assert.equal(pet.work[0], "z".repeat(32));
    assert.equal(pet.work[1], cat.grid.rows[1]);
    assert.equal(count(pixels(pet, "work", 0), "#123456"), 32);
    assert.equal(count(pixels(pet, "idle", 1), "#123456"), 0);
  });

  it("adds paws to drawn arms only with work rows that move them", () => {
    const paw = { c: "#654321" },
      armed = pixels(drawn({ paws: paw, arms: true }), "work", 0),
      reaching = pixels(
        drawn({ paws: paw, arms: true, work: { 0: "z".repeat(32) } }),
        "work",
        0,
      ),
      armless = pixels(drawn({ paws: paw, arms: false }), "work", 0);
    assert.equal(count(armed, "#654321"), 0, "arms at its sides, no paws");
    assert.equal(count(reaching, "#654321"), 8);
    assert.equal(count(armless, "#654321"), 8);
    assert.throws(
      () => drawn({ arms: "yes" }),
      /arms needs to be true or false/,
    );
  });

  it("says of every built-in pet whether it has arms", () => {
    for (const pet of api.BUILT_IN) assert.equal(pet.arms, false, pet.id);
  });

  it("gives the built-in slime no paws", () => {
    assert.equal(api.BUILT_IN.find((p) => p.id === "slime").paws, null);
  });
});

describe("packs", () => {
  const pack = (files) => memoryFs(new Map(Object.entries(files)));

  it("load an Aseprite export, with its tags and settings", async () => {
    const frame = (x, duration) => ({
      frame: { x, y: 0, w: 16, h: 16 },
      duration,
    });
    const sheet = {
      frames: {
        a: frame(0, 200),
        b: frame(16, 200),
        c: frame(32, 100),
        d: frame(48, 100),
        e: frame(64, 100),
      },
      meta: {
        image: "art/p.png",
        frameTags: [
          { name: "Idle", from: 0, to: 1 },
          { name: "walking", from: 2, to: 4, direction: "pingpong" },
        ],
      },
      pet: { name: "  Pip  ", speed: 900, faces: "left" },
    };
    const pet = await api.loadPack(
      pack({
        [`${PACKS}/pip/pet.json`]: JSON.stringify(sheet),
        [`${PACKS}/pip/p.png`]: "png",
      }),
      "pip",
    );
    assert.equal(pet.name, "Pip");
    assert.equal(pet.speed, 300);
    assert.equal(pet.faces, "left");
    assert.equal(pet.tags.idle.length, 2);
    assert.equal(pet.tags.walk.length, 4, "pingpong plays 2, 3, 4, 3");
  });

  it("name an Aseprite pet after its folder when it has no name", async () => {
    const sheet = {
      frames: [{ frame: { x: 0, y: 0, w: 8, h: 8 } }],
      meta: { frameTags: [{ name: "idle", from: 0, to: 0 }] },
      pet: { name: "   " },
    };
    const pet = await api.loadPack(
      pack({
        [`${PACKS}/pip/pet.json`]: JSON.stringify(sheet),
        [`${PACKS}/pip/sheet.png`]: "png",
      }),
      "pip",
    );
    assert.equal(pet.name, "pip");
  });

  it("refuse an Aseprite export with no frames", async () => {
    await assert.rejects(
      api.loadPack(
        pack({
          [`${PACKS}/x/pet.json`]: '{"frames":[],"meta":{"frameTags":[]}}',
        }),
        "x",
      ),
      /lists no frames/,
    );
  });

  it("load a drawn pet with every mood", async () => {
    const pet = await api.loadPack(
      pack({
        [`${PACKS}/toast/pet.json`]: JSON.stringify({
          pet: { name: "Toast", kind: "Cat" },
          grid: cat.grid,
        }),
      }),
      "toast",
    );
    assert.equal(pet.name, "Toast");
    assert.equal(pet.tags.work.length, 4);
  });

  it("load a small 16 x 15 drawn pet at the same size on screen", async () => {
    const small = readFileSync(
      new URL("fixtures/good.json", import.meta.url),
      "utf8",
    );
    const pet = await api.loadPack(
      pack({ [`${PACKS}/toast/pet.json`]: small }),
      "toast",
    );
    assert.deepEqual([pet.w, pet.h, pet.scale, pet.detail], [18, 18, 6, 1]);
    assert.equal(pet.tags.work.length, 4);
  });

  it("refuse a drawn pet with a colour its palette lacks", async () => {
    const rows = cat.grid.rows.map((r, i) =>
      i === 3 ? r.replace("f", "z") : r,
    );
    await assert.rejects(
      api.loadPack(
        pack({
          [`${PACKS}/bad/pet.json`]: JSON.stringify({
            grid: { ...cat.grid, rows },
          }),
        }),
        "bad",
      ),
      /"z"/,
    );
  });

  it("load a Shimeji folder from img/, skipping poses it lacks", async () => {
    const files = {};
    for (const n of [1, 2, 3, 5, 6, 18, 21])
      files[`${PACKS}/shimeji/img/shime${n}.png`] = "png";
    const pet = await api.loadPack(pack(files), "shimeji");
    assert.equal(pet.kind, "Shimeji");
    assert.equal(pet.tags.walk.length, 4);
    assert.ok(pet.tags.sleep);
    assert.equal(pet.tags.work, undefined, "no poses 26 to 29");
  });

  it("refuse a folder that is none of the three forms", async () => {
    await assert.rejects(
      api.loadPack(pack({ [`${PACKS}/x/notes.txt`]: "" }), "x"),
      /no pet\.json, and no shime1\.png/,
    );
  });
});

describe("making a pet", () => {
  const good = JSON.stringify({
    pet: { name: "Hoot", kind: "Owl" },
    grid: cat.grid,
  });

  it("asks again with the reason when the first drawing breaks a rule", async () => {
    const asked = [];
    const sample = async (talk) => {
      asked.push(structuredClone(talk));
      return {
        text:
          asked.length === 1
            ? '{"pet":{"name":"Hoot"},"grid":{"rows":[]}}'
            : `Here:\n${good}`,
      };
    };
    const made = await api.drawPet(sample, "an owl <b>");
    assert.equal(made.pet.name, "Hoot");
    assert.equal(asked.length, 2);
    assert.match(
      asked[1].at(-1).content,
      /That breaks a rule: needs 30 rows \(or 15 for a small pet\)/,
    );
    assert.ok(
      asked[0][0].content.includes("‹b>"),
      "the description cannot close its tag",
    );
  });

  it("sends an optional picture with every ask, and only then", async () => {
    const opts = [];
    const sample = async (talk, o) => {
      opts.push(o);
      return {
        text: opts.length === 1 ? "no" : good,
      };
    };
    const picture = { picture: true };
    await api.drawPet(sample, "", picture);
    assert.equal(opts.length, 2);
    for (const o of opts) assert.deepEqual(o.images, [picture]);

    const plain = [];
    await api.drawPet(async (talk, o) => {
      plain.push({ talk, o });
      return { text: good };
    }, "an owl");
    assert.equal(plain[0].o.images, undefined);
    assert.doesNotMatch(plain[0].talk[0].content, /attached picture/);
  });

  it("mends a missing or extra comma in the drawing's JSON", () => {
    assert.deepEqual(
      api.firstJson(
        'Here: {"rows":["..oo" "oo..", "o..o",],"eyes":{"y":8,},"tail":null "arms":false}',
      ),
      {
        rows: ["..oo", "oo..", "o..o"],
        eyes: { y: 8 },
        tail: null,
        arms: false,
      },
    );
  });

  it("quotes where the JSON breaks, so Claude can find it", () => {
    assert.throws(
      () => api.firstJson('{"rows":["..oo","..o"o..","o..o"]}'),
      /breaks where ⟦HERE⟧ marks it: \{"rows":\["\.\.oo","\.\.o"⟦HERE⟧o\.\.","o\.\.o"\]\}/,
    );
  });

  it("mends rows a few dots short or long, lined up with their neighbours", async () => {
    const spec = JSON.parse(good);
    const rows = cat.grid.rows;
    spec.grid.rows = rows.map((r, i) =>
      i === 10 ? r.slice(1) : i === 16 ? `${r}..` : i === 20 ? `..${r}` : r,
    );
    const made = await api.drawPet(
      async () => ({ text: JSON.stringify(spec) }),
      "an owl",
    );
    assert.deepEqual(made.spec.grid.rows, rows);

    spec.grid.rows = rows.map((r, i) => (i === 5 ? r.slice(6) : r));
    await assert.rejects(
      api.drawPet(async () => ({ text: JSON.stringify(spec) }), "an owl"),
      /row 6 needs 32 characters/,
    );
  });

  it("gives up after two answers", async () => {
    let tries = 0;
    await assert.rejects(
      api.drawPet(async () => {
        tries++;
        return { text: "no" };
      }, "x"),
      /no JSON/,
    );
    assert.equal(tries, 2);
  });

  // The example cat with its brow marks two pixels tall: nothing worth a look.
  const clean = JSON.stringify({
    pet: { name: "Hoot", kind: "Owl" },
    grid: {
      ...cat.grid,
      rows: cat.grid.rows.map((r, i) =>
        i === 6 ? "...offffffffdfdffdfdffffffffo..." : r,
      ),
    },
  });
  const answers = (...texts) => {
    const asked = [];
    const sample = async (talk) => {
      asked.push(structuredClone(talk));
      return { text: texts[asked.length - 1] };
    };
    return { asked, sample };
  };

  it("asks once, when the drawing has nothing worth a look", async () => {
    assert.deepEqual(api.warningsOf(JSON.parse(clean).grid), []);
    const { asked, sample } = answers(clean);
    const made = await api.drawPet(sample, "an owl");
    assert.equal(asked.length, 1);
    assert.deepEqual(made.warnings, []);
  });

  it("asks again with the warnings, and keeps the better drawing", async () => {
    const { asked, sample } = answers(good, clean);
    const made = await api.drawPet(sample, "an owl");
    assert.equal(asked.length, 2);
    assert.match(
      asked[1].at(-1).content,
      /^That works, but it is worth another look: 2 lone pixels/,
    );
    assert.deepEqual(made.warnings, []);
    assert.equal(made.spec.grid.rows[6], JSON.parse(clean).grid.rows[6]);
  });

  it("keeps the first drawing when the second is broken or worse", async () => {
    const worse = JSON.parse(good);
    worse.grid.rows = worse.grid.rows.map((r, i) =>
      i === 10 ? r.slice(0, 30) + "f." : r,
    );
    for (const second of ["no", JSON.stringify(worse)]) {
      const made = await api.drawPet(answers(good, second).sample, "an owl");
      assert.equal(made.spec.grid.rows[10], cat.grid.rows[10], second);
      assert.equal(made.warnings.length, 1, second);
    }
  });

  it("saves to a free folder, keeping only the pet file's fields", async () => {
    const { fs, files } = memoryFs(new Map([[`${PACKS}/hoot/pet.json`, "{}"]]));
    const spec = JSON.parse(good);
    spec.pet.extra = "dropped";
    spec.grid.eyes = { ...spec.grid.eyes, c: "#9fe8ff", glow: true };
    spec.grid.note = "dropped";
    const id = await api.savePet({ fs }, spec, "Hoot");
    assert.equal(id, "pack:hoot-2");
    const saved = JSON.parse(files.get(`${PACKS}/hoot-2/pet.json`));
    assert.deepEqual(saved.pet, { name: "Hoot", kind: "Owl" });
    assert.deepEqual(Object.keys(saved.grid), [
      "pal",
      "rows",
      "eyes",
      "tail",
      "arms",
    ]);
    assert.deepEqual(saved.grid.eyes, { y: 8, l: 8, r: 20, c: "#9fe8ff" });
  });

  it("keeps paws and only the work rows that change", async () => {
    const { fs, files } = memoryFs(new Map());
    const spec = JSON.parse(good);
    const row = spec.grid.rows[3];
    spec.grid.paws = null;
    spec.grid.work = { 3: row, 4: ".".repeat(row.length) };
    await api.savePet({ fs }, spec, "Hoot");
    const saved = JSON.parse(files.get(`${PACKS}/hoot/pet.json`));
    assert.equal(saved.grid.paws, null);
    assert.deepEqual(saved.grid.work, { 4: ".".repeat(row.length) });
  });

  it("makes folder names from any name", () => {
    assert.equal(api.slugOf("Señor Fluff!!"), "senor-fluff");
    assert.equal(api.slugOf("!!!"), "pet");
  });
});

describe("sessions", () => {
  const folder = (...activities) =>
    memoryFs(
      new Map(
        activities.map((a) => [
          `${SESSIONS}/${a.sessionId}.json`,
          JSON.stringify(a),
        ]),
      ),
    );

  it("lists the most urgent first, then the latest", async () => {
    const now = Date.now();
    const { fs } = folder(
      session({ sessionId: "a", status: "done", updatedAt: now - 1000 }),
      session({ sessionId: "b", status: "waiting", updatedAt: now - 5000 }),
      session({ sessionId: "c", status: "done", updatedAt: now }),
    );
    assert.deepEqual(
      (await api.readSessions({ fs })).map((a) => a.sessionId),
      ["b", "c", "a"],
    );
  });

  it("skips files that are not activity, and keeps only the fields the pet reads", async () => {
    const { fs, files } = folder(session({ secret: "x", tool: 3 }));
    files.set(`${SESSIONS}/half.json`, '{"sessionId":');
    files.set(`${SESSIONS}/other.json`, '{"status":"working"}');
    const debug = mock.method(console, "debug", () => {});
    const [a, ...rest] = await api.readSessions({ fs });
    debug.mock.restore();
    assert.match(debug.mock.calls[0].arguments[0], /^Skipped half\.json/);
    assert.equal(rest.length, 0);
    assert.equal(a.secret, undefined);
    assert.equal(a.tool, undefined);
  });

  it("leaves out a busy session that stopped beating, and keeps one that beats", async () => {
    const now = Date.now();
    const { fs } = folder(
      session({
        sessionId: "killed",
        status: "working",
        updatedAt: now - 10 * MIN,
        aliveAt: now - 4 * MIN,
      }),
      session({
        sessionId: "long-tool",
        status: "working",
        updatedAt: now - 10 * MIN,
        aliveAt: now - 30000,
      }),
      session({
        sessionId: "quiet",
        status: "done",
        updatedAt: now - 10 * MIN,
      }),
    );
    assert.deepEqual(
      (await api.readSessions({ fs })).map((a) => a.sessionId),
      ["long-tool", "quiet"],
    );
  });

  it("deletes a file a day after its session last wrote it", async () => {
    const day = 24 * 60 * MIN;
    const { fs, removed } = folder(
      session({ sessionId: "old", updatedAt: Date.now() - day - MIN }),
      session({ sessionId: "new" }),
    );
    assert.deepEqual(
      (await api.readSessions({ fs })).map((a) => a.sessionId),
      ["new"],
    );
    await new Promise((r) => setImmediate(r));
    assert.deepEqual(removed, [`${SESSIONS}/old.json`]);
  });

  it("is empty before the feed has written anything", async () => {
    assert.deepEqual(await api.readSessions(memoryFs()), []);
  });
});

describe("the mood", () => {
  const ago = (ms, over) => session({ updatedAt: Date.now() - ms, ...over });

  it("is the most urgent session's status", () => {
    assert.equal(
      api.moodOf([
        ago(0, { status: "waiting" }),
        ago(0, { status: "working" }),
      ]),
      "waiting",
    );
  });

  it("shows done for 8 seconds and error for 20", () => {
    assert.equal(api.moodOf([ago(7000, { status: "done" })]), "done");
    assert.equal(api.moodOf([ago(9000, { status: "done" })]), "idle");
    assert.equal(api.moodOf([ago(19000, { status: "error" })]), "error");
    assert.equal(api.moodOf([ago(21000, { status: "error" })]), "idle");
  });

  it("falls asleep 15 minutes after the last activity, by default", () => {
    assert.equal(api.moodOf([ago(14 * MIN)]), "idle");
    assert.equal(api.moodOf([ago(16 * MIN)]), "sleep");
    assert.equal(api.moodOf([]), "sleep");
  });

  it("falls asleep after the time set in Settings", async () => {
    const page = await loadPage({ storage: { mood: { sleepAfterMin: 1 } } });
    assert.equal(page.api.moodOf([ago(2 * MIN)]), "sleep");
    assert.equal(page.api.moodOf([ago(30000)]), "idle");
  });
});

describe("alerts", () => {
  const settings = { doneAfterMin: 2 };
  const before = (...list) => new Map(list.map((a) => [a.sessionId, a]));

  it("fire when a session starts waiting or hits an error", () => {
    const kinds = api.alertsBetween(
      before(session({ status: "working", updatedAt: 1 })),
      [session({ status: "waiting", updatedAt: 2 })],
      settings,
    );
    assert.deepEqual(
      kinds.map((x) => x.kind),
      ["waiting"],
    );
    assert.deepEqual(
      api
        .alertsBetween(new Map(), [session({ status: "error" })], settings)
        .map((x) => x.kind),
      ["error"],
    );
  });

  it("fire for done only after a long turn", () => {
    const was = before(session({ status: "working", updatedAt: 1 }));
    assert.equal(
      api.alertsBetween(
        was,
        [session({ status: "done", updatedAt: 2, lastTurnMs: MIN })],
        settings,
      ).length,
      0,
    );
    assert.equal(
      api.alertsBetween(
        was,
        [session({ status: "done", updatedAt: 2, lastTurnMs: 3 * MIN })],
        settings,
      ).length,
      1,
    );
  });

  it("stay quiet when nothing changed", () => {
    const a = session({ status: "waiting", updatedAt: 5 });
    assert.equal(api.alertsBetween(before(a), [a], settings).length, 0);
    assert.equal(
      api.alertsBetween(before(a), [{ ...a, updatedAt: 6 }], settings).length,
      0,
      "a heartbeat-like rewrite",
    );
  });

  it("say where and what", () => {
    const a = session({
      status: "waiting",
      waitingFor: "permission prompt",
      task: "Fix it",
    });
    assert.deepEqual(api.alertText({ kind: "waiting", a }), {
      say: "Shop needs you",
      notify: 'Claude needs you in Shop: permission prompt ("Fix it")',
    });
    assert.equal(
      api.alertText({ kind: "done", a: { ...a, lastTurnMs: 3 * MIN } }).notify,
      'Claude finished in Shop after 3 min ("Fix it")',
    );
  });
});

describe("the bubble", () => {
  it("drops idle sessions after two hours", () => {
    const now = Date.now();
    const list = [
      session({ sessionId: "a", updatedAt: now - 3 * 60 * MIN }),
      session({
        sessionId: "b",
        status: "done",
        updatedAt: now - 3 * 60 * MIN,
      }),
    ];
    assert.deepEqual(
      api.listed(list, now).map((a) => a.sessionId),
      ["b"],
    );
  });

  it("counts a working session from the start of its turn", () => {
    const now = Date.now();
    assert.equal(
      api.statusLine(
        session({
          status: "working",
          tool: "Bash",
          turnStartedAt: now - 5 * MIN,
          updatedAt: now,
        }),
        now,
      ),
      "Bash · 5m",
    );
    assert.equal(
      api.statusLine(
        session({ status: "waiting", updatedAt: now - 2 * 60 * MIN }),
        now,
      ),
      "Needs you · 2h",
    );
  });

  it("names an MCP tool in words instead of by its full name", () => {
    assert.equal(
      api.toolLabel("mcp__claude-artifacts__publish_version"),
      "publish version (claude-artifacts)",
    );
    assert.equal(
      api.toolLabel("mcp__1a59c906-04da-521d-bda7-7f71b9f9e01c__batch"),
      "batch",
    );
    assert.equal(
      api.toolLabel("mcp__ccd_turn__update_plan"),
      "update plan (ccd_turn)",
    );
    assert.equal(api.toolLabel("Bash"), "Bash");
    const now = Date.now();
    assert.equal(
      api.statusLine(
        session({
          status: "working",
          tool: "mcp__claude-in-chrome__navigate",
          turnStartedAt: now - MIN,
          updatedAt: now,
        }),
        now,
      ),
      "navigate (claude-in-chrome) · 1m",
    );
  });
});

describe("the settings page", () => {
  it("draws a tile per pet, and drawing again replaces their animations", () => {
    const count = api.views.length;
    api.renderPets();
    api.renderPets();
    assert.equal(api.views.length, count);
    assert.equal(els.pets.children.length, api.roster.pets.length);
  });

  it("marks the picked pet and remembers it", async () => {
    const page = await loadPage();
    const [, second] = page.els.pets.children;
    second.onclick();
    assert.equal(page.stored("pet"), page.api.roster.pets[1].id);
    assert.deepEqual(
      page.els.pets.children.map((t) => t.attrs["aria-pressed"]),
      page.api.roster.pets.map((_, i) => String(i === 1)),
    );
  });

  // The installed app's settings window, with full access in a given state.
  const inApp = (fullAccess) =>
    loadPage({
      desktop: {
        fs: memoryFs().fs,
        window: { getOptions: async () => ({ options: {}, applied: {} }) },
        permissions: {
          state: async () => ({
            overlay: "prompt",
            "full-access": fullAccess,
            "menu-bar": "prompt",
            notifications: "prompt",
            shortcuts: "prompt",
          }),
        },
        app: { dock: { setIcon: async () => ({ written: true }) } },
      },
    });

  it("says to publish your own copy when full access cannot be given", async () => {
    assert.equal((await inApp("unavailable")).els.ownCopy.hidden, false);
  });

  it("says nothing of it when full access can be asked for", async () => {
    for (const state of ["prompt", "granted", "denied"])
      assert.equal((await inApp(state)).els.ownCopy.hidden, true, state);
  });
});
