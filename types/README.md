# Claude Code's mod types

`claude-code.d.ts` declares the modules the mod imports (`claude-code` and `claude-code/testing`). It is written by Claude Code itself, so it is not in the repository: `npm run typecheck` and the editor need a copy here first.

To get one, ask Claude Code to load its plugin-authoring skill (for example "use the plugin-authoring skill"). The skill names a `types/claude-code.d.ts` file in Claude Code's own folder; copy it here and run `npm run typecheck`. Do the same after Claude Code updates.
