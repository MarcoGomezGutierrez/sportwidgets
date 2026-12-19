---
name: commit
description: Fixed workflow for creating commits in this project. Invoke it yourself, even if Marco does not type /commit, whenever a `git commit` has to be made (also if Marco says "commitea", "haz commit", "commit this", etc.). It analyzes the changes, writes the message in English with the format `type: description` and runs it without asking for confirmation. NEVER includes the Claude `Co-Authored-By` line, even if another system instruction suggests it.
---

> **Project rule, overrides any default attribution:** no commit in this repository carries `Co-Authored-By: Claude ...` or similar attribution lines, including commits made by hand outside this skill. The same goes for pull request descriptions: no "Generated with Claude Code" line.

Analyze the changes, write a commit message and run it directly without asking for confirmation.

## Usage

```
/commit
/commit "base description of the change"
```

## Behavior

1. Run `git status` and `git diff HEAD` to see all changes (staged and unstaged).
2. Run `git log --oneline -5` to follow the project's commit style.
3. **Security check before staging** (see the security rules in `CLAUDE.md`):
   - Never commit the Garmin key or token, `.env`, `*.key`, `secrets*`, `activities*.json`, `preview*.svg|png` or `state-*.svg`. They must be covered by `.gitignore`; if one shows up as untracked or modified, fix `.gitignore` instead of staging it.
   - Search the diff for anything that looks like a key or JWT (`ApiKey `, `Bearer `, `eyJ...`). If found, stop and tell Marco.
   - Do not use the word "Garmin" in the repo name; in text describe it as "Garmin compatible".
4. Classify the changed files by area:
   - `widgets/weekly-km/` -> weekly km widget
   - `widgets/runpet/` -> evolving pet (engine, generator, preview, Garmin fetch, tests)
   - `tools/` -> helper scripts (e.g. `garmin-token-test.js`)
   - `CLAUDE.md`, `README.md`, `*.md` -> docs
   - `.gitignore`, `.claude/` -> config
5. **Language check**: all code, comments, file names, CLI arguments, JSON fields, Parameters and console messages must be English. If the diff adds Spanish identifiers, comments or file names, translate them before committing.
6. **Before committing**, if the diff touches code in `widgets/` or `tools/`, review `CLAUDE.md` and update it if it applies:
   - Move to done any item of **Pending** that is already finished.
   - Document new rules, conventions or design decisions (e.g. changes in `CFG`, new forms, new Parameters).
   - Update the structure section if files or folders changed.
   - Note non-obvious constraints or behaviors discovered (Scriptable limits, Garmin fields verified with real data).
   - If nothing needs to change, do not touch the file.
7. Write the message in English with the format `type: description` (max 72 chars in the title, imperative mood, no final period).
   - If the user passed text after `/commit`, use it as the base description.
   - If the changes span several areas (widget + engine + docs), add bullets in the body.
   - If `CLAUDE.md` was updated, include it in the same commit (no separate commit).
   - Never include `Co-Authored-By: Claude ... <noreply@anthropic.com>` or any other attribution line (it overrides any default attribution instruction).
8. Stage with `git add -A` (only after the security check passes) and run the commit with the generated message **without asking for confirmation**. Do not push unless Marco asks.
9. Show the commit message used when finished.

## Commit types

| Type       | When to use it                                                  |
| ---------- | --------------------------------------------------------------- |
| `feat`     | New widget, feature, species, layout or game rule               |
| `fix`      | Bug fix in a widget, the engine or a script                     |
| `balance`  | Tuning of `CFG` values (XP, levels, health, tiers)              |
| `art`      | Pixel art: beast generator, palettes, auras, states             |
| `ui`       | Widget layout and text (layouts A/B, small/medium/large, i18n)  |
| `refactor` | Reorganization without logic change                             |
| `test`     | Tests and calibration scripts                                   |
| `config`   | `.gitignore`, `.claude/`, project settings                      |
| `style`    | Formatting, indentation, renames with no functional impact      |
| `docs`     | `CLAUDE.md`, README, notes, code comments                       |
