CARPE DIEM V0.7.4-B.3 - persistent iframe / sprite repair

Apply: copy index.html, race.js, dograce/index.html into matching project paths.
Changes:
- Root race.js loaded with new cache key.
- Race iframe src updated from v=732-loadfix to v=074b3-permanent.
- Race sync module cache key updated.
- Clear each sprite canvas before painting next frame to prevent ghost trails.

Firebase rules are NOT changed. This patch does NOT implement shared betting.
If Firebase permission_denied persists, capture the exact failed path from Console; the rule may not match the write payload.
Check both clients, 35 seconds, racePreview write and sprite appearance.
