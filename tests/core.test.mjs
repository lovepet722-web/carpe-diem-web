import assert from 'node:assert/strict';
import * as race from '../dograce-v076-core.js?v=0780';
import * as awards from '../dograce-awards-core.js';
import * as archive from '../dograce-archive-core.js';

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`PASS ${name}`);
}

const event = { createdBy: 'admin', at: 1000, status: 'lobby' };
const clock = { openedBy: 'admin', openedAt: 2000, closesAt: 32000 };
const preview = {
  id: 'admin-33000', createdBy: 'admin', startedAt: 33000,
  durationMs: 25000, roundId: 2000, race: 1, winner: 2,
  order: [2, 0, 1, 3, 4, 5], seed: 123,
};

 test('race lifecycle: none → ready → betting → waiting → racing → settling → next/finished', () => {
  assert.equal(race.stateOf({}, 0), 'none');
  assert.equal(race.stateOf({ event }, 0), 'ready');
  assert.equal(race.stateOf({ event, roundClock: clock }, 31999), 'betting');
  assert.equal(race.stateOf({ event, roundClock: clock }, 32000), 'waiting');
  assert.equal(race.stateOf({ event, roundClock: clock, racePreview: preview }, 57999), 'racing');
  assert.equal(race.stateOf({ event, roundClock: clock, racePreview: preview }, 58000), 'settling');
  const result = { roundId: 2000, race: 1, winner: 2, count: 0, at: 58000 };
  assert.equal(race.stateOf({ event, roundClock: clock, racePreview: preview, roundResults: { 2000: result } }, 58000), 'next');
  const race10 = { ...preview, race: 10 };
  const result10 = { ...result, race: 10 };
  assert.equal(race.stateOf({ event, roundClock: clock, racePreview: race10, roundResults: { 2000: result10 } }, 58000), 'finished');
});

test('race state stays settling until every bettor is paid', () => {
  const participants = {
    a: { betRound: 2000, paidRound: null },
    b: { betRound: 2000, paidRound: 2000 },
  };
  const data = {
    event, roundClock: clock, racePreview: preview, participants,
    roundResults: { 2000: { roundId: 2000, race: 1, winner: 2 } },
  };
  assert.equal(race.stateOf(data, 60000), 'settling');
  participants.a.paidRound = 2000;
  assert.equal(race.stateOf(data, 60000), 'next');
});

test('race preview validator rejects malformed order, winner, time and duration', () => {
  assert.equal(race.isValidRacePreview(preview), true);
  assert.equal(race.isValidRacePreview({ ...preview, order: [2, 0, 1, 3, 4, 4] }), false);
  assert.equal(race.isValidRacePreview({ ...preview, order: [1, 0, 2, 3, 4, 5] }), false);
  assert.equal(race.isValidRacePreview({ ...preview, startedAt: NaN }), false);
  assert.equal(race.isValidRacePreview({ ...preview, durationMs: 10000 }), false);
  assert.equal(race.stateOf({ event, roundClock: clock, racePreview: { ...preview, order: [2, 0, 1, 3, 4, 4] } }, 40000), 'invalid');
  assert.equal(race.stateOf({ event, roundClock: clock, racePreview: { ...preview, startedAt: 31000 } }, 40000), 'invalid');
});

test('legacy 30s/35s and missing-duration race records remain readable', () => {
  for (const durationMs of [30000, 35000, undefined]) {
    const r = { ...preview, durationMs };
    const duration = race.raceDurationMs(r);
    assert.equal(duration, durationMs ?? 35000);
    assert.equal(race.stateOf({ event, roundClock: clock, racePreview: r }, r.startedAt + duration - 1), 'racing');
    assert.equal(race.stateOf({ event, roundClock: clock, racePreview: r }, r.startedAt + duration), 'settling');
  }
});

test('makeRace generates a valid six-dog order for 1,000 deterministic seeds', () => {
  for (let seed = 1; seed <= 1000; seed += 1) {
    let x = seed;
    const rng = () => {
      x = (x * 1664525 + 1013904223) >>> 0;
      return x / 4294967296;
    };
    const value = race.makeRace('u', 1000 + seed, 2000, 1 + (seed % 10), rng);
    assert.equal(race.isValidRacePreview(value), true);
    assert.deepEqual([...value.order].sort(), [0, 1, 2, 3, 4, 5]);
    assert.equal(value.order[0], value.winner);
    assert.equal(value.durationMs, 25000);
  }
});

