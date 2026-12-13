CARPE DIEM DOG RACING V0.7.8.0 — race-preview integrity patch

Base: V0.7.7.9. This patch hardens the client-side validation of shared racePreview data.

Changes:
- Reject malformed six-dog finish orders (duplicates, out-of-range IDs, or winner not in first place).
- Reject malformed timestamps, race numbers, winner IDs, seeds, and unsupported durations.
- Reject a race whose recorded start time predates the 30-second betting close.
- Keep legacy 30s/35s race records readable; new races remain 25s.
- Refresh cache keys and visible version labels.
- Remove an obsolete CSS URL to an absent background image; the active guild_bg.jpg remains.
- Add `FIREBASE_RULES_V0780.json`, based on V0778, to enforce an exact six-dog permutation, winner/order agreement, integer seed/timestamps, and race start at or after betting close. It also tightens round-result and clock field validation. Unrelated rules are preserved.

Odds, payout formula, 30-second betting period, 25-second race duration, UI layout, and award allocation formula were not changed.

Validation performed locally:
- 14 core test groups: lifecycle, odds, payout, race-order, award allocation, gift draw, archive, and CSV.
- 52 static checks: HTML IDs, local references, sprite dimensions, Firebase rules consistency/preservation, cache keys, and active JS syntax (including inline scripts).

Not verified in this environment:
- The currently published Firebase Realtime Database rules.
- Live Firebase authentication, multi-user sync, simultaneous bets, admin settlement, or award finalization.
- Real browser rendering / visual acceptance on the production host.

FIREBASE_RULES_V0780.json is a complete rules file derived from V0778. Back up and compare the live Firebase rules before publishing it; do not replace unrelated rules blindly. JSON parsing was checked locally, but Firebase Rules Emulator / live-console acceptance was not available in this environment.
