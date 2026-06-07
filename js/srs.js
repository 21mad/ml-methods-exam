// SM-2 spaced repetition algorithm.
// State per card: { ef, interval, reps, due, lapses }
// Grades: 0..5 (SuperMemo scale).

const DAY = 24 * 60 * 60 * 1000;

export function initialState() {
  return { ef: 2.5, interval: 0, reps: 0, due: Date.now(), lapses: 0 };
}

export function nextState(prev, grade) {
  let { ef = 2.5, interval = 0, reps = 0, lapses = 0 } = prev || initialState();
  const q = Math.max(0, Math.min(5, Math.round(grade)));

  if (q < 3) {
    // Failure: reset reps, force quick review
    reps = 0;
    interval = 0; // shown again in same session
    lapses += 1;
  } else {
    if (reps === 0) interval = 1;
    else if (reps === 1) interval = 6;
    else interval = Math.round(interval * ef);
    reps += 1;
  }
  // Update easiness factor
  ef = ef + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02));
  if (ef < 1.3) ef = 1.3;

  const due = interval === 0
    ? Date.now() + 60 * 1000 // ~ 1 min — show again same session
    : Date.now() + interval * DAY;

  return { ef: round2(ef), interval, reps, due, lapses };
}

function round2(x) { return Math.round(x * 100) / 100; }

export function isDue(state, now = Date.now()) {
  if (!state) return true; // new card
  return (state.due ?? 0) <= now;
}

export function timeUntilDue(state, now = Date.now()) {
  if (!state) return 0;
  return Math.max(0, (state.due ?? 0) - now);
}

// Human-readable label for next interval at each grade — used as button hint.
export function intervalHints(prev) {
  return [0, 1, 2, 3, 4, 5].map((g) => {
    const next = nextState(prev || initialState(), g);
    if (next.interval === 0) return { grade: g, label: "<1д" };
    if (next.interval === 1) return { grade: g, label: "1д" };
    if (next.interval < 30) return { grade: g, label: `${next.interval}д` };
    if (next.interval < 365) return { grade: g, label: `${Math.round(next.interval / 30)}мес` };
    return { grade: g, label: `${(next.interval / 365).toFixed(1)}г` };
  });
}
