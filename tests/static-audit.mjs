import assert from 'node:assert/strict';
import { readFileSync, existsSync, writeFileSync, unlinkSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
let checks = 0;
function check(name, fn) { fn(); checks += 1; console.log(`PASS ${name}`); }
function localPath(from, value) { return resolve(dirname(join(root, from)), value.split('?')[0]); }

for (const htmlFile of ['index.html', 'dograce/index.html']) {
  const html = readFileSync(join(root, htmlFile), 'utf8');
  const ids = [...html.matchAll(/\bid=["']([^"']+)["']/g)].map(x => x[1]);
  check(`${htmlFile}: no duplicate IDs`, () => {
    const duplicates = ids.filter((id, i) => ids.indexOf(id) !== i);
    assert.deepEqual([...new Set(duplicates)], []);
  });
  for (const match of html.matchAll(/<script\b([^>]*)\bsrc=["']([^"']+)["'][^>]*>/gi)) {
    const src = match[2];
    if (/^(https?:)?\/\//i.test(src)) continue;
    check(`${htmlFile}: script exists ${src}`, () => assert.ok(existsSync(localPath(htmlFile, src))));
  }
  for (const match of html.matchAll(/<link\b([^>]*)\bhref=["']([^"']+)["'][^>]*>/gi)) {
    const href = match[2];
    if (/^(https?:)?\/\//i.test(href) || href.startsWith('data:')) continue;
    check(`${htmlFile}: linked asset exists ${href}`, () => assert.ok(existsSync(localPath(htmlFile, href))));
  }
  for (const match of html.matchAll(/<(?:img|iframe)\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/gi)) {
    const src = match[1];
    if (!src || /^(https?:)?\/\//i.test(src) || src.startsWith('data:')) continue;
    check(`${htmlFile}: embedded asset exists ${src}`, () => assert.ok(existsSync(localPath(htmlFile, src))));
  }
}

for (const cssFile of ['style.css', 'dograce/index.html']) {
  const css = readFileSync(join(root, cssFile), 'utf8');
  for (const match of css.matchAll(/url\(([^)]+)\)/gi)) {
    const value = match[1].trim().replace(/^['"]|['"]$/g, '');
    if (!value || /^(data:|https?:|\/\/|#)/i.test(value)) continue;
    check(`${cssFile}: CSS asset exists ${value}`, () => assert.ok(existsSync(localPath(cssFile, value))));
  }
}

check('six greyhound sprite sheets exist and use the expected 4x6 frame geometry', () => {
  for (let i = 1; i <= 6; i += 1) {
    const bytes = readFileSync(join(root, `dograce/game/sprites/greyhound_${i}.png`));
    assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
    assert.equal(bytes.readUInt32BE(16), 1352);
    assert.equal(bytes.readUInt32BE(20), 1020);
  }
  const html = readFileSync(join(root, 'dograce/index.html'), 'utf8');
  assert.match(html, /\(f%4\)\*338/);
  assert.match(html, /Math\.floor\(f\/4\)\*170/);
});

check('Firebase rules V0800 preserve unrelated app sections and match 30s/25s timing', () => {
  const parsed = JSON.parse(readFileSync(join(root, 'FIREBASE_RULES_V0800.json'), 'utf8'));
  const baselineParsed = JSON.parse(readFileSync(join(root, 'FIREBASE_RULES_V0778.json'), 'utf8'));
  const rules = parsed.rules ?? parsed;
  const baseline = baselineParsed.rules ?? baselineParsed;
  const raceRules = rules.dogRaceV071;
  assert.deepEqual(Object.keys(rules).sort(), Object.keys(baseline).sort());
  for (const key of ['rooms', 'settings', 'grand_prix_v1', 'webWheel', 'admins']) assert.deepEqual(rules[key], baseline[key]);
  const stripExpectedRuleChanges = value => {
    const copy = structuredClone(value);
    for(const key of ['event','lastFinal','recentGifts','participantCount','participants'])delete copy[key];
    delete copy.roundClock['.write'];
    delete copy.roundClock['.validate'];
    delete copy.racePreview['.validate'];
    delete copy.racePreview.order;
    delete copy.roundResults['$round']['.validate'];delete copy.roundResults['$round'].bets;
    return copy;
  };
  assert.deepEqual(stripExpectedRuleChanges(raceRules), stripExpectedRuleChanges(baseline.dogRaceV071));
  assert.equal(raceRules['.read'], 'auth != null');
  assert.match(raceRules.roundClock['.validate'], /closesAt.*openedAt.*\+ 30000/);
  assert.match(raceRules.racePreview.durationMs['.validate'], /=== 25000/);
  assert.match(raceRules.roundResults['$round']['.write'], /durationMs.*25000/);
  const expressions = [];
  const walk = node => {
    if (!node || typeof node !== 'object') return;
    for (const [key, value] of Object.entries(node)) {
      if (['.read', '.write', '.validate'].includes(key) && typeof value === 'string') expressions.push(value);
      else walk(value);
    }
  };
  walk(rules);
  for (const expression of expressions) {
    let depth = 0, quoted = false;
    for (let i = 0; i < expression.length; i += 1) {
      const ch = expression[i];
      if (ch === "'") quoted = !quoted;
      else if (!quoted && ch === '(') depth += 1;
      else if (!quoted && ch === ')') depth -= 1;
      assert.ok(depth >= 0, `Unbalanced rule expression: ${expression}`);
    }
    assert.equal(depth, 0, `Unbalanced rule expression: ${expression}`);
  }
  assert.match(raceRules.racePreview['.validate'], /startedAt.*roundClock.*closesAt/);
  assert.match(raceRules.racePreview['.validate'], /order.*hasChildren/);
  assert.doesNotMatch(JSON.stringify(raceRules), /numChildren/);
  assert.match(raceRules.racePreview.order['.validate'], /hasChildren\(\['0','1','2','3','4','5'\]\)/);
  assert.equal(raceRules.racePreview.order['$other']['.validate'], false);
  assert.equal(raceRules.racePreview['$other']['.validate'], false);
  assert.equal(Object.keys(raceRules.racePreview.order).filter(k => /^\d$/.test(k)).length, 6);
  for (let i = 0; i < 6; i += 1) assert.match(raceRules.racePreview.order[String(i)]['.validate'], /val\(\).*<= 5/);
});

check('current release cache keys and version labels agree', () => {
  const shell = readFileSync(join(root, 'index.html'), 'utf8');
  const race = readFileSync(join(root, 'race.js'), 'utf8');
  const page = readFileSync(join(root, 'dograce/index.html'), 'utf8');
  assert.match(shell, /DOG RACE V0\.8\.2/);
  assert.match(race, /dograce\/index\.html\?v=0820/);
  assert.match(page, /V0\.8\.2/);
  assert.match(page, /dograce-v076\.js\?v=0820-desk/);
});

check('verified parent admin role and UID propagate to all race modules', () => {
  const app = readFileSync(join(root, 'app.js'), 'utf8');
  const bridge = readFileSync(join(root, 'race.js'), 'utf8');
  const page = readFileSync(join(root, 'dograce/index.html'), 'utf8');
  assert.match(app, /window\.carpeRaceIdentity=\{name:me,admin,uid:user\.uid\}/);
  assert.match(bridge, /admin:identity\.admin===true,uid:identity\.uid/);
  assert.match(page, /window\.carpeParentIdentity=identity/);
  for (const file of ['dograce-online.js', 'dograce-v076.js', 'dograce-awards.js']) {
    const source = readFileSync(join(root, file), 'utf8');
    assert.match(source, /carpe-race-parent-identity-v0781/);
    assert.match(source, /parentIdentity\.uid===u\.uid/);
  }
  assert.match(readFileSync(join(root, 'dograce-online.js'), 'utf8'), /lobbyAdmin\.hidden=!admin/);
  assert.match(readFileSync(join(root, 'dograce-v076.js'), 'utf8'), /adminActions\.hidden=!admin/);
  assert.match(readFileSync(join(root, 'dograce-awards.js'), 'utf8'), /awardEditor'\)\.hidden=!admin/);
});

// Parse every active app module and every inline script without executing Firebase/network code.
const sourceFiles = [
  'festival-effects.js', 'app.js', 'race.js', 'shell-ui-v0775.js', 'dograce-admin-core.js',
  'dograce-archive-core.js', 'dograce-audio-v0771.js', 'dograce-awards-core.js',
  'dograce-awards.js', 'dograce-online.js', 'dograce-race-sync.js', 'dograce-v075.js',
  'dograce-v076-core.js', 'dograce-v076.js', 'dograce/race-motion-v0762.js',
  'dograce/race-stride.js', 'dograce/race-presentation-v0770.js', 'dograce/race-ui-v0775.js',
];
for (const file of sourceFiles) {
  check(`JavaScript syntax ${file}`, () => execFileSync(process.execPath, ['--check', join(root, file)], { stdio: 'pipe' }));
  const source = readFileSync(join(root, file), 'utf8');
  for (const match of source.matchAll(/\bfrom\s+['"]([^'"]+)['"]/g)) {
    const specifier = match[1];
    if (!specifier.startsWith('.')) continue;
    check(`${file}: local module exists ${specifier}`, () => assert.ok(existsSync(localPath(file, specifier))));
  }
}
const tempFiles = [];
try {
  for (const htmlFile of ['index.html', 'dograce/index.html']) {
    const html = readFileSync(join(root, htmlFile), 'utf8');
    let n = 0;
    for (const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
      if (/\bsrc\s*=/.test(match[1])) continue;
      const body = match[2];
      if (!body.trim()) continue;
      const temp = join(root, `.audit-inline-${n++}.js`);
      writeFileSync(temp, body, 'utf8'); tempFiles.push(temp);
      check(`Inline JavaScript syntax ${htmlFile} #${n}`, () => execFileSync(process.execPath, ['--check', temp], { stdio: 'pipe' }));
    }
  }
} finally {
  for (const file of tempFiles) if (existsSync(file)) unlinkSync(file);
}

console.log(`TOTAL ${checks} static checks passed`);
