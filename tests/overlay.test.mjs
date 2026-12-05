// The floating pet against a fake desktop with two screens: where it lands,
// how it follows the window, dragging, alerts and the bubble.
import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { loadPage, settle } from "./page.mjs";

const displays = [
  {
    id: 11,
    label: "Left",
    bounds: { x: 0, y: 0, width: 1920, height: 1080 },
    workArea: { x: 0, y: 0, width: 1920, height: 1040 },
  },
  {
    id: 22,
    label: "Right",
    bounds: { x: 1920, y: 0, width: 2560, height: 1440 },
    workArea: { x: 1920, y: 0, width: 2560, height: 1400 },
  },
];

let session,
  bounds,
  hang = false;
const notes = [],
  log = [];
const desktop = {
  fs: {
    readdir: async (dir) => {
      if (dir.endsWith("sessions"))
        return session ? [{ name: "s1.json", isFile: true }] : [];
      throw new Error("ENOENT: no such folder");
    },
    readFile: async () => JSON.stringify(session),
    rm: async () => {},
  },
  notification: {
    show: async ({ body }) => {
      notes.push(body);
    },
  },
  window: {
    getOptions: async () => ({ options: {}, applied: { transparent: true } }),
    setBounds: async (b) => {
      // A move Windows drops never answers.
      if (hang) return new Promise(() => {});
      bounds = { ...bounds, ...b };
      log.push(`setBounds ${JSON.stringify(b)}`);
    },
    getBounds: async () => ({ ...bounds }),
    setIgnoreMouseEvents: async () => {},
    hide: async () => {},
    show: async () => {},
    setOptions: async () => ({}),
  },
  screen: { getAllDisplays: async () => displays },
  permissions: {
    state: async () => ({
      overlay: "granted",
      "full-access": "granted",
      "menu-bar": "granted",
      shortcuts: "granted",
      notifications: "granted",
    }),
  },
  app: { dock: { setIcon: async () => ({ written: true }) } },
  tray: {
    set: async (o) => {
      log.push(`tray ${o.toolTip}`);
      return true;
    },
  },
  Menu: {
    popup: async (items) => {
      log.push(`menu ${items.map((i) => i.label ?? "-").join(" | ")}`);
    },
  },
  globalShortcut: { register: async () => true },
};

describe("the floating pet", () => {
  let page;
  const floorOf = (d) => d.workArea.y + d.workArea.height - bounds.height;
  const press = (x, y) =>
    page.handlers["petbox:pointerdown"]({
      button: 0,
      pointerId: 1,
      screenX: x,
      screenY: y,
    });

  before(async () => {
    session = {
      v: 1,
      sessionId: "s1",
      project: "Shop",
      status: "working",
      tool: "Bash",
      task: "Fix the login bug",
      turnStartedAt: Date.now() - 5000,
      updatedAt: Date.now(),
    };
    bounds = { x: 100, y: 100, width: 240, height: 230 };
    // Saved on the Right screen, whose id changed since.
    page = await loadPage({
      desktop,
      storage: {
        spot: {
          screen: { id: 99, label: "Right", bounds: displays[1].bounds },
          x: 300,
        },
      },
    });
    await page.frames(5);
  });

  it("comes back on the screen it was saved on, found by its name", () => {
    assert.match(
      log.find((l) => l.startsWith("setBounds")),
      /"x":2220/,
    );
  });

  it("walks along the floor of that screen", async () => {
    page.skip(4000);
    await page.frames(120);
    assert.equal(bounds.y, floorOf(displays[1]));
  });

  it("falls to the floor of the screen Windows moved its window to", async () => {
    bounds = { ...bounds, x: 500, y: 200 };
    for (const f of page.intervals) await f();
    await page.frames(200);
    assert.ok(bounds.x < 1920);
    assert.equal(bounds.y, floorOf(displays[0]));
  });

  it("lands on the screen it is dropped over", async () => {
    press(bounds.x + 120, bounds.y + 200);
    page.handlers["petbox:pointermove"]({ screenX: 2600, screenY: 400 });
    await page.frames(3);
    page.handlers["petbox:pointerup"]({ screenX: 2600, screenY: 400 });
    await settle();
    await page.frames(200);
    assert.ok(bounds.x >= 1920);
    assert.equal(bounds.y, floorOf(displays[1]));
    assert.equal(page.stored("spot").screen.label, "Right");
  });

  it("moves again after the window drops a move", async () => {
    const x0 = bounds.x;
    press(x0 + 120, bounds.y + 200);
    hang = true;
    page.handlers["petbox:pointermove"]({ screenX: x0 + 300, screenY: 400 });
    await page.frames(3);
    hang = false;
    page.skip(1500);
    page.handlers["petbox:pointermove"]({ screenX: x0 + 400, screenY: 400 });
    await page.frames(3);
    assert.equal(bounds.x, x0 + 280);
    page.handlers["petbox:pointerup"]({ screenX: x0 + 400, screenY: 400 });
    await settle();
    await page.frames(200);
  });

  it("notifies when Claude waits, and when a long turn is done", async () => {
    await page.poll();
    const step = (over) => {
      session = { ...session, ...over, updatedAt: session.updatedAt + 1 };
      return page.poll();
    };
    await step({ status: "waiting", waitingFor: "permission prompt" });
    await step({ status: "done", waitingFor: undefined, lastTurnMs: 180000 });
    await step({ status: "working" });
    await step({ status: "done", lastTurnMs: 10000 });
    assert.deepEqual(notes, [
      'Claude needs you in Shop: permission prompt ("Fix the login bug")',
      'Claude finished in Shop after 3 min ("Fix the login bug")',
    ]);
  });

  it("shows each session and its task in the bubble when clicked", async () => {
    press(10, 10);
    await page.handlers["petbox:pointerup"]({ screenX: 10, screenY: 10 });
    const [row] = page.els.list.children;
    assert.ok(row.children.some((c) => c.textContent === "Fix the login bug"));
  });

  it("offers the next screen in its menu when there are two", async () => {
    page.handlers["petbox:contextmenu"]({ preventDefault() {} });
    await settle();
    assert.match(
      log.at(-1),
      /^menu Pet \| Hide pet .* \| Back to the corner \| Move to the next screen \| - \| Settings…$/,
    );
  });
});
