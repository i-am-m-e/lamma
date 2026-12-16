# Progress Code Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Save each learner's progress online under a short code, and bring it back on any device.
**Architecture:** Pure modules for the code and the merge; a Cloudflare Worker over KV; a small sync
client wired to the progress store; a Settings section.
**Tech Stack:** Preact + TypeScript + Vitest; Cloudflare Workers + KV (Wrangler for deploy).
**Spec:** docs/superpowers/specs/2026-12-15-progress-code-design.md

## Global Constraints

- No real names anywhere in the repo; `settings.name` never leaves the device.
- The Worker URL comes from `SYNC_URL` in `src/sync/config.ts`; empty means sync is off.
- Tests: `npm test` (TZ set). Build: `npm run build`.

## Review Focus

1. Two devices both offline, then both online: nothing she learned is lost (merge keeps the further card).
2. A restore on a fresh phone must not keep the fresh phone's empty progress over the code's.
3. A failing or slow network never blocks or breaks a lesson (timeouts, silent failure).
4. A typed code with capitals, spaces or stray dashes still loads.
5. The Worker refuses oversized or malformed saves.

### Task 1: The code (`src/sync/code.ts`)
- Produces: `WORDS: readonly string[]` (512 short lowercase words, unique), `newCode(rand?: (n: number) => number): string`,
  `normalizeCode(text: string): string`, `isCode(text: string): boolean` (`/^[a-z]+-[a-z]+-[a-z]+-\d{4}$/`).
- Tests: 512 unique words of 3–6 letters; `newCode` with a fixed `rand` gives a known code and always passes `isCode`;
  `normalizeCode('  Olive TRAM lantern 4821 ')` → `olive-tram-lantern-4821`; `--` collapses.

### Task 2: Merging (`src/sync/merge.ts`)
- Produces: `mergeProgress(local: Progress, remote: Progress): Progress`, `withoutName(p): Progress`, `restore(local, remote): Progress`.
- Tests: union of lessons with the earlier day; further card wins either way round; XP max per day; seen/flags union;
  settings stay local in merge; `restore` takes the remote settings but keeps the local name; `withoutName` blanks the name.

### Task 3: The Worker (`worker/src/index.ts`, `worker/wrangler.toml`)
- Produces: `default { fetch(request, env: { PROGRESS: KV }) }` where `KV = { get(k): Promise<string|null>; put(k, v): Promise<void> }`.
- Tests (fake KV): PUT then GET round-trips; GET unknown → 404; bad code → 400; >64 KB → 413; no version → 400;
  POST → 405; OPTIONS from the app origin → 204 with CORS headers; other origins get no CORS allow header.

### Task 4: Sync client (`src/sync/config.ts`, `src/sync/sync.ts`)
- Produces: `SYNC_URL`, `syncState()` (`{ code, savedAt, status }`), `startSync(deps)` (pull → merge → save → push),
  `schedulePush(p)` (3 s delay, skip identical), `useCode(code)` → `'loaded' | 'not-found' | 'offline'`.
  The code and last-saved time live in localStorage `lamma.sync`.
- Tests (fake fetch, fake timers): first open makes and keeps a code; open merges the remote copy and pushes the merge;
  a change pushes once after 3 s; identical progress isn't re-sent; offline leaves progress untouched; name never sent;
  `useCode` not found leaves everything as it was; sync off when `SYNC_URL` is empty.

### Task 5: Wiring and Settings
- `src/state.ts` gains `onProgressSaved(fn)`; `src/main.tsx` calls `startSync()`; Settings shows the section (only when sync is on).
- Tests: Settings shows the code and Copy; Load with a code asks to confirm, then replaces progress; not found shows the message.

### Task 6: Deploy (needs the owner)
- `npx wrangler login` (owner approves), `npx wrangler kv namespace create PROGRESS`, put the id in `worker/wrangler.toml`,
  `npx wrangler deploy`, set `SYNC_URL`, live round-trip check with a throwaway code, then publish the app (ask first).