test('makeRace enforces the ten-race event limit', () => {
  let x = 1;
  const rng = () => { x = (x * 16807) % 2147483647; return x / 2147483647; };
  assert.throws(() => race.makeRace('u', 1, 1, 0, rng));
  assert.throws(() => race.makeRace('u', 1, 1, 11, rng));
});

test('bet payout includes stake and matches all six published odds', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5].map(d => race.credit(100, d, d)), [286, 400, 556, 833, 1429, 3333]);
  assert.equal(race.credit(100, 0, 1), 0);
  assert.throws(() => race.credit(0, 0, 0));
});

test('event summaries and final-score ranks handle ties consistently', () => {
  const data = {
    participants: {
      a: { name: 'A', g: 100 }, b: { name: 'B', g: 100 }, c: { name: 'C', g: 50 },
    },
    roundResults: { x: { race: 1, winner: 0 }, y: { race: 2, winner: 0 } },
  };
  const summary = race.summarizeEvent(data);
  assert.deepEqual(summary.ranks.map(x => x.rank), [1, 1, 3]);
  assert.deepEqual(summary.wins, [2, 0, 0, 0, 0, 0]);
  const view = race.finalScoreView(data, 'b');
  assert.equal(view.self.rank, 1);
  assert.equal(view.self.delta, -9900);
  assert.deepEqual(view.groups.map(x => x.rank), [1, 3]);
  assert.equal(view.rounds, 2);
});

test('CSV cells escape quotes and neutralize spreadsheet formulas', () => {
  assert.equal(race.csvCell('=1+1'), `"'=1+1"`);
  assert.equal(race.csvCell('hello'), '"hello"');
  assert.equal(race.csvCell('a"b'), '"a""b"');
});

test('award configuration validates integer values and total caps', () => {
  const config = awards.normalizeConfig({
    base: '100', cash: [{ name: 'A', amount: '200' }],
    gifts: [{ name: 'B', item: 'Gift', qty: '2', count: '3' }],
  });
  assert.equal(config.total, 300);
  assert.equal(config.gifts[0].count, 3);
  assert.throws(() => awards.normalizeConfig({ base: 1.5 }));
  assert.throws(() => awards.normalizeConfig({ base: 1e12, cash: [{ name: 'A', amount: 1 }] }));
});

test('award allocation conserves the pool with largest-remainder distribution', () => {
  const result = awards.allocate(
    { base: 101, cash: [], gifts: [] },
    { a: { name: 'A', g: 1 }, b: { name: 'B', g: 1 }, c: { name: 'C', g: 1 } },
    () => 0,
  );
  assert.equal(result.rows.reduce((sum, p) => sum + p.points, 0), 101);
  assert.deepEqual(result.rows.map(p => p.points), [34, 34, 33]);
  assert.equal(result.unallocated, 0);
});

test('zero total G leaves the full points pool unallocated', () => {
  const result = awards.allocate(
    { base: 100, cash: [], gifts: [] },
    { a: { name: 'A', g: 0 }, b: { name: 'B', g: 0 } },
    () => 0,
  );
  assert.equal(result.rows.reduce((sum, p) => sum + p.points, 0), 0);
  assert.equal(result.unallocated, 100);
});

test('gift draws have no duplicate recipients within a complete participant cycle', () => {
  let n = 0;
  const result = awards.allocate(
    { base: 0, cash: [], gifts: [{ name: 'D', item: 'X', qty: 1, count: 7 }] },
    { a: { name: 'A', g: 10 }, b: { name: 'B', g: 20 }, c: { name: 'C', g: 30 } },
    length => (n++) % length,
  );
  const ids = result.draws.map(x => x.uid);
  assert.equal(new Set(ids.slice(0, 3)).size, 3);
  assert.equal(new Set(ids.slice(3, 6)).size, 3);
  assert.equal(ids.length, 7);
});

test('archive views summarize manual delivery and list past events', () => {
  const record = {
    result: {
      at: 100, total: 10,
      rows: { a: { uid: 'a', name: 'A', points: 5 }, b: { uid: 'b', name: 'B', points: 5 } },
      draws: { g1: { uid: 'b', item: 'X', qty: 1, donor: 'D' } },
    },
    paid: { a: true }, giftPaid: {},
  };
  assert.deepEqual(archive.deliverySummary(record), { pointsDue: 2, pointsDone: 1, giftsDue: 1, giftsDone: 0 });
  assert.equal(archive.archiveList({ 100: record, 200: record }, '200').length, 1);
  assert.equal(archive.archiveCsvRows(record).length, 5);
});

console.log(`TOTAL ${passed} core test groups passed`);
