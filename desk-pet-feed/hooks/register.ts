import type { EngineInterface, Register, Timer } from "claude-code";

// Each session writes only its own file, so sessions never race each other:
//   ~/.claude/pets/sessions/<sessionId>.json
// The floating pet app lists that folder and reads every file in it.
// While a session is working or waiting it rewrites its file once a minute
// (aliveAt), so the pet can tell a killed session from a long tool call.

type PetStatus = "idle" | "working" | "waiting" | "done" | "error";

type Activity = {
  v: 1;
  sessionId: string;
  project: string;
  status: PetStatus;
  waitingFor?: string;
  tool?: string;
  // The start of the person's latest prompt, so sessions in one project can be told apart.
  task?: string;
  turnStartedAt?: number;
  lastTurnMs?: number;
  // When the status last changed.
  updatedAt: number;
  // When the session last said it was still there.
  aliveAt: number;
};

const TASK_LENGTH = 60;
const BEAT_MS = 60_000;

// The desktop app keeps sessions warm in folders named spare-<id> until a
// person picks a project; those are not anyone's work yet.
const SPARE_FOLDER = /^spare-/;

// A session started on the computer rather than in a project runs in a folder
// the desktop app names scratch-<date>-<id>; the feed shows it as no project.
const SCRATCH_FOLDER = /^scratch-\d{4}-\d{2}-\d{2}(?:-[^\\/]*)?$/;
const NO_PROJECT = "No project";

// Notes the app adds to a prompt, such as <system-reminder>…</system-reminder>,
// are not what the person asked for.
const ADDED_NOTE = /<([a-z][\w-]*)\b[^>]*>[\s\S]*?<\/\1>/g;

// The last activity this session wrote, and the heartbeat while it is busy;
// both start over when the mod reloads.
let current: Activity | null = null;
let beat: Timer | null = null;

function taskOf(text: string): string | undefined {
  const line =
    text.replace(ADDED_NOTE, "").trim().split(/\r?\n/)[0]?.trim() ?? "";

  if (line === "") {
    return undefined;
  }

  return line.length > TASK_LENGTH
    ? `${line.slice(0, TASK_LENGTH - 1)}…`
    : line;
}

function baseName(path: string): string {
  return (
    path
      .replace(/[\\/]+$/, "")
      .split(/[\\/]/)
      .pop() ?? path
  );
}

// Mods have no os.homedir(). The plugin's data folder always lives under
// ~/.claude, and its root does too unless it is loaded from another folder
// (CLAUDE_CODE_PLUGIN_DIRS), so the home folder is whatever comes before
// that segment of either path.
let sessionsDir: string | null = null;

function claudeHomeIn(path: string): string | undefined {
  const normal = `${path.replaceAll("\\", "/")}/`;
  const at = normal.indexOf("/.claude/");

  return at === -1 ? undefined : normal.slice(0, at);
}

async function petsDir($: EngineInterface): Promise<string> {
  if (sessionsDir !== null) {
    return sessionsDir;
  }

  const home =
    claudeHomeIn($.plugin.root) ??
    claudeHomeIn((await $.process.hookEnv()).CLAUDE_PLUGIN_DATA ?? "");

  if (home === undefined) {
    throw new Error(`cannot find ~/.claude from ${$.plugin.root}`);
  }

  sessionsDir = `${home}/.claude/pets/sessions`;

  return sessionsDir;
}

// Never lets the pet's feed break the session; the status line says why the pet cannot see it.
async function report(
  $: EngineInterface,
  change: Partial<Activity>,
): Promise<void> {
  try {
    await writeActivity($, change);
  } catch (error: unknown) {
    cannotShare($, error);
  }
}

function cannotShare($: EngineInterface, error: unknown): void {
  $.ui.status(`desk pet: cannot share activity: ${String(error)}`);
}

