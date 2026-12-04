// Draws the moods of Desk Pet's built-in pets, and of any drawn-pet files
// named, into sheet.png: one row per pet, at the size each shows on screen.
//   npm run sheet -- [pet.json ...]
import { readFileSync, writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";
import { loadPage } from "../tests/page.mjs";

const OUT = "sheet.png";
const FRAMES = [
  ["idle", 1],
  ["idle", 0],
  ["walk", 1],
  ["work", 0],
  ["work", 1],
  ["waiting", 0],
  ["done", 2],
  ["error", 1],
  ["sleep", 0],
  ["drag", 0],
];
const CELL = 144, // 18 x 18 frames at 8x; 36 x 36 frames at 4x
  GAP = 12,
  BACK = [0xee, 0xee, 0xee];

const { api } = await loadPage();
const pets = [
  ...api.BUILT_IN,
  ...process.argv.slice(2).map((path) => {
    const spec = JSON.parse(readFileSync(path, "utf8"));
    return { name: spec.pet?.name ?? path, ...api.checkGrid(spec.grid) };
  }),
];

// One frame as RGB pixels, through a canvas context that records what is drawn.
function frame(pet, tag, t) {
  const size = (pet.grid.length / 15) * 18;
  const px = new Map();
  const ctx = {
    fillStyle: "",
    clearRect: () => px.clear(),
    fillRect(x, y, w, h) {
      for (let yy = y; yy < y + h; yy++)
        for (let xx = x; xx < x + w; xx++)
          if (xx >= 0 && yy >= 0 && xx < size && yy < size)
            px.set(yy * size + xx, this.fillStyle);
    },
  };
  api.drawBuiltIn(ctx, pet, tag, t);
  return { size, px };
}

const W = FRAMES.length * (CELL + GAP) + GAP,
  H = pets.length * (CELL + GAP) + GAP;
const img = Buffer.alloc(W * H * 3);
for (let i = 0; i < img.length; i += 3) img.set(BACK, i);
pets.forEach((pet, row) =>
  FRAMES.forEach(([tag, t], col) => {
    const { size, px } = frame(pet, tag, t),
      s = CELL / size;
    const ox = GAP + col * (CELL + GAP),
      oy = GAP + row * (CELL + GAP);
    for (const [at, colour] of px) {
      const rgb = [1, 3, 5].map((i) => parseInt(colour.slice(i, i + 2), 16));
      const x = at % size,
        y = Math.floor(at / size);
      for (let yy = 0; yy < s; yy++)
        for (let xx = 0; xx < s; xx++)
          img.set(rgb, ((oy + y * s + yy) * W + ox + x * s + xx) * 3);
    }
  }),
);

// A plain RGB PNG.
const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const head = Buffer.alloc(4),
    tail = Buffer.alloc(4),
    body = Buffer.concat([Buffer.from(type), data]);
  head.writeUInt32BE(data.length);
  tail.writeUInt32BE(crc(body));
  return Buffer.concat([head, body, tail]);
};
const header = Buffer.alloc(13);
header.writeUInt32BE(W, 0);
header.writeUInt32BE(H, 4);
header[8] = 8; // bits per channel
header[9] = 2; // RGB
const raw = Buffer.alloc((W * 3 + 1) * H);
for (let y = 0; y < H; y++)
  img.copy(raw, y * (W * 3 + 1) + 1, y * W * 3, (y + 1) * W * 3);
writeFileSync(
  OUT,
  Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]),
);
console.log(`Wrote ${OUT}: ${pets.map((p) => p.name).join(", ")}`);
