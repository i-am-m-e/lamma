# Progress code: come back to your progress on any device

Approved by the owner in chat, 15 Dec 2026 ("The Cloudflare option sounds like a good idea").

## Why

Like Duolingo: a learner opens Lamma and carries on where she left off, on any phone, with no
account or password. More people will be shown Lamma, and none of them should
have to start over.

Today progress is saved on the device after every change (localStorage). It is lost when the
home-screen app is deleted, on a new phone, when Safari wipes a site's data after 7 days without a
visit, and it never reaches a second device.

## Goals, non-goals, anti-goals

- Goals: progress copied online automatically; a short code brings it back on another device; works
  offline as before; free; nobody's name leaves the phone.
- Non-goals: accounts, email, passwords, leaderboards, sharing progress between people, live sync.
- Anti-goals: a sign-up step or a password to remember; names stored online; anything that can bill.

## Approaches

1. **On the phone only, with a backup reminder.** No server. Doesn't follow anyone to another device.
2. **Progress code plus a tiny Cloudflare Worker with KV storage (picked by the owner).** Free plan:
   100,000 requests and 1,000 saves a day, no card, nothing to maintain.
3. **A hosted database with anonymous sign-in (Firebase, Supabase).** More moving parts; Supabase's
   free projects pause when idle; anonymous accounts still need a code to move between devices.

## Design

- **The code.** Three short English words and four digits, e.g. `olive-tram-lantern-4821`
  (512³ × 10⁴ ≈ 1.3 × 10¹² codes), made on the device with crypto randomness the first time Lamma
  opens. Typing one back forgives capitals and spaces in place of dashes. *My call: on for everyone
  from the start, like Duolingo, with no switch.*
- **The store.** Worker `lamma-sync` at `https://lamma-sync.<subdomain>.workers.dev`, KV namespace
  `PROGRESS`, key = the code.
  - `GET /v1/progress/<code>` → `200 {"progress": …, "savedAt": "<ISO time>"}` or `404`.
  - `PUT /v1/progress/<code>` with that body → `204`.
  - Refuses: a malformed code (400), a body over 64 KB (413), progress that isn't an object with a
    known `version` (400), other methods (405). CORS only for the app's origins
    (`https://i-am-m-e.github.io`, `http://localhost:5173`, `:5174`, `:4173`). Stores nothing else.
- **What is stored.** The progress object without `settings.name`: lessons and chats done, review
  cards, XP by day, hints seen, flags, the other settings.
- **When.** On opening: fetch the code's copy, merge it in, save, and send back if anything changed.
  After any change, 3 seconds later, and on coming back to the app: the same catch-up (fetch, merge,
  send if changed), so a phone never sends over what another phone saved meantime. One catch-up runs
  at a time. Offline or any error: silent; it tries again on the next change or opening.
- **Merging two copies** (a second device, or catching up): lessons and chats done = union, earlier
  day wins; review cards = the one further along (higher box, then later due day: the rule `migrate`
  already uses); XP = the larger figure per day; hints seen and flags = union; settings = this
  phone's.
- **Settings → Your progress.** Shows the code with a Copy button, "Enter this code on another
  phone to pick up where you left off", and when it was last saved online (or "Not saved online yet").
  "Use a code from another phone…" opens a field; Load asks to confirm, says this phone's progress
  stays saved under its own code (shown), then replaces this phone's progress with the code's copy,
  including its settings but keeping this phone's name. A code with nothing saved: "No progress
  found for that code. Check the spelling." *My call: switching codes is also how two people share
  one phone.*
- **Turned off when unconfigured.** With no store address in the build, the section is hidden and
  nothing is sent (tests, and until the Worker exists).

## Setup that needs the owner

- A free Cloudflare account, created by the owner. The `workers.dev` subdomain becomes part of a URL in
  the public repo, so it must not contain a real name.
- OK to download Cloudflare's Wrangler tool (via `npx`), and approving `wrangler login` in the browser.
  Claude then creates the KV namespace and deploys the Worker. Claude never handles a token.

## Left to the builder

Exact copy beyond the lines above, the word list, the delay before sending, layout of the section.

## Added for the first outside testers (27 Dec 2026)

- **Delete my online copy** (Settings): `DELETE /v1/progress/<code>` empties the copy and leaves only a marker, so the code
  answers 410 `deleted` and another phone can't bring it back. Phones on that code keep their progress and stop saving
  online until it is turned on again, under a new code.
- **Reset progress** now records when it happened (`resetAt`). In a merge, the copy reset later wins whole, so what was
  erased doesn't come back from the online copy. Signing in never uses this: two learners' copies are combined.
- The privacy note (`#/privacy`) says all of this in plain words. Change it whenever this changes.
