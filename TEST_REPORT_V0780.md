# CARPE DIEM DOG RACING V0.7.8.0 — local verification report

**Date:** 2026-12-13 (KST)  
**Base:** `dog-race-v06-test` at `1417c83` (V0.7.7.9)  
**Scope:** Local source archive only; no production Firebase connection.

## Results

| Area | Result | Coverage |
|---|---:|---|
| Core regression | **14 / 14 groups passed** | State transitions, incomplete settlement, malformed race preview rejection, legacy timing, 1,000 generated six-dog orders, race limit, odds/payout, rank ties, CSV, award config/allocation, zero-G handling, gift cycles, archive |
| Static audit | **52 / 52 checks passed** | HTML duplicate IDs, script/style/image paths, sprite PNG dimensions, Firebase rules structure/timing/preservation, cache/version keys, active JS syntax, local module paths, inline JS syntax |
| Firebase rules JSON | **Parsed successfully** | V0780 derived from V0778; unrelated root sections and unchanged dog-race rules compared and preserved |
| Git whitespace | **Passed** | `git diff --check` |

## Not executed

- Firebase Rules Emulator validation or publishing to the live Firebase project.
- Live anonymous/admin login, two-browser multi-user sync, concurrent bets, settlement, auto-run, final awards, or archive delivery.
- Production-host browser rendering and visual acceptance. The available browser runtime blocked local page navigation, so no screenshot/browser pass is claimed.
- GitHub Pages deployment. Repository settings were not accessible; only the archive's local Git refs were inspected.

## Operational facts found

- The archive's checked-out development branch is `dog-race-v06-test`, base commit `1417c83`.
- Local `main` points to `8a31df3` dated 2026-11-08. If GitHub Pages deploys `main`, it will not contain the V0.7.7.9 feature branch work until merged/pushed.
- `app.js` contains the entry code in client-side JavaScript; it is not a secure membership credential.
- Race winner selection and gift draw generation occur in the administrator browser. Firebase rules validate admin permission and data structure, but do not prove randomness against a malicious/compromised admin client.

## Release gate

Treat V0.7.8.0 as a locally verified release candidate, not as live-production verified. Back up and compare the current Firebase rules before applying `FIREBASE_RULES_V0780.json`, then run a no-value test event with two browsers through all ten races and final award delivery.
