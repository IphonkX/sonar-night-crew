// Pass schedule for the unattended loop. The event requires a run log
// spanning at least the requested hours, so the loop must still run a
// pass at (or just after) the deadline instead of stopping one interval
// early: a 6-hour loop at 30-minute intervals passes at 0, 0.5, ...,
// 5.5 and 6.0 hours, and the first-to-last log timestamps span the
// full 6 hours.
export function passTimes(startMs, hours, intervalMin) {
  const times = [];
  const deadline = startMs + hours * 3600_000;
  const step = intervalMin * 60_000;
  for (let t = startMs; t < deadline; t += step) times.push(t);
  times.push(deadline);
  return times;
}

export function sleepUntilNextPass(nowMs, startMs, hours, intervalMin) {
  const next = passTimes(startMs, hours, intervalMin).find((t) => t > nowMs);
  return next === undefined ? null : next - nowMs;
}
