// Background work that can wait while Herdr's window isn't on screen (minimized, fully covered, on
// another Space, display asleep). Pure: callers pass `shown`, e.g. () => windowShown(window()).

// How soon skipped work runs once the window shows again.
export const CATCH_UP_MS = 1000;

// window()?.visible, with no window (a check) counting as shown.
export function windowShown(win) {
  return win?.visible !== false;
}

// cx.timer.every(ms, fn), but skipped while hidden; if anything was skipped, fn runs once within
// CATCH_UP_MS of the window showing again instead of waiting out the rest of a long interval.
export function everyShown(cx, ms, fn, shown) {
  let missed = false;
  cx.timer.every(ms, (cx) => {
    if (!shown()) { missed = true; return; }
    missed = false;
    fn(cx);
  });
  if (ms > CATCH_UP_MS) {
    cx.timer.every(CATCH_UP_MS, (cx) => {
      if (!missed || !shown()) return;
      missed = false;
      fn(cx);
    });
  }
}
