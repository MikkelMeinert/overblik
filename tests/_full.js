// The suites from before 26 Dec test the full app, which the calm view hides but does not remove. Run them with
//   node -r ./tests/_full.js tests/test_x.js      (tests/run.sh does it for all)
// Every browser context they open starts with the full view switched on. test_calm.js tests the calm view and runs without it.
const pw = require("playwright"), launch = pw.chromium.launch.bind(pw.chromium);
pw.chromium.launch = async (...a) => { const b = await launch(...a), mk = b.newContext.bind(b);
  b.newContext = async (...c) => { const x = await mk(...c); await x.addInitScript(() => { window.OVERBLIK_VIEW = "full"; }); return x; };
  return b; };
const L = pw.chromium.launchPersistentContext && pw.chromium.launchPersistentContext.bind(pw.chromium);
if (L) pw.chromium.launchPersistentContext = async (...a) => { const x = await L(...a); await x.addInitScript(() => { window.OVERBLIK_VIEW = "full"; }); return x; };
