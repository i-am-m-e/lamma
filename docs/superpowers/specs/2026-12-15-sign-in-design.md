# Sign-in: a username and password, with a recovery method chosen at sign-up

Asked for by the owner in chat, 15 Dec 2026: once the progress code is finished, add sign-in with a
username and password; at sign-up each person picks a recovery method (a one-time recovery code, or
an authenticator app with a QR code); store only a salted, slow hash of the password and limit
repeated guesses; no email or phone recovery for now. Builds on the progress code
(docs/superpowers/specs/2026-12-15-progress-code-design.md). This design awaits the owner's review.

## Why

A familiar way back in: a name and a password, like Duolingo, for the learner and for the family and
others who try Lamma. The progress code stays for anyone who doesn't want an account.

## Goals, non-goals, anti-goals

- Goals: sign up, sign in on any phone, sign out; a forgotten password can be reset with the recovery
  method picked at sign-up; guessing passwords or recovery codes is slow and limited; free to run.
- Non-goals (for now): email or phone recovery, sign-in with Google or Apple, changing the recovery
  method after sign-up, an authenticator code at every sign-in. (Deleting an account was one too,
  until 27 December.)
- Anti-goals: storing a password or anything that works like one; names or contact details online;
  anything that can bill. (Password rules beyond length were one too, until 27 December; see Passwords.)

## Approaches

**What the account does with progress**
1. **The account owns the progress (my pick).** At sign-up the phone's progress moves to the account
   and its old code stops working. Signed-in phones save with a sign-in token. Signing out, or
   resetting the password, really cuts a phone off.
2. **The account only remembers the code.** Lighter, but the code alone still reads and writes the
   progress, so the password protects little, and signing out or a reset revokes nothing.

**Where the slow hash runs**
1. **On the phone, then salted again on the server (my pick).** Workers Free allows 10 ms of CPU per
   request, too little for a properly slow hash. So the phone does the slow part with the browser's
   built-in Web Crypto: PBKDF2-SHA256, 600,000 rounds, salted with `lamma:v1:` + the username. The
   server never sees the password, only that result (the "password key"). It stores
   HMAC-SHA256 over a random 16-byte salt + the key, keyed with a secret pepper held as a Worker
   secret. Someone with a copy of the database can't test a guess without the pepper. With it, every
   guess still costs 600,000 rounds.
2. **All on the server.** Needs Workers Paid ($5 a month) for the CPU time.
3. **Argon2id on the phone.** Stronger against graphics-card guessing, but needs a downloaded WASM
   library. The stored hash carries a version number, so this can come later.

## Design

- **Where things live.** A free Cloudflare D1 database (SQLite) beside the existing KV:
  - `accounts`: id, username (unique, lower case), hash version, salt, password hash, recovery kind,
    recovery-code hash, authenticator secret (encrypted), last authenticator step used, created.
  - `sessions`: SHA-256 of the token, account id, last used, expires.
  - `attempts`: key (`user:<name>:signin`, `user:<name>:reset`, `ip:<address>`), failures, window
    start, wait-until.
  - Progress for accounts goes in KV under `acct:<id>`, in the same shape as a code's copy. A
    retired code's key holds `{"retired": true}`.
- **Usernames.** 3 to 20 letters, digits, `.`, `_` or `-`; not case-sensitive. The hint under the
  field says it doesn't need to be your real name. Swear words in English and Franco-Arabic are
  refused by the app and again by the server (`src/account/names.ts`).
- **Passwords.** 6 to 128 characters, with a number and a capital letter or a symbol (changed 27
  December 2026, for new passwords only; the phone checks, as the server never sees a password). NFKC-normalized first, so the same
  password typed on different keyboards matches. Refused: the username itself, and about 20 of the
  most common passwords. Show/hide button. "Checking…" while the phone hashes (around half a second
  on a recent iPhone, to be measured).
