#!/usr/bin/env node
// Builds index.html from src/ (R1, 12 Dec 2026). Plain concatenation, no dependencies, one script scope as before:
// src/shell.html holds the page with two marker lines, @@CSS@@ inside <style> and @@JS@@ inside <script>; the first is
// replaced by src/app.css, the second by the scripts below, in this order. Pages serves the built index.html from the
// repo root, so it stays committed: edit src/, run `node build.js`, commit both. tests/test_build.js fails when they differ.
//   node build.js          writes index.html
//   node build.js --check  writes nothing; exit 1 when index.html is not what src/ makes
const fs = require("fs"), path = require("path");
const ROOT = __dirname, SRC = path.join(ROOT, "src");
const SCRIPTS = [
  "01-template.js",       // the template week and its validation
  "02-state.js",          // state kept on the device, dates, to-do ordering
  "03-sync.js",           // GitHub Contents API and the one sync layer (every hub file the app writes)
  "04-capture-parse.js",  // events, repeats and the event form read from his words
  "05-hub-writes.js",     // out of office, accepts, the block log
  "06-themes.js",         // themes with a weekly budget, sessions
  "07-tankebaenken.js",   // Tankebænken folded in, training rows, practice counts
  "08-cards.js",          // reading the planner's cards
  "09-render.js",         // pages, packing, groups, end of day
  "10-dec10.js",          // the usage review picks of 10 Dec, usage counters
  "10b-capture-stream.js",// R2: one capture stream, notes, triage filing notes with Undo
  "10c-day-record.js",    // R3: the day record (Days on the Journal page) and the day's question under Today
  "10d-desk.js",          // R4: the Mac desk (three columns from 900 px), the writing pane, keys and search
  "10e-plan-week.js",     // R5: Plan the week (Sunday to Monday noon), bookable theme sessions, the booked row on Today
  "10f-ideas-reading.js", // R6: the mentor card, an idea's outcome, one thing from a reading, the book page
  "10g-projects.js",      // R7: projects and Focus, + Step, a project offered, the next step first, the quarter review
  "10h-trends-people.js", "10i-reminders.js", "10j-groceries.js", "10k-calm.js", "10l-trips.js", // the calm view and the trip packing list (26 Dec); R8: trends on the Week page (small multiples, skips by weekday), People and when he last saw them
  "11-interactions.js",   // taps, capture, edit
  "12-push-init.js",      // offline shell, push, start-up
];

function build(){
  const shell = fs.readFileSync(path.join(SRC, "shell.html"), "utf8");
  const listed = new Set(SCRIPTS), found = fs.readdirSync(SRC).filter(f => f.endsWith(".js"));
  const stray = found.filter(f => !listed.has(f)), missing = SCRIPTS.filter(f => !found.includes(f));
  if (stray.length || missing.length) throw new Error(`src/ and SCRIPTS disagree. Not listed: ${stray.join(", ") || "none"}. Missing: ${missing.join(", ") || "none"}`);
  const css = fs.readFileSync(path.join(SRC, "app.css"), "utf8");
  const js = SCRIPTS.map(f => fs.readFileSync(path.join(SRC, f), "utf8")).join("");
  const parts = shell.split("@@CSS@@\n"); if (parts.length !== 2) throw new Error("shell.html needs exactly one @@CSS@@ line");
  const rest = parts[1].split("@@JS@@\n"); if (rest.length !== 2) throw new Error("shell.html needs exactly one @@JS@@ line");
  return parts[0] + css + rest[0] + js + rest[1];
}

module.exports = { build, SCRIPTS };
if (require.main === module) {
  const out = build(), file = path.join(ROOT, "index.html");
  if (process.argv.includes("--check")) {
    const cur = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "";
    if (cur !== out) { console.error("index.html is not what src/ builds. Run: node build.js"); process.exit(1); }
    console.log("index.html matches src/ (" + out.length + " bytes)");
  } else { fs.writeFileSync(file, out); console.log("index.html written (" + out.length + " bytes)"); }
}
