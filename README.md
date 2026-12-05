# Desk Pet

A pixel pet that floats on the desktop and shows what Claude Code is doing.

- `app/index.html`: the Desk Pet app, published as an artifact and installed from the Claude desktop app.
- `desk-pet-feed/`: the Claude Code mod that writes each session's activity to `~/.claude/pets/sessions/<id>.json`, and the `make-pet` skill.
- `tests/`: the app's tests, which run its page script in Node, and the check that the make-pet checker agrees with the app.

## Install

Desk Pet has two parts: the mod, which tells it what Claude Code is doing, and the app, which floats on your desktop.

### 1. The mod

At the prompt of a Claude Code terminal session:

```
/plugin install desk-pet-feed --marketplace jdias95/desk-pet
```

Answer `y` to add the marketplace, then press Enter for the user scope, so every session reports to the pet. From a shell instead:

```
claude plugin install desk-pet-feed --marketplace jdias95/desk-pet
```

In the Claude desktop app, where `/plugin` does not run: click + next to the prompt box, then Plugins, Add marketplace with `jdias95/desk-pet`, then Add plugin.

The mod also brings the `make-pet` skill: ask Claude Code to make you a desk pet.

### 2. The app

The app reads the mod's files, which needs the desktop app's "full-access" permission. Claude grants that only to an artifact from your own organization, so publish your own copy:

1. Download [`app/index.html`](app/index.html).
2. In the Claude desktop app, attach it to a chat and ask: "Publish this file as an artifact called Desk Pet, with the desktop capability and the sample capability with images." Images let Make a pet draw from a picture you add; without them it draws from words alone.
3. In the artifact's menu, choose Install as app. Open the app and press Start floating, then allow what it asks for.

Each new version you publish asks for its permissions again, so press Start floating after an update.

## Tests

```
npm test
claude plugin test desk-pet-feed
```

The first runs the app's tests; the second runs the mod's, in Claude Code's own test kit.

## Seeing the pets

```
npm run sheet -- [pet.json ...]
```

Draws every mood of the built-in pets, and of any drawn-pet files named, into `sheet.png`: a quick look at a pet without opening the app.

## Formatting

Prettier formats every file with its default style. Run `npm install` once, then:

```
npm run format
npm run format:check
```

The first rewrites the files; the second only lists the ones that need it.

## Linting

```
npm run lint
```

ESLint checks the app's script inside `app/index.html` (browser globals), the tests and the make-pet checker (Node globals), and the mod's TypeScript (typescript-eslint's strict rules). `eslint.config.mjs` holds the setup.

## Type-checking

```
npm run typecheck
```

`tsconfig.json` checks the mod against Claude Code's mod API, a copy of which is in `types/` (its README says how to update it).