async function writeActivity(
  $: EngineInterface,
  change: Partial<Activity>,
): Promise<void> {
  const sessionId = await $.session.id();
  // Read the folder every time: the desktop app starts sessions ahead of time
  // in a spare folder and moves them to the project the person picks.
  const folder = baseName(await $.session.cwd());

  if (SPARE_FOLDER.test(folder)) {
    return;
  }

  const project = SCRATCH_FOLDER.test(folder) ? NO_PROJECT : folder;

  if (current !== null && current.sessionId !== sessionId) {
    // The process now runs another conversation: the old one is gone.
    await forget($, current.sessionId);
  }

  const now = await $.clock.now();
  const base: Activity = current ?? {
    v: 1,
    sessionId,
    project,
    status: "idle",
    updatedAt: now,
    aliveAt: now,
  };
  const merged: Activity = { ...base, ...change, project };
  const isSame = current !== null && sameContent(current, merged);

  current = {
    ...merged,
    updatedAt: isSame ? merged.updatedAt : now,
    aliveAt: now,
  };
  pace($);

  if (isSame) {
    return;
  }

  await save($, current);
}

const sameContent = (a: Activity, b: Activity): boolean =>
  JSON.stringify({ ...a, updatedAt: 0, aliveAt: 0 }) ===
  JSON.stringify({ ...b, updatedAt: 0, aliveAt: 0 });

async function save($: EngineInterface, activity: Activity): Promise<void> {
  await $.fs.write(
    `${await petsDir($)}/${activity.sessionId}.json`,
    JSON.stringify(activity),
  );
}

// Beats only while the pet would show the session as busy.
function pace($: EngineInterface): void {
  const isBusy = current?.status === "working" || current?.status === "waiting";

  if (isBusy && beat === null) {
    beat = $.clock.every(BEAT_MS, () => {
      void heartbeat($);
    });
  } else if (!isBusy && beat !== null) {
    beat.cancel();
    beat = null;
  }
}

async function heartbeat($: EngineInterface): Promise<void> {
  try {
    const now = await $.clock.now();

    // Read the activity after the clock: while it was asked, a turn may have
    // finished or the session ended, and a stale copy would undo that.
    if (current === null || beat === null) {
      return;
    }

    current = { ...current, aliveAt: now };
    await save($, current);
  } catch (error: unknown) {
    cannotShare($, error);
  }
}

async function forget($: EngineInterface, sessionId: string): Promise<void> {
  current = null;
  pace($);

  try {
    await $.fs.remove(`${await petsDir($)}/${sessionId}.json`);
  } catch {
    // Already gone: never written, or deleted by the pet app a day after its last beat.
  }
}

// A session shows up once it does something, not when it starts, so one the
// desktop app started ahead of time and never used stays out of the feed.
export const register: Register = (on) => {
  on("turn.start", async ($, e, next) => {
    const result = await next(e);

    if (e.agentId === undefined) {
      // A continued turn has no text: keep the task it continues.
      const task = taskOf(e.text);
      await report($, {
        status: "working",
        tool: undefined,
        waitingFor: undefined,
        turnStartedAt: await $.clock.now(),
        ...(task === undefined ? {} : { task }),
      });
    }

    return result;
  });

  on("tool.call", async ($, e, next) => {
    await report($, { status: "working", tool: e.tool, waitingFor: undefined });

    return next(e);
  });

  on("session.state", async ($, e, next) => {
    const result = await next(e);

    if (e.status === "waiting") {
      await report($, { status: "waiting", waitingFor: e.waitingFor });
    } else if (e.status === "busy") {
      await report($, { status: "working", waitingFor: undefined });
    } else if (current?.status === "working" || current?.status === "waiting") {
      // Idle after a turn keeps "done" or "error" from turn.complete; the pet
      // shows those for a while and then falls asleep on its own.
      await report($, {
        status: "idle",
        tool: undefined,
        waitingFor: undefined,
      });
    }

    return result;
  });

  on("turn.complete", async ($, e, next) => {
    const result = await next(e);

    if (e.agentId === undefined) {
      const status: PetStatus =
        e.reason === "answer"
          ? "done"
          : e.reason === "aborted"
            ? "idle"
            : "error";
      await report($, {
        status,
        tool: undefined,
        waitingFor: undefined,
        lastTurnMs: e.durationMs,
      });
    }

    return result;
  });

  on("session.end", async ($, e, next) => {
    const result = await next(e);
    await forget($, e.sessionId);

    return result;
  });
};