- **Recovery, picked at sign-up** (one per account):
  - *One-time recovery code:* 16 characters from an alphabet without look-alikes, shown in four
    groups (`K7PQ-3MXD-9TRA-WH2C`, about 80 bits). Copy button, and a tick-box saying "I've saved
    it" before going on. Stored as a salted SHA-256: it is random, so a fast hash is safe. Using it
    sets a new password and shows a new code; the old one is used up.
  - *Authenticator app:* a 160-bit secret shown as a QR code (`otpauth://totp/Lamma:<username>?
    secret=…&issuer=Lamma`) and as text for typing in. The account is made only after a current
    6-digit code is entered. Standard TOTP (RFC 6238): SHA-1, 6 digits, 30 seconds, one step either
    side accepted, the same step never twice. The secret is stored encrypted with AES-GCM under a
    second Worker secret. It is asked for only when resetting a forgotten password.
  - *Forgot password:* username + recovery code or authenticator code + new password. The password
    is replaced and every phone is signed out. Someone who loses both the password and the recovery
    method needs a code from the owner (docs/reset-codes.md). The progress on the phone stays and can start a new
    account.
- **Guess limits** (in D1, so counts are exact):
  - Sign-in per username: 5 wrong tries free, then a wait of 1 minute before the next, doubling with
    each wrong try, at most 1 hour. A success clears it.
  - Reset per username (recovery code or authenticator): 5 wrong tries free, then doubling waits up
    to 24 hours. That keeps a 6-digit code out of reach: about one try a day after the first few.
  - Per address: 20 wrong tries an hour across all usernames, and 10 sign-ups a day.
    Username checks have their own count: 60 an hour.
  - Messages: "Wrong username or password." and "Too many tries. Try again in 4 minutes." A
    stranger can make the real owner wait, which is the price of the limits on a small app.
- **Sessions.** 32 random bytes. The phone keeps the token in localStorage (`lamma.account`:
  username and token); the server keeps its SHA-256. A session lasts a year from last use. Sign out
  ends it on both sides; progress stays on the phone.
- **Moving between code and account.**
  - Sign-up: the phone catches up with its code, then the account starts with that progress and the
    code is retired. Another phone still on that code gets 410 and shows "This progress now belongs
    to an account. Sign in to keep going." It never recreates the code.
  - Sign-in on a phone with progress of its own: that progress stays saved under the phone's code
    (as with "Use a code"), then the account's progress loads. The name stays on the phone.
- **Worker API** (JSON; the same CORS origins, adding `POST` and the `authorization` header):
  - `POST /v1/account/check` with a username: `free`, `taken` or `refused` (a swear word). The sign-up
    screen asks half a second after typing stops, so a taken name shows before a password is typed.
    It only looks: sign-up still decides. No answer (offline, or over the limit) shows nothing.
  - `POST /v1/account/signup` with username, password key, recovery (`code`, or `totp` with secret
    and current code), progress and the code to retire. Returns a token and, for `code`, the
    recovery code.
  - `POST /v1/account/signin` with username and password key; returns a token.
  - `POST /v1/account/reset` with username, recovery code or authenticator code, and new password
    key. Returns a token and, for `code`, a new recovery code.
  - `POST /v1/account/signout` (token).
  - `POST /v1/account/delete` (token) with the password key: removes the account, its progress, its
    sign-ins and its guess counts. The phone keeps its progress under a new code.
  - `GET`/`PUT /v1/account/progress` (token). Same rules as the code routes: 64 KB, known version,
    no name. A bad or expired token gets 401, and the phone shows "Please sign in again".
  - Retired code routes return 410.
- **Screens.**
  - Settings → Your progress: signed out, it shows the code as now plus "Make an account" and
    "Sign in"; signed in, "Signed in as dina_k" and "Sign out".
  - New screens: Make an account (username, password, recovery choice, then the code or the QR
    step), Sign in, Forgot password.
  - The welcome link becomes "Already learning on another phone? Sign in or use a code".
- **Fits the free plan.** Each request stays under 10 ms of CPU: the server side is one HMAC, or one
  AES-GCM decrypt and a few HMACs. D1's 100,000 row writes a day and KV's 1,000 saves a day are far
  above a family's use.

## Left to the builder

The exact common-password list, where the screens sit in the router, how the QR is drawn (a small
QR library needs the owner's OK to download), and the wording of the small print.

## Added for the first outside testers (27 Dec 2026)

- **Sign-up is all or nothing.** The progress is saved first; if any step fails, the earlier ones are undone and the
  answer is 503 `busy`. Every other failure inside the server also answers 503, which the app words as "try again later".
- **A daily tidy** (`[triggers]` in `worker/wrangler.toml`) deletes guess counts by internet address after a day, by
  username after 30 quiet days, and sign-ins unused for a year.
- **Deleting an account** leaves the progress on the phone only. Saving online stays off until it is turned on in Settings.
