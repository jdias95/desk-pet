// Runs Desk Pet's page script in Node with small stand-ins for the DOM and the
// desktop API, and hands back the script's own functions for the tests.
import { readFileSync } from "node:fs";
import { compileFunction } from "node:vm";

const PAGE = new URL("../app/index.html", import.meta.url);

// What the tests reach inside the script.
const EXPOSED = [
  "BUILT_IN",
  "bakeBuiltIn",
  "drawBuiltIn",
  "checkGrid",
  "warningsOf",
  "loadPack",
  "roster",
  "views",
  "renderPets",
  "drawPet",
  "firstJson",
  "DRAW_EXAMPLES",
  "slugOf",
  "savePet",
  "readSessions",
  "cleanActivity",
  "moodOf",
  "alertsBetween",
  "alertText",
  "listed",
  "statusLine",
  "toolLabel",
];

// The page with everything but its script blanked out, so each character of the
// script keeps its place in the file and coverage lines up with app/index.html.
const script = (html) => {
  const tag = '<script type="module">';
  const start = html.indexOf(tag) + tag.length;
  const end = html.indexOf("</script>", start);
  const blank = (text) => text.replace(/[^\n]/g, " ");
  const body = html.slice(start, end);
  // The script is one block, so its names stay out of the global scope; open it
  // up by blanking its outer braces.
  const open = body.indexOf("{"),
    close = body.lastIndexOf("}");
  return (
    blank(html.slice(0, start)) +
    body.slice(0, open) +
    " " +
    body.slice(open + 1, close) +
    " " +
    body.slice(close + 1)
  );
};

export const settle = async (rounds = 10) => {
  for (let i = 0; i < rounds; i++) await new Promise((r) => setImmediate(r));
};

// desktop: the API claude.use('desktop') resolves, or null for the page in a browser.
// storage: localStorage's starting values, without the "deskpet." prefix.
// html: another copy of the page, such as an older version; expose: what to hand back from it.
export async function loadPage({
  desktop = null,
  sample = null,
  storage = {},
  html = readFileSync(PAGE, "utf8"),
  expose = EXPOSED,
} = {}) {
  const els = {},
    handlers = {},
    intervals = [],
    polls = [];
  let raf = [],
    now = 0;
  const makeEl = (id = "", tag = "div") => {
    const e = {
      id,
      tag,
      children: [],
      parentElement: null,
      style: {
        setProperty(k, v) {
          this[k] = v;
        },
      },
      attrs: {},
      dataset: {},
      hidden: id === "bubble",
      textContent: "",
      className: "",
      width: 0,
      height: 0,
      offsetWidth: 230,
      offsetHeight: 80,
      value: "",
      classList: { add() {}, remove() {} },
      append(...c) {
        for (const x of c) x.parentElement = this;
        this.children.push(...c);
      },
      replaceChildren(...c) {
        this.children = [];
        this.append(...c);
      },
      setAttribute(k, v) {
        this.attrs[k] = v;
      },
      focus() {},
      setPointerCapture() {},
      addEventListener(type, f) {
        handlers[`${id}:${type}`] = f;
      },
      getContext: () => ({ clearRect() {}, fillRect() {}, drawImage() {} }),
      toDataURL: () => "data:image/png;base64,AA==",
      closest: () => null,
    };
    return e;
  };
  const document = {
    getElementById: (id) => (els[id] ??= makeEl(id)),
    createElement: (tag) => makeEl("", tag),
    documentElement: makeEl("html"),
    body: makeEl("body"),
    addEventListener() {},
  };
  const stored = Object.fromEntries(
    Object.entries(storage).map(([k, v]) => [
      `deskpet.${k}`,
      JSON.stringify(v),
    ]),
  );
  const sandbox = {
    document,
    localStorage: {
      getItem: (k) => stored[k] ?? null,
      setItem: (k, v) => {
        stored[k] = v;
      },
    },
    matchMedia: () => ({ matches: false }),
    performance: { now: () => now },
    requestAnimationFrame: (f) => raf.push(f),
    setInterval: (f) => intervals.push(f),
    // Session polls come every 800 ms; the tests run them by hand.
    setTimeout: (f, ms) => {
      if (ms === 800) polls.push(f);
      return 0;
    },
    clearTimeout() {},
    addEventListener() {},
    innerWidth: 240,
    innerHeight: 230,
    screen: { availWidth: 1920, availHeight: 1040 },
    console,
    createImageBitmap: async () => ({ width: 64, height: 16 }),
    Blob: class {},
  };
  sandbox.window = sandbox;
  if (desktop || sample)
    sandbox.claude = {
      use: async (name) =>
        name === "desktop" ? desktop : name === "sample" ? sample : null,
    };

  // compileFunction, unlike new Function, puts nothing before the body, and
  // sourceURL names the page, so coverage tools can map the script to it.
  const run = compileFunction(
    `${script(html)}\nreturn { ${expose.join(", ")} };\n//# sourceURL=${PAGE.href}`,
    Object.keys(sandbox),
  );
  const api = run(...Object.values(sandbox));
  await settle();

  return {
    api,
    els,
    handlers,
    intervals,
    sandbox,
    stored: (key) => JSON.parse(stored[`deskpet.${key}`] ?? "null"),
    // Runs n animation frames, 16 ms apart.
    async frames(n) {
      for (let i = 0; i < n; i++) {
        now += 16;
        const queue = raf;
        raf = [];
        for (const f of queue) f(now);
        await settle(1);
      }
    },
    skip(ms) {
      now += ms;
    },
    // Runs every waiting session poll.
    async poll() {
      const queue = polls.splice(0);
      for (const f of queue) await f();
      await settle(5);
    },
  };
}

// A desktop whose files live in a Map: fs.exists, readFile, readdir, writeFile, mkdir, rm.
export function memoryFs(files = new Map()) {
  const norm = (p) => p.replace(/\/+$/, "");
  const removed = [];
  const fs = {
    exists: async (p) =>
      files.has(norm(p)) ||
      [...files.keys()].some((k) => k.startsWith(`${norm(p)}/`)),
    readFile: async (p, enc) => {
      if (!files.has(p)) throw new Error(`ENOENT: ${p}`);
      return enc ? files.get(p) : new Uint8Array([1]);
    },
    readdir: async (dir) => {
      const names = new Map();
      for (const k of files.keys()) {
        if (!k.startsWith(`${dir}/`)) continue;
        const [name, ...rest] = k.slice(dir.length + 1).split("/");
        names.set(name, rest.length > 0);
      }
      if (names.size === 0) throw new Error(`ENOENT: ${dir}`);
      return [...names].map(([name, isDirectory]) => ({
        name,
        isFile: !isDirectory,
        isDirectory,
        isSymbolicLink: false,
      }));
    },
    writeFile: async (p, data) => {
      files.set(p, data);
    },
    mkdir: async () => {},
    rm: async (p) => {
      removed.push(p);
      files.delete(p);
    },
  };
  return { fs, files, removed };
}
