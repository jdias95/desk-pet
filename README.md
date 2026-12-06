# Desk Pet

A pixel pet that floats on the desktop and shows what Claude Code is doing.

![The five built-in pets in each of their moods](docs/moods.png)

## What the pet shows

The pet takes the mood of the most urgent of your Claude Code sessions:

| Mood    | When                                                 |
| ------- | ---------------------------------------------------- |
| Working | Claude is busy                                       |
| Waiting | Claude needs a permission or an answer from you      |
| Done    | A turn just finished                                 |
| Oops    | A turn hit an error                                  |
| Idle    | Nothing is running, so the pet wanders about         |
| Asleep  | Nothing has happened for a while (15 min by default) |

Drag the pet anywhere and it drops to the bottom of the screen. Click it for a list of sessions, right-click for options, or press Alt+Shift+P to hide and show it.

## Requirements

- The Claude desktop app, which installs the pet as an app of its own.
- Claude Code, with plugins, for the mod that reports each session.

## Install

Desk Pet has two parts: the mod, which tells the pet what Claude Code is doing, and the app, which floats on your desktop.

### 1. The mod

At the prompt of a Claude Code terminal session:

```
/plugin install desk-pet-feed --marketplace jdias95/desk-pet
```

Answer `y` to add the marketplace, then press Enter for the user scope, so every session reports to the pet. To do it from a shell instead:

```
claude plugin install desk-pet-feed --marketplace jdias95/desk-pet
```

`/plugin` does not run in the Claude desktop app. There, click + next to the prompt box, choose Plugins, then Add marketplace with `jdias95/desk-pet`, then Add plugin.

### 2. The app

The app reads the mod's files, so it needs the desktop app's "full-access" permission. Claude grants that only to an artifact from your own organization, so publish your own copy:

1. Download [`app/index.html`](app/index.html).
2. In the Claude desktop app, attach it to a chat and ask: "Publish this file as an artifact called Desk Pet, with the desktop capability and the sample capability with images." Images let Make a pet draw from a picture you add. Without them it draws from words alone.
3. In the artifact's menu, choose Install as app. Open the app, press Start floating, and allow what it asks for.

Each new version you publish asks for its permissions again, so press Start floating after an update.

## Your own pets

Make a pet in the app's settings, or ask Claude Code to make you a desk pet (the mod brings the `make-pet` skill). Either way the pet is saved in `~/.claude/pets/packs`, one folder per pet, and you choose it under Pet in the app's settings.

That folder also takes Aseprite sprite-sheet exports and Shimeji folders. The app writes a README there that describes each form. Press Reload pets after adding or changing one.

## What stays on your computer

The mod writes one small file per session to `~/.claude/pets/sessions`. Each file holds the session's status, the tool it is running, its project folder's name, and the start of your latest prompt. Nothing in the mod sends these files anywhere. The app reads them and deletes each one a day after its session last wrote to it.

Make a pet sends your description, and any picture you add, to Claude to draw the pet.

## Troubleshooting

- **The pet never changes mood.** Check that the mod is installed at the user scope. If a session cannot write its file, its status line starts with `desk pet: cannot share activity` and says why.
- **The app says it cannot read your files.** It is a copy from outside your organization. Publish your own copy, as in step 2 above.
- **The pet stopped after an update.** Open the app and press Start floating again.
- **A pet you added is missing.** Press Reload pets. The settings list any pet that could not be loaded, and say why.

## Uninstall

```
claude plugin uninstall desk-pet-feed
```

Then uninstall the Desk Pet app like any other app, and delete `~/.claude/pets` to remove the session files and your pets.

## Development

The repository holds three parts:

- `app/index.html`: the app.
- `desk-pet-feed/`: the mod, plus the `make-pet` skill.
- `tests/`: the app's tests, which run its page script in Node.

Run `npm install` once. After that:

| Command                            | What it does                                                                                                |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `npm test`                         | Runs the app's tests                                                                                        |
| `npm run coverage`                 | Runs them with a coverage report                                                                            |
| `claude plugin test desk-pet-feed` | Runs the mod's tests, in Claude Code's own test kit                                                         |
| `npm run lint`                     | Checks the code with ESLint                                                                                 |
| `npm run format`                   | Formats every file with Prettier (`format:check` only lists them)                                           |
| `npm run typecheck`                | Type-checks the mod (needs a copy of Claude Code's mod types first: see [types/README.md](types/README.md)) |
| `npm run sheet -- [pet.json ...]`  | Draws every mood of the built-in pets, and of any pets named, into `sheet.png`                              |

## License

MIT. See [LICENSE](LICENSE).
