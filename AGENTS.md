# AGENTS.md — Sonny's Dino Island

Read this file before starting any work on this repo. It is the pipeline's
standing instruction set: the roles, the evidence rules, and the learnings
from past work. New learnings go in this file (code gotchas go in
`docs/KNOWN_GOTCHAS.md`) in the same pull request as the work that taught
them. Version 1.1 — 29 Nov 2026 (incorporating Codex Antigravity review 29 Nov 2026).

Antigravity (desktop app on the Mac, NOT MausBot) is a branch implementer for this repo, alongside Neon in AI Studio. Muse is coordinator and verifier, and sole writer of the Sonny Island Control Register. Tab B is the independent reviewer — it never authors code it audits, and an Orchestrator planner reviewing its own executor is still the builder's own check, not independent verification. Live evidence collection (tests, builds, play clips) is assigned to the authorised executor or verifier for that task, so the read-only reviewer can judge the evidence.

## 1. Read first, in this order

1. `docs/project-dna.md` — what the game is and is not.
2. `docs/ARCHITECTURE.md` and `docs/CONTRACTS.md` — the system and its
   contracts. Do not invent a replacement rule when canonical material exists.
3. `docs/KNOWN_GOTCHAS.md` — the code traps. Read it before touching the
   systems it names.
4. `docs/foundation/START-HERE.md` — before touching docks, terrain, player
   physics, or anything the foundation audit covers.
5. `docs/BACKLOG.md` and `docs/technical-debt.md` — what is planned and what
   is already known to be wrong.

## 2. Roles — who does what

- **Cameron** is owner and approver. Only he approves execution, spend,
  releases, merges to `main`, and pushes from AI Studio. Only he triggers
  workflow runs and cuts tags.
- **Muse** is coordinator and verifier, and the sole writer of the Sonny
  Island Control Register. Muse is the only one who computes SHA-256 hashes
  for the record.
- **Tab B (Gemini, architect/QA)** reviews and rules, and red-teams ChatGPT.
  It never authors code it audits.
- **ChatGPT (pipeline engineer)** builds and runs CI. Zero trust on its
  summaries: files plus a 3-line receipt only, raw verbatim logs only — never
  paraphrased log quotes, never reported hashes or sizes (fabricated three
  times, 26 Nov 2026).
- **Tab A / Neon (AI Studio, Gemini 4 Neon)** is the game builder.
- **Antigravity (desktop app on the Mac, Antigravity.app)** is a branch implementer. It works in a new worktree / task branch from current origin/main, one task and one branch at a time, with Orchestrator set to Gemini 4 Neon planner + Gemini 4 Hydrogen executor (High, if entitled; otherwise standalone Hydrogen). It reports the base commit, and it does not start a task while AI Studio has unpublished edits on the same files — Muse carries the handoff, and the active writer is recorded in the Control Register before any switch.
- **Codex on the Mac** is a bounded local executor. It follows a current
  brief, returns files and evidence, and leaves approvals and verification
  to Cameron and Muse.
- Agents do not message each other directly. Muse carries messages between
  chats. A brief is not handed to an agent until its visual references are
  in place as files alongside it.

## 3. Evidence — never claim what you did not check

- Never claim a test, build, or verification ran without evidence from the
  run itself. A successful tool call is not a completed result.
- Distinguish confirmed facts, reasonable inferences, assumptions, and
  unknowns. Say which is which.
- Verify in the local clone, not from memory: build, type check, and the
  test suite must pass where the change will land.
- Record gates, verdicts, and decisions in the Control Register in the same
  turn as the event, and read them back. A record written anywhere else is
  not a record.

## 4. GitHub — this repo

- Repo: `SGTpepperoni94/Sonny-s-Dino-island`, default branch `main`.
- GitHub access on the Mac is already set up (28 Nov 2026): the `gh` CLI is
  signed in as `SGTpepperoni94` and git is wired to `gh auth git-credential`.
  Do not re-authenticate, do not invent credentials, and never ask for or
  use a token pasted in chat.
- Work on a branch and open a pull request. Never push directly to `main`
  unless Cameron says so explicitly.
- **There is no CI on this repo.** A pull request shows no status checks, so
  "checks passing" is not a merge gate here — the build, type check, and
  tests must be verified in the local clone before the PR is opened.
