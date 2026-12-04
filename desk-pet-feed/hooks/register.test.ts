import { expect, mock, test } from "claude-code/testing";
import type { On } from "claude-code";
import type { Engine } from "claude-code/testing";

const HOME = "C:/Users/pat";
const SESSIONS = `${HOME}/.claude/pets/sessions`;

type World = {
  files: Map<string, string>;
  removed: string[];
  statuses: (string | undefined)[];
  clock: ReturnType<typeof mock.clock>;
  session: { id: string; cwd: string };
  failWrites: boolean;
};

// The engine hands paths on in the system's own form.
const slashes = (path: string): string => path.replaceAll("\\", "/");

// Stands in for everything beneath the mod: the session, its folder, files and clock.
function world(on: On, cwd = "C:/Users/pat/code/shop"): World {
  const w: World = {
    files: new Map(),
    removed: [],
    statuses: [],
    clock: mock.clock(on, { now: 1_000_000 }),
    session: { id: "s1", cwd },
    failWrites: false,
  };
  on("session.id", () => ({ value: w.session.id }));
  on("session.cwd", () => ({ value: w.session.cwd }));
  on("process.hookEnv", () => ({
    value: { CLAUDE_PLUGIN_DATA: `${HOME}/.claude/plugins/data/desk-pet-feed` },
  }));
  on("fs.write", (_, e) => {
    if (w.failWrites) {
      throw new Error("EACCES: no writing here");
    }
    w.files.set(slashes(e.path), e.text);

    return { value: undefined };
  });
  on("fs.remove", (_, e) => {
    w.removed.push(slashes(e.path));
    w.files.delete(slashes(e.path));

    return { value: undefined };
  });
  on("ui.status", (_, e) => {
    w.statuses.push(e.text);

    return { value: undefined };
  });
  on("turn.start", (_, e) => ({ turnId: e.turnId }));
  on("turn.complete", () => ({ text: "" }));
  on("session.state", (_, e) => ({ status: e.status }));
  on("session.end", (_, e) => ({ sessionId: e.sessionId }));

  return w;
}

const activity = (w: World, id = w.session.id): Record<string, unknown> => {
  const text = w.files.get(`${SESSIONS}/${id}.json`);

  if (text === undefined) {
    throw new Error(`no file for ${id}`);
  }

  return JSON.parse(text) as Record<string, unknown>;
};

const start = ($: Engine, text: string) => $.turn.start({ text, turnId: "t1" });

test("a turn shows as working, with the prompt's first line as its task", async ($, on) => {
  const w = world(on);
  await start(
    $,
    "<system-reminder>notes the app added</system-reminder>\nFix the login bug\nand the tests too",
  );

  expect(activity(w)).toMatchObject({
    project: "shop",
    status: "working",
    task: "Fix the login bug",
    turnStartedAt: 1_000_000,
  });
});

test("a long task is cut to 60 characters", async ($, on) => {
  const w = world(on);
  await start($, "x".repeat(80));

  expect(activity(w).task).toBe(`${"x".repeat(59)}…`);
});

test("a session in a spare folder writes nothing", async ($, on) => {
  const w = world(on, "C:/Users/pat/AppData/Claude/spare-1234");
  await start($, "hello");

  expect(w.files.size).toBe(0);
});

test("a session in a scratch folder shows as no project", async ($, on) => {
  const w = world(on, "C:/Users/pat/AppData/Claude/scratch-2026-12-04-ab12");
  await start($, "hello");

  expect(activity(w).project).toBe("No project");
});

test("a finished turn shows done and how long it took, and idle keeps done", async ($, on) => {
  const w = world(on);
  await start($, "Fix it");
  await $.turn.complete({
    answer: "ok",
    durationMs: 4200,
    isAborted: false,
    turnId: "t1",
    reason: "answer",
  });
  await $.session.state({ status: "idle" });

  expect(activity(w)).toMatchObject({
    status: "done",
    lastTurnMs: 4200,
    task: "Fix it",
  });
});

test("waiting names what it waits on, and idle after waiting clears it", async ($, on) => {
  const w = world(on);
  await start($, "Fix it");
  await $.session.state({ status: "waiting", waitingFor: "permission prompt" });

  expect(activity(w)).toMatchObject({
    status: "waiting",
    waitingFor: "permission prompt",
  });

  await $.session.state({ status: "idle" });

  expect(activity(w).status).toBe("idle");
  expect(activity(w).waitingFor).toBeUndefined();
});

test("a busy session beats once a minute, and stops once it is done", async ($, on) => {
  const w = world(on);
  await start($, "Fix it");
  const startedAt = activity(w).updatedAt;

  await w.clock.advance(60_000);

  expect(activity(w)).toMatchObject({
    status: "working",
    updatedAt: startedAt,
    aliveAt: 1_060_000,
  });

  await $.turn.complete({
    answer: "ok",
    durationMs: 60_000,
    isAborted: false,
    turnId: "t1",
    reason: "answer",
  });
  const doneAt = activity(w).aliveAt;
  await w.clock.advance(180_000);

  expect(activity(w).aliveAt).toBe(doneAt);
});

test("a new conversation in the same process removes the old one's file", async ($, on) => {
  const w = world(on);
  await start($, "First");
  w.session.id = "s2";
  await start($, "Second");

  expect(w.removed).toEqual([`${SESSIONS}/s1.json`]);
  expect(activity(w, "s2").task).toBe("Second");
});

test("the end of the session removes its file", async ($, on) => {
  const w = world(on);
  await start($, "Fix it");
  await $.session.end({
    reason: "prompt_input_exit",
    sessionId: "s1",
    resume: { sessionId: "s1" } as never,
  });

  expect(w.files.size).toBe(0);
});

test("a file that cannot be written shows on the status line, and the turn goes on", async ($, on) => {
  const w = world(on);
  w.failWrites = true;
  const result = await start($, "Fix it");

  expect(result.turnId).toBe("t1");
  expect(w.statuses.at(-1)).toContain("desk pet: cannot share activity");
});
