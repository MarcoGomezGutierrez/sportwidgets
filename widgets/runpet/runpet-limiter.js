// Request limiter for the Garmin Personal API. Garmin says rate limits exist but publishes no numbers or time window, and a
// client "should handle rate-limit responses and adjust request frequency accordingly" (Personal API FAQ). So we are conservative:
//  - a minimum gap between two requests (a queue: one request at a time, never a burst),
//  - a budget per run and a budget per hour (shared by every run, stored in `log`),
//  - after an HTTP 429 we STOP and pause for at least an hour (no retries: hammering a limited API can make a block longer).
// Pure logic: time, sleep and storage are injected, so it is testable. When the budget is used up it throws RateLimitError; the sync
// keeps the progress already saved and continues in the next run, so a long history simply takes several runs.
class RateLimitError extends Error {
  constructor(message, until) { super(message); this.name = 'RateLimitError'; this.until = until || 0 }
}
const stamp = ms => new Date(ms).toISOString().slice(0, 16).replace('T', ' ') + ' UTC';

// o: { log:{load,save}, maxPerRun, maxPerHour, minGapMs, blockMs, now(), sleep(ms) }
function createLimiter(o) {
  const cfg = Object.assign({ maxPerRun: 40, maxPerHour: 60, minGapMs: 1500, blockMs: 3600000 }, o);
  const now = o.now || Date.now, sleep = o.sleep || (ms => new Promise(r => setTimeout(r, ms)));
  let ran = 0, last = 0;
  const read = () => { const s = cfg.log.load() || {}; return { times: Array.isArray(s.times) ? s.times : [], blockedUntil: s.blockedUntil || 0 } };

  async function gate() { // call before every request
    const t = now(), s = read();
    s.times = s.times.filter(x => t - x < 3600000);
    if (s.blockedUntil > t) throw new RateLimitError('Garmin asked us to slow down (HTTP 429). Paused until ' + stamp(s.blockedUntil) + '.', s.blockedUntil);
    if (ran >= cfg.maxPerRun) throw new RateLimitError('Request budget of this run reached (' + cfg.maxPerRun + '). The rest continues in the next run.', 0);
    if (s.times.length >= cfg.maxPerHour) { const until = s.times[s.times.length - cfg.maxPerHour] + 3600000; throw new RateLimitError('Hourly budget reached (' + cfg.maxPerHour + ' requests). Next request allowed at ' + stamp(until) + '.', until) }
    const wait = last + cfg.minGapMs - t;
    if (wait > 0) await sleep(wait);
    ran++; last = now(); s.times.push(last); cfg.log.save(s);
  }
  // wraps an async request function; an error with status 429 starts the pause (Retry-After is respected if longer)
  function wrap(fn) {
    return async (...args) => {
      await gate();
      try { return await fn(...args) } catch (e) {
        if (e && e.status === 429) { const s = read(); s.blockedUntil = now() + Math.max(cfg.blockMs, (e.retryAfter || 0) * 1000); cfg.log.save(s) }
        throw e;
      }
    };
  }
  const status = () => { const t = now(), s = read(); return { usedThisRun: ran, usedLastHour: s.times.filter(x => t - x < 3600000).length, blockedUntil: s.blockedUntil > t ? s.blockedUntil : 0 } };
  return { gate, wrap, status };
}
if (typeof module !== 'undefined') module.exports = { createLimiter, RateLimitError, stamp };
