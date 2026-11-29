CARPE DIEM V0.7.5 INTEGRATION TEST PATCH

Apply ONLY to a copy of your confirmed working V0.7.4-B.3 folder.
Copy these files to the same relative paths:
 race.js
 dograce/index.html
 dograce-online.js
 dograce-race-sync.js
 dograce-v075.js (NEW)

Firebase Realtime Database rules:
 FIRST back up currently published rules. The file FIREBASE_RULES_V075_TEST_ONLY.json is a proposed full rule set based on the earlier user-supplied rules. Review and publish only in a TEST database. Do not overwrite unrelated production rule changes.

What is included:
 - 1 dog per participant per betting window, one submission, non-editable
 - Atomic per-participant TEST G deduction using Firebase transaction
 - shared virtual G balance/rank display and 30-second timer
 - admin-side idempotent settlement after 35-second shared race
 - existing event reset, nickname reservation and reconnect support
 - refreshed iframe URL, 35-second race, sprite clearing

LIMITATIONS (IMPORTANT):
 - This is an UNVERIFIED integration test build, not a production release.
 - Real Firebase rules and simultaneous multi-user behavior have NOT been tested.
 - Race result is selected in the admin browser; administrator-controlled payout is not trusted backend settlement.
 - Admin may be offline at settlement; next login attempts to retry. Do not open next round before settlement is verified.
 - The legacy local preview rank, 100000P prize display and local test controls remain as a separate demonstration; only the NEW '공용 베팅' panel shows shared TEST G.
 - Do not connect real money, tradable in-game points, or prizes to this build.

TEST CHECKLIST:
 1) Backup working B.3 folder; use separate test copy.
 2) Publish reviewed rules in a test Firebase project.
 3) Admin opens event; member joins; same nickname on different account must be blocked.
 4) Admin opens 30s round; both see countdown.
 5) Two browser sessions of same account try betting at once: only one succeeds.
 6) Confirm G deducted once; after 35s race winner G payout once.
 7) Reload both clients and verify balance, race, and participants.
 8) Reset event; confirm participants, claims, clock and race deleted, chat/auth preserved.
