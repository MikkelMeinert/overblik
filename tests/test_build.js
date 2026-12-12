// index.html is built from src/ by build.js (R1, 12 Dec). Pages serves the committed index.html, so a change made in src/
// without a build, or in index.html by hand, would deploy something the source does not say. This test catches both.
// Run: node tests/test_build.js   (no browser needed; exit code 0 = all checks passed)
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { build, SCRIPTS } = require('../build.js');

const ROOT = path.resolve(__dirname, '..');
const results = []; let failed = 0;
const check = (name, fn) => { try { fn(); results.push('ok    ' + name); } catch (e) { failed++; results.push('FAIL  ' + name + '\n      ' + String(e.message).split('\n')[0]); } };

const built = build(), file = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
check('index.html is exactly what build.js makes from src/', () => {
  if (built === file) return;
  let i = 0; while (i < built.length && built[i] === file[i]) i++;
  const line = file.slice(0, i).split('\n').length;
  assert.fail(`differs from line ${line} of index.html; run node build.js`);
});
check('every script in src/ is listed once, in a fixed order', () => {
  const found = fs.readdirSync(path.join(ROOT, 'src')).filter(f => f.endsWith('.js')).sort();
  assert.deepStrictEqual([...SCRIPTS].sort(), found);
  assert.strictEqual(new Set(SCRIPTS).size, SCRIPTS.length);
});
check('one style block and one script block, markers all replaced', () => {
  assert.strictEqual((built.match(/<style>/g) || []).length, 1);
  assert.strictEqual((built.match(/<script>/g) || []).length, 1);
  assert.ok(!/@@(CSS|JS)@@/.test(built));
});
check('the built script parses as one classic script', () => {
  const js = built.split('<script>')[1].split('</script>')[0];
  new Function(js);   // a syntax error in any part throws here, before a browser ever sees it
});
check('the service worker caches the built page', () => {
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  assert.ok(/const CACHE = "overblik-v\d+"/.test(sw));
  assert.ok(sw.includes('"index.html"'));
});
check('no id is written in two places (R4: a second "w-day" broke the Add what happened form)', () => {
  // Literal ids in the shell and the scripts; two branches of one renderer may write the same id, listed here by name.
  const BRANCHES = new Set(['sw-done']);
  const ids = (built.match(/id="[a-zA-Z][\w-]*"/g) || []).map(x => x.slice(4, -1)), seen = new Map();
  ids.forEach(id => seen.set(id, (seen.get(id) || 0) + 1));
  assert.deepStrictEqual([...seen].filter(([id, n]) => n > 1 && !BRANCHES.has(id)).map(([id]) => id), []);
});

console.log(results.join('\n'));
console.log(failed ? `\n${failed} FAILED` : '\nall passed');
process.exit(failed ? 1 : 0);
