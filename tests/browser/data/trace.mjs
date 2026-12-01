// A Chrome performance trace over CDP, and the page's long tasks in it: the
// renderer main thread's top-level tasks over 50 ms, each named by the
// biggest piece of work inside it, with the user-timing marks the recorder
// sets (data:select:YYYY, data:settled:YYYY, data:pins) to place them.
const CATEGORIES = ['toplevel', 'blink.user_timing', 'devtools.timeline', 'v8.execute'];
const TASKS = new Set(['RunTask', 'ThreadControllerImpl::RunTask']);
export const LONG_MS = 50;

export async function startTrace(page) {
  await page.send('Tracing.start', {
    transferMode: 'ReturnAsStream',
    traceConfig: { recordMode: 'recordContinuously', includedCategories: CATEGORIES },
  });
}

export async function stopTrace(page) {
  const done = new Promise((r) => {
    const off = page.on('Tracing.tracingComplete', (p) => (off(), r(p.stream)));
  });
  await page.send('Tracing.end');
  const handle = await done;
  let text = '';
  for (;;) {
    const { data, eof, base64Encoded } = await page.send('IO.read', { handle, size: 4 << 20 });
    text += base64Encoded ? Buffer.from(data, 'base64').toString('utf8') : data;
    if (eof) break;
  }
  await page.send('IO.close', { handle });
  const parsed = JSON.parse(text);
  return Array.isArray(parsed) ? parsed : parsed.traceEvents;
}

// The main thread is the CrRendererMain that holds our marks.
function mainThread(events) {
  const mark = events.find((e) => e.name?.startsWith('data:select:'));
  if (!mark) throw new Error('trace has no data:select mark');
  return { pid: mark.pid, tid: events.find((e) => e.pid === mark.pid && e.name === 'thread_name'
    && e.args?.name === 'CrRendererMain')?.tid ?? mark.tid };
}

function label(e) {
  const d = e.args?.data ?? e.args?.beginData ?? {};
  const where = d.url ? ` ${d.url.replace(/^.*?\/\/[^/]+/, '')}${d.functionName ? ` ${d.functionName}` : ''}` : '';
  return `${e.name}${where}`;
}

// Where a task's time went: self time (own duration less its children's)
// summed by event name, the top three, e.g. "Paint 4100, Layout 120".
function selfTimes(inner) {
  const byStart = [...inner].sort((a, b) => a.ts - b.ts || b.dur - a.dur);
  const self = new Map(byStart.map((e) => [e, e.dur]));
  const stack = [];
  for (const e of byStart) {
    while (stack.length && stack.at(-1).ts + stack.at(-1).dur <= e.ts) stack.pop();
    if (stack.length) self.set(stack.at(-1), self.get(stack.at(-1)) - e.dur);
    stack.push(e);
  }
  const total = new Map();
  for (const [e, us] of self) total.set(e.name, (total.get(e.name) ?? 0) + Math.max(0, us));
  return [...total].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([n, us]) => `${n} ${Math.round(us / 1000)}`).join(', ');
}

// { marks: { name: ms }, tasks: [{ at, dur, what, self }] } in ms since the first
// data:select mark.
export function longTasks(events) {
  const { pid, tid } = mainThread(events);
  const main = events.filter((e) => e.pid === pid && e.tid === tid && e.ph === 'X' && e.dur);
  const marks = {};
  for (const e of events) if (e.pid === pid && e.name?.startsWith('data:') && !(e.name in marks)) marks[e.name] = e.ts;
  const zero = Math.min(...Object.entries(marks).filter(([n]) => n.startsWith('data:select:')).map(([, ts]) => ts));
  const tasks = main.filter((e) => TASKS.has(e.name) && e.dur > LONG_MS * 1000).map((task) => {
    const end = task.ts + task.dur;
    const inner = main.filter((e) => !TASKS.has(e.name) && e.ts >= task.ts && e.ts + e.dur <= end && e !== task)
      .sort((a, b) => b.dur - a.dur);
    return { at: (task.ts - zero) / 1000, dur: task.dur / 1000, what: inner.slice(0, 2).map(label).join(' > ') || 'unattributed', self: selfTimes(inner) };
  });
  return { marks: Object.fromEntries(Object.entries(marks).map(([n, ts]) => [n, (ts - zero) / 1000])), tasks };
}

export const describe = (tasks) => tasks.map((x) => `${Math.round(x.dur)} ms @ ${Math.round(x.at)} (${x.what}; self ${x.self})`).join('; ') || 'none';
