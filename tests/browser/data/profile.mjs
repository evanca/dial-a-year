// A sampling CPU profile of the page's main thread (CDP Profiler) around
// `during()`, summed into the functions with the most self time, to say
// what a long task in the trace is made of.
export async function profileTop(page, during, { top = 8, intervalUs = 200 } = {}) {
  await page.send('Profiler.enable');
  await page.send('Profiler.setSamplingInterval', { interval: intervalUs });
  await page.send('Profiler.start');
  let profile;
  try {
    await during();
  } finally {
    ({ profile } = await page.send('Profiler.stop'));
    await page.send('Profiler.disable');
  }
  const byId = new Map(profile.nodes.map((n) => [n.id, n]));
  const self = new Map();
  profile.samples.forEach((id, i) => {
    const { functionName, url, lineNumber } = byId.get(id).callFrame;
    const key = `${functionName || '(anonymous)'} ${url.replace(/^.*?\/\/[^/]+/, '')}${url ? `:${lineNumber + 1}` : ''}`.trim();
    self.set(key, (self.get(key) ?? 0) + (profile.timeDeltas[i] ?? 0));
  });
  return [...self].filter(([k]) => !/^\((idle|program)\)/.test(k)).sort((a, b) => b[1] - a[1]).slice(0, top)
    .map(([k, us]) => `${k} ${Math.round(us / 1000)} ms`);
}
