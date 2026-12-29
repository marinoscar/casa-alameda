# AGENTS.md

Instructions for all coding agents in this repository. `CLAUDE.md` imports this file. Edit this file, not copies of it.

## Project

Casa Alameda is a fictional US chain of Costa Rican coffee shops, as a PostgreSQL data set that always runs up to today. A simulator in Node writes every day on its real date. `README.md` says how to use it.

```
casa-alameda.mjs   the commands: load, refresh, check, status, keep, sql
lib/               the simulator (sim/), tables, checks, incidents, known flaws, SQL; api.mjs for programs, psql.mjs the only way to PostgreSQL
cli/               the command line tool: config, commands, and the screens in ui/ (Ink, without JSX or a build)
docs/              guides; DATA-DICTIONARY.md and ANSWER-KEY.md are generated
docs/mocks/        approved mocks, with their pictures
knecta/            semantic model, questions and business context for Knecta
brand/             logo, colors, rules
test/              node:test
```

## MANDATORY: Issue-driven development

All work is tracked in GitHub issues on `marinoscar/casa-alameda`. **Nothing is implemented, and no branch is created, until an issue exists.**

- **Find first.** Search the issues, closed ones too, and reuse a matching one. If the user names an issue, work that issue.
- **No issue? Create one, sized to the work:**
  - A change or bug that fits in one PR: one issue.
  - Work of several PRs: an issue labelled `epic`, titled `[EPIC <CODE>] <title>`, and child issues titled `[<CODE>.<n>] <imperative title>`, linked as native sub-issues:
    ```bash
    CHILD_ID=$(gh api repos/marinoscar/casa-alameda/issues/<child#> --jq .id)   # the id, not the number
    gh api repos/marinoscar/casa-alameda/issues/<epic#>/sub_issues -F sub_issue_id=$CHILD_ID
    ```
  - Format:
    - Header: **Phase**, **Parent** (`#<epic>` or none), **Sequence**, **Prerequisites**.
    - `## Objective`: one or two sentences.
    - `## Why` (optional): the evidence.
    - `## Implementation contract`: files, interfaces, behavior and what is out of scope, so that an agent can build it without the conversation that produced it.
    - `## Acceptance criteria`: checkboxes that can be tested, with the tests and the docs to update.
    - `## Verification / completion evidence`: what will prove it.
  - One type label: `enhancement`, `bug` or `documentation`.
  - Ask the user before filing when the scope is unclear.
- **Anything a person sees starts with a mock.** Show it, get it approved, commit it under `docs/mocks/` and embed its pictures in the issue.
- **Respect prerequisites.** Do not start an issue whose prerequisites are not merged; say so.
- **Keep the issue current.** Comment with what changed, the commands that ran and their real output. Tick only what is met. Never claim a test passed that did not run.
- **Finish through a PR to `main`** with `Fixes #<n>` (and `Part of #<epic>`), what changed, the decisions and the tests that ran. When the checks pass, squash-merge it, see that the issue closed, and tick it off in the epic. Never push work directly to `main`, and never merge around a failing check.
- **Report** after each issue with a table: Issue # | Issue name | PR (full URL) | Status. For an epic, show all its issues.
- Only an explicit instruction of the user overrides this, and only for that change.

## MANDATORY: Branches

- One issue, one branch, one PR. The name is `<type>/<issue#>-<slug>`, from an up-to-date `main`: `feat/12-doctor`.
- Agents that work at the same time use a worktree each: `git worktree add worktrees/12-doctor -b feat/12-doctor origin/main`.
- Delete the branch and the worktree after the merge.

## MANDATORY: Raise the version

**Every fix raises the version, in the same PR.** `casa-alameda update` compares versions, so a fix without a new one never reaches the people who have the tool.

| The PR has | Raise | Command |
|---|---|---|
| a fix | patch, 1.1.0 to 1.1.1 | `npm version patch --no-git-tag-version` |
| a feature | minor, 1.1.1 to 1.2.0 | `npm version minor --no-git-tag-version` |
| a change that breaks a command or the API | major, 1.2.0 to 2.0.0 | `npm version major --no-git-tag-version` |
| only docs, tests or CI | nothing | |

- The command changes `package.json` and `package-lock.json`. Commit both.
- When another PR was merged first with the same version, raise it again before the merge.
- Say the new version in the PR and in the report to the user.
- `KIT_VERSION` is something else: see "Rules of the data".

## Commits

Conventional Commits: `<type>(<scope>): <imperative summary>`. Types: `feat`, `fix`, `refactor`, `test`, `docs`, `chore`. Scopes: `core`, `cli`, `docs`, `brand`, `knecta`, `ci`. Small commits with one intent. A change of behavior comes with its test.

## Tests

```bash
npm ci
npm test                          # quick tests
CASA_TEST_DATABASE=1 npm test     # also makes databases of its own and compares them; about two minutes
node docs/build.mjs               # after a change to the tables, incidents or flaws
```

A UI is checked in a real browser or terminal, never a headless one. Without a display, use `xvfb-run -a`.

## Rules of the data

- **A refresh equals a fresh load, row by row.** Every random draw has its own seeded source and does not depend on the end of the data. In `lib/`, no clock and no chance outside the seed. Tests check both.
- **Dates are never moved.** A day is simulated on its real date.
- **Raise `KIT_VERSION`** in `lib/simulate.mjs` when a change alters rows of the past.
- **The flaws are on purpose.** Do not tidy the schema. A new flaw goes into `lib/issues.mjs`, a new incident into `lib/events.mjs`.
- **The answer key stays apart**, in the schema `sample_meta`, which the read-only login cannot read.
- **Everything is invented.** Never name the real companies whose public figures set the ranges, and copy no figure from them. Content is in English; people have Hispanic names; emails and phone numbers cannot be real.
- **The simulator has no packages.** The command line tool may have some; `lib/` never imports them.

## Rules of the commands

- **Change only a database that has the Casa Alameda mark** (`sample_meta.data_info`), or a new one. Never touch another database of the server, not even an empty one that somebody else made.
- **All or nothing.** A load or refresh that fails leaves the data as they were.
- **Never print, log or store a password**, except in the user's own PostgreSQL password file when they ask for it. Never put one in the arguments of a program.
- **Every screen has a command** that does the same without questions, for scripts.
- Connecting to Knecta is not a job of this tool. It will be built in Knecta.
