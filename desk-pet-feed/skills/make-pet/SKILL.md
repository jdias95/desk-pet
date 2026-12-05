---
name: make-pet
description: Make a new Desk Pet with the person. Talks through what the pet looks like, draws it as pixel art in Desk Pet's drawn-pet format, checks it, and saves it to ~/.claude/pets/packs so the floating Desk Pet app can use it. Use when the person asks to make, create, draw or design a desk pet, or to change one they made.
---

# Make a Desk Pet

Desk Pet is a pixel pet that floats on the desktop and shows what Claude Code is doing. Each pet is a folder in `~/.claude/pets/packs/<folder>/` (the person's home folder, `%USERPROFILE%` on Windows). A pet you make is one file there, `pet.json`. Desk Pet animates it in every mood by itself: idle, walking, working at a laptop, waiting, done, error, asleep and held.

## 1. Talk about the pet

Ask what the pet is in one short message, unless they already said: what kind of creature or thing, its main colours, one or two features that make it theirs (a scarf, a horn, spots), and a name. Offer a guess for anything they leave open, and draw it when they are happy; don't make it a questionnaire.

## 2. Draw it

```json
{
  "pet": { "name": "Hoot", "kind": "Owl", "speed": 70 },
  "grid": {
    "pal": {
      "o": "#2b2233",
      "f": "#5b7fd6",
      "d": "#3e5aa8",
      "l": "#dfe7ff",
      "y": "#f6c445"
    },
    "rows": ["30 strings", "of 32 characters each"],
    "eyes": { "y": 8, "l": 8, "r": 20 },
    "tail": null,
    "arms": false
  }
}
```

- `rows` is exactly 30 strings of exactly 32 characters. `.` is see-through; every other character must be a key of `pal`.
- `pal` maps single lowercase letters to `#rrggbb` colours. `o` is the dark outline, `#2b2233`: outline the whole body with it. Give `d`, a darker body shade (closed eyelids), and `l`, a light shade (paws on the laptop, unless `paws` says otherwise).
- The pet faces the viewer from the front and fills most of the grid: ears, horns or a hat in the top rows, feet on the last row. Keep a clear silhouette and 3 to 8 colours; there is room for shading, stripes, cheeks, a belly and a nose. It shows at 3 screen pixels per grid pixel. A symmetric pet is easiest to draw as the left 16 characters of each row, mirrored for the right.
- Don't draw eyes. Desk Pet draws them as 4 x 4 squares at rows `y` to `y+3`, columns `l` to `l+3` and `r` to `r+3`, counting from 0. Put them on the face and keep those cells, and one cell around them, the face colour. `y` is 2 to 24, `l` 1 to 23, and `r` at least `l + 6` and at most 26. Add `"c": "#rrggbb"` to `eyes` only for glowing eyes, such as a robot's.
- Don't draw a tail. For a pet with one, give `"tail": { "c": "#rrggbb", "tip": "#rrggbb" }` and Desk Pet wags it on the right side; otherwise `null`. The tail joins the body at column 29 on rows 21 to 23, so give a pet with a tail a body that reaches column 29 there, its outline in that column.
- While working, Desk Pet puts a laptop over rows 22 to 29, columns 8 to 23, so keep the face above row 22.
- Two paws tap the laptop's top edge while it works: 2 x 2 squares at columns 10 to 11 and 20 to 21, rows 20 to 23, in `l`. Make them match the body; a pet shouldn't grow limbs it doesn't have:
  - `"paws": null` for a pet with no arms: a slime, a fish, a snake, a ghost.
  - `"paws": { "c": "#rrggbb" }` when `l` is the wrong colour for them: a robot's metal or lights, a bird's wing tips.
  - Leave `paws` out when `l` paws suit it.
- Always give `arms`, so the paws never add limbs to arms already drawn:
  - `"arms": false` when no arms show beside the laptop: none drawn, or front legs at the bottom, behind it (a sitting cat).
  - `"arms": true` when arms or hands are drawn on the body: a person, a standing bear, a robot with arms. Then also give `"work"`: rows to swap in while it works, keyed by row number from 0, each a full row of the grid's width. Only the rows that change: `"work": { "18": "...", "19": "..." }`. Erase the arms where they rest and draw them reaching down and in to the paws, so the pet has two arms in every mood. Without `work`, Desk Pet leaves the paws off and the pet types with its arms at its sides.
- `work` suits any other change to the working pose too.
- `speed` (10 to 300, pixels a second) is optional: a snail is slow, a puppy is quick.
- Pets drawn earlier at 16 x 15 still load, with eyes 2 x 2 and every limit halved. Draw new pets at 32 x 30; to change an old one, redraw it at 32 x 30.

### Make it clean and cute

- **Silhouette first.** Filled in solid, it should still read as its kind: give it the one shape that says what it is (long ears, a beak, a horn, a round blob) and keep it apart from the other pets.
- **Big head, small body.** The head is a third to a half of its height; tiny limbs, round corners, a plush feel.
- **Eyes low and wide on the face**, with the nose and mouth just under them. Features set high look older.
- **Blush:** a 2 to 3 pixel pink patch under each eye, in a light warm pink, is the cheapest way to make it cute.
- **One light, from the top left.** Shade the lower right with `d` and put a highlight on the upper left. Don't run shade all around the outline ("pillow shading"); it looks flat.
- **Shift hue in the shades,** not only brightness: the shadow cooler or redder, the highlight warmer, as in `#5fd36a` → `#2c9a5e` shade, `#dcf8b4` highlight.
- **Lines inside the body,** between legs or around a belly, in `d` rather than `o`; keep `o` for the outer edge.
- **Smooth curves:** stair steps that change length gradually (3, 2, 1, 1, 2, 3), no doubled corners, no lone stray pixels. Two bands of colour shouldn't end on the same row or column ("banding").
- Every pixel should have a job. At this size, less detail reads better.

## 3. Check it

Write the file to a scratch location first, then run the checker that sits next to this skill file, in this skill's base directory:

```
node "<this skill's base directory>/check-pet.mjs" <path to pet.json>
```

It prints the pet as text with its eyes in place, or each rule the file breaks. Fix what it reports and check again. A file that passes may still get a **Worth a look** list under the preview: eyes off the face colour, eyes behind the laptop, a tail with nothing to join, gaps in the outline, lone pixels, too many colours, or a missing `d` or `l`. Fix each one unless it is a deliberate detail, such as a rivet or a tabby mark, and check again. Show the person the preview and adjust until they like it.

## 4. Save it

Save the checked file as `~/.claude/pets/packs/<folder>/pet.json`, the folder being the name in lowercase with dashes (`hoot`, `sir-pounce`). Don't overwrite a folder that exists unless they asked to change that pet: pick `hoot-2` instead.

Then tell them how to see it: in Desk Pet's settings window (right-click the pet, then Settings), press **Reload pets** and pick it under Pets. If the pet is floating, it uses the new pet after Desk Pet is opened again.
