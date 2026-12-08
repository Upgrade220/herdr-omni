// shown.js: background work that waits while Herdr's window isn't on screen.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const path = require("node:path");

const src = readFileSync(path.join(__dirname, "../mods/better-sidebar/shown.js"), "utf8").replace(/^export /gm, "");
const S = new Function(`${src}\nreturn { windowShown, everyShown, CATCH_UP_MS };`)();

// A cx whose timers the test fires by hand.
function fakeCx() {
  const timers = [];
  return { timers, timer: { every: (ms, fn) => timers.push({ ms, fn }) }, fire(ms) { for (const t of timers) if (t.ms === ms) t.fn(this); } };
}

test("windowShown: only a window reported not visible counts as hidden", () => {
  assert.equal(S.windowShown({ visible: true }), true);
  assert.equal(S.windowShown({ visible: false }), false);
  assert.equal(S.windowShown(null), true, "no window (a check): run");
});

test("everyShown: runs on its interval while shown, skips while hidden", () => {
  const cx = fakeCx(); let shown = true; let runs = 0;
  S.everyShown(cx, 15000, () => runs++, () => shown);
  cx.fire(15000); assert.equal(runs, 1);
  shown = false; cx.fire(15000); cx.fire(15000); assert.equal(runs, 1);
});

test("everyShown: catches up once, within a second of the window showing again", () => {
  const cx = fakeCx(); let shown = false; let runs = 0;
  S.everyShown(cx, 15000, () => runs++, () => shown);
  cx.fire(15000); cx.fire(S.CATCH_UP_MS); assert.equal(runs, 0, "still hidden");
  shown = true; cx.fire(S.CATCH_UP_MS); assert.equal(runs, 1);
  cx.fire(S.CATCH_UP_MS); assert.equal(runs, 1, "only once");
});

test("everyShown: nothing missed, no catch-up; short intervals need none", () => {
  const cx = fakeCx(); let runs = 0;
  S.everyShown(cx, 15000, () => runs++, () => true);
  cx.fire(S.CATCH_UP_MS); assert.equal(runs, 0);
  const fast = fakeCx();
  S.everyShown(fast, 250, () => {}, () => true);
  assert.equal(fast.timers.length, 1);
});
