// Tests for runpet-limiter.js with a fake clock. Run: node test-limiter.js
const { createLimiter, RateLimitError } = require('./runpet-limiter.js');
let fails = 0;
const ok = (name, cond, extra) => { if (!cond) fails++; console.log((cond ? 'ok   ' : 'FAIL ') + name + (extra ? '  ' + extra : '')) };
const mem = () => { let v = null; return { load: () => v && JSON.parse(v), save: s => { v = JSON.stringify(s) } } };
const clock = () => { let t = 1e12; return { now: () => t, sleep: async ms => { t += ms }, adv: ms => { t += ms }, get t() { return t } } };

(async () => {
  { // requests are spaced, never a burst
    const c = clock(), L = createLimiter({ log: mem(), now: c.now, sleep: c.sleep, minGapMs: 1500, maxPerRun: 100, maxPerHour: 100 });
    const times = []; const f = L.wrap(async () => { times.push(c.now()) });
    for (let i = 0; i < 5; i++) await f();
    ok('requests are at least 1.5 s apart', times.every((t, i) => i === 0 || t - times[i - 1] >= 1500));
  }
  { // per-run budget
    const c = clock(), L = createLimiter({ log: mem(), now: c.now, sleep: c.sleep, maxPerRun: 3, maxPerHour: 100 });
    const f = L.wrap(async () => 1); let err = null;
    for (let i = 0; i < 5; i++) { try { await f() } catch (e) { err = e; break } }
    ok('the run budget stops the 4th request with a RateLimitError', err instanceof RateLimitError && /Request budget/.test(err.message));
  }
  { // hourly budget is shared by several runs (same log), and frees up after an hour
    const c = clock(), log = mem();
    const run = () => createLimiter({ log, now: c.now, sleep: c.sleep, maxPerRun: 100, maxPerHour: 5, minGapMs: 0 });
    let f = run().wrap(async () => 1); for (let i = 0; i < 5; i++) await f();
    f = run().wrap(async () => 1); let err = null; try { await f() } catch (e) { err = e }
    ok('a second run in the same hour cannot exceed the hourly budget', err instanceof RateLimitError && /Hourly/.test(err.message) && err.until > c.now());
    c.adv(3600000 + 1000);
    f = run().wrap(async () => 1); let again = null; try { await f() } catch (e) { again = e }
    ok('after an hour the budget is free again', again === null);
  }
  { // the resume time accounts for entries logged under a bigger budget
    const c = clock(), log = mem(); let f = createLimiter({ log, now: c.now, sleep: c.sleep, maxPerRun: 100, maxPerHour: 90, minGapMs: 60000 }).wrap(async () => 1);
    for (let i = 0; i < 90; i++) await f();
    const first = c.now() - 89 * 60000; let err = null;
    try { await createLimiter({ log, now: c.now, sleep: c.sleep, maxPerHour: 60, minGapMs: 0 }).wrap(async () => 1)() } catch (e) { err = e }
    ok('with 90 logged and a budget of 60 it waits for 31 entries to expire, not 1', err && err.until >= first + 30 * 60000 + 3600000 - 1, err && ((err.until - first - 3600000) / 60000).toFixed(0) + ' min after the first');
  }
  { // 429: stop, pause one hour, no retries, shared by later runs
    const c = clock(), log = mem(); let calls = 0;
    const mk = () => createLimiter({ log, now: c.now, sleep: c.sleep, minGapMs: 0 });
    const boom = () => { const e = new Error('HTTP 429'); e.status = 429; return e };
    let err = null; try { await mk().wrap(async () => { calls++; throw boom() })() } catch (e) { err = e }
    ok('the 429 error is passed on and the request is not retried', err && err.status === 429 && calls === 1);
    let later = null; try { await mk().wrap(async () => { calls++ })() } catch (e) { later = e }
    ok('the next run does not even try for an hour', later instanceof RateLimitError && /Paused until/.test(later.message) && calls === 1);
    c.adv(3600000 + 1000);
    let free = null; try { await mk().wrap(async () => { calls++ })() } catch (e) { free = e }
    ok('after the pause requests are allowed again', free === null && calls === 2);
  }
  { // Retry-After longer than an hour is respected
    const c = clock(), log = mem(), L = createLimiter({ log, now: c.now, sleep: c.sleep, minGapMs: 0 });
    try { await L.wrap(async () => { const e = new Error('x'); e.status = 429; e.retryAfter = 7200; throw e })() } catch (e) {}
    ok('a Retry-After of 2 hours pauses for 2 hours', L.status().blockedUntil - c.now() >= 7200000 - 1000);
  }
  { // other errors do not start a pause
    const c = clock(), log = mem(), L = createLimiter({ log, now: c.now, sleep: c.sleep, minGapMs: 0 });
    try { await L.wrap(async () => { const e = new Error('HTTP 500'); e.status = 500; throw e })() } catch (e) {}
    ok('a server error does not start the pause', L.status().blockedUntil === 0);
  }
  console.log(fails ? '\n' + fails + ' FAILED' : '\nall passed'); process.exit(fails ? 1 : 0);
})();
