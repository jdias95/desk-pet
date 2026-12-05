---
name: sweep
description: Comb through one existing area of the Desk Pet codebase for improvements. Reports unused code, duplication, misplaced code, outdated patterns, unclear names, unnecessary abstraction, type gaps, and weak tests as a ranked list, then fixes the ones the user approves in small, verified groups. Use when the user says /sweep <area>, asks to review, audit, modernize, or clean up existing code, or asks what could be improved in a part of the project.
---

# Sweep one area of the codebase

Review existing code, not a diff. The area is `$ARGUMENTS`: `app/index.html` (or a part of its script), `desk-pet-feed/hooks`, `desk-pet-feed/skills/make-pet`, `tests`, or `tools`. Keep it small enough that every file is read in full. With no area given, sweep the whole project: it is small enough to read end to end, but read `app/index.html` in parts and keep its findings grouped by part (layout and style, pet drawing, session feed, settings, Make a pet).

## 1. Load the rules

Read `README.md` and, for the area, any skill or README beside it (`desk-pet-feed/skills/make-pet/SKILL.md`, `types/README.md`). Those are the standard for this sweep. Judge the code against them, not against general taste.

## 2. Collect the tool findings for the area

```bash
npm run lint          # ESLint: app script, tests, checker, mod TypeScript
npm run typecheck     # tsc against Claude Code's mod API in types/
npm run format:check  # Prettier
npm run coverage      # node --test with coverage of the page script and checker
```

- Note which functions or files in the area have no tests, or low coverage.
- The mod's own tests run with `claude plugin test desk-pet-feed`; run it if the area touches `desk-pet-feed/hooks`, and say so if it cannot run here.
- `tests/check-pet.test.mjs` checks that the make-pet checker agrees with the app: a change to the drawn-pet format must keep both in step.

## 3. Read every file and review it

Look for these kinds of improvement, roughly in this order of value:

1. **Correctness and trust boundaries.** Session files and drawn-pet files are input from disk: unchecked shapes, missing bounds, errors that are swallowed, races between the mod's writes and the app's reads. Flag these first. If one looks like a real bug, stop and tell the user before continuing.
2. **Dead code.** Unreachable branches, parameters that are always the same value, options nobody sets, compatibility paths for formats that never shipped, commented-out code.
3. **Duplication and misplaced code.** Logic repeated between the app, the checker, the sheet tool and the tests that should be shared or kept in step on purpose; a generic helper with one caller.
4. **Unnecessary abstraction.** Wrappers or indirection with a single caller and no testing value.
5. **Outdated patterns.** Anything that predates current browser, Node and TypeScript idioms. Modernize only where the result is clearer, not just newer.
6. **Performance.** Work repeated every animation frame or poll that could be cached, redraws that could be skipped, timers that keep running when nothing changes.
7. **Readability.** Vague names, long functions that mix levels of abstraction, deep nesting where guard clauses would do, boolean parameters that should be named options, comments that restate code or have gone stale.
8. **Types.** `any`, unchecked casts, non-null assertions in the mod; missing JSDoc shapes where the app script passes loosely shaped objects around.
9. **Tests.** Untested behavior, especially failure paths.

## 4. Report before changing anything

Present the findings as a ranked table: priority, `file:line` link, what is wrong, the proposed change, and the risk (behavior change or pure refactor). Group related findings so each group is one coherent fix. Keep it honest: a short list of real improvements beats a long list of preferences. Say so if the area is already in good shape.

Then ask which groups to apply (all, a selection, or none). If the user already asked for the fixes along with the sweep, apply the groups that are pure refactors or clear bug fixes, and ask only about the ones that change behavior a user would notice.

## 5. Apply the approved groups one at a time

For each group:

- Make the change completely: update every consumer, and remove the code it makes unused along with that code's tests.
- Change behavior only where a finding said so. A refactor must not change what callers observe, and the existing tests should pass unchanged. If a test has to change during a pure refactor, the test was coupled to the implementation: say so in the report.
- Run `npm test` (and the mod's tests for hook changes), then `npm run format` on the changed files.

After the last group, run `npm run lint`, `npm run typecheck`, `npm run format:check` and `npm test`, and report what changed, which checks ran, which were skipped and why, and any findings left for later. Do not commit unless the user asks. When they do, make one commit per group on `main`.