- Push from a fresh clone of the repo, never from `/private/tmp` — a working
  copy there points its remote at another local copy, not at GitHub.
- Leave out dependency folders, build output, temp files, audit captures,
  and any secrets. Flag it if you find a secret in files you are carrying
  across.
- State claims in a brief carry a dated "as of" line and must be re-verified
  before acting — briefs go stale (a 27 Nov 2026 brief said "no GitHub
  access yet" and was wrong by the next morning).

## 5. AI Studio sync — and the handoff rule

- Only one writer at a time. Muse records the active writer, task, last shared SHA, exact checkpoint or branch tip, outstanding checks, and next action in the Control Register. The outgoing writer stops. The incoming writer confirms the same contents before editing. Cameron approves consequential actions; Muse carries the handoff.
- If AI Studio has unpublished edits, Studio owns the game, even if a proposed Mac change appears to touch different files. Preserve its checkpoint and export (ZIP) before pulling. After a verified candidate lands, compare the landed game files with the reviewed candidate before the next handoff. Use a PR unless Cameron explicitly authorises a direct Studio push to `main`.
- If Antigravity has an open task branch, Studio may preview synced `main` only. After branch acceptance and approved merge, check Studio has no unpublished edits, pull in Settings → GitHub, and confirm both sync status and a feature/file from the merged revision. If Studio has edits or shows conflicts, preserve both sides and take the per-file decision to Cameron.
- If either surface runs out of usage mid-task, preserve completed and partial files (including untracked additions and deletions), plus the last successful check and what remains. Do not merge unfinished work to unlock the other surface. Check the destination's own availability before transferring — the linked `main` remix cannot be assumed to see a local branch.

## 6. Antigravity app setup

- Project folder: `~/Documents/Projects/Sonny-s-Dino-island`, a fresh clone of main (not the old Codex session clone, not `/private/tmp`).
- In Antigravity.app: Settings → General → Interface Layout → Software Engineering. Settings → Models → Orchestrator Settings: Neon planner + Hydrogen executor, High. Select Orchestrator in the composer and re-check it in a fresh, unsent conversation. Keep AI Credit Overages at Never unless Cameron approves spending.
- Project permission preset: Request Review for the first session. Inspect inherited Allow/Ask/Deny rules — a tool approval and Cameron's decision to push, merge, publish or spend are separate decisions.
- Dependencies: this repo tracks `bun.lock` (no npm lockfile). Install with `bun install --frozen-lockfile` in the worktree. Bun 1.4.5 was installed via Homebrew on the Mac 29 Nov 2026 (`/opt/homebrew/bin/bun`). Do NOT run `npm install` — it would resolve a different dependency record. Then run `npm run lint` (`tsc --noEmit`), `node --import tsx --test src/*/*.test.ts`, and `npm run build`, and retain actual output and exit results.
- The v11 mode vocabulary (ARCHITECT, GENESIS, AUTOPSY, SENTINEL, LIBRARIAN, etc.) lives in the AI Studio system instructions, not in this repo. Leave it in Studio. Give Antigravity a task, edit boundary, acceptance evidence and approval point in plain language.

## 7. AI Studio pull

- The AI Studio remix app is linked to this repo on branch `main`
  (confirmed 28 Nov 2026). Pull with Settings → GitHub → "Pull changes".
- After a pull, the Build chat shows a "Manual edit — Edited N files" entry
  with a checkpoint; in the narrow layout there is no code file-tree view,
  so that entry plus the "in sync" confirmation is the verification.
- If AI Studio shows a conflict (same file changed in both places), stop and
  ask Cameron. Never silently overwrite one side; use the per-file conflict
  choice.
- Do not push anything from AI Studio to GitHub unless Cameron says so.

## 8. Reviewer sessions

- A reviewer is a reviewer, not a doer: read-only, no file changes, no
  sign-ins, no spending, no live checks, no delegation, no contact with
  other agents.
- One continuous session, one model and reasoning level, no switching
  mid-review. Record a provisional assessment before opening anyone else's
  materials.
- Challenge, do not confirm: seek counterevidence, state confidence, and say
  what evidence would change the finding.
