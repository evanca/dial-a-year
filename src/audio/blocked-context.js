// Review hook (?audio-blocked): an AudioContext that behaves like one iOS or
// Safari keeps blocked. It reads 'suspended' whatever the browser does and
// resume() changes nothing, so "Tap to enable sound." can be seen and
// screenshotted on any browser.
export function createBlockedContext() {
  const context = new globalThis.AudioContext();
  context.suspend().catch(() => {});
  Object.defineProperty(context, 'state', { get: () => 'suspended' });
  context.resume = () => Promise.resolve();
  return context;
}
