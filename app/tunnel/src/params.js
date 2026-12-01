// Tunnel page knobs, from the query string:
//   ?year=1985     the year at the centre (1940–2025)
//   ?t=4.5         freeze: draw the frame at 4.5 s and stop (screenshots)
//   ?reduced=1|0   override the OS reduced-motion setting
//   ?tier=high|mid|low   force a quality tier
//   ?nogl=1        force the no-WebGL fallback
//   ?muted=1       no sound; whispers show as captions
//   ?captions=0    captions off (whispers still show while muted)
//   ?autoplay=1    start without the Continue the call gate (no sound)
export function readParams(search = location.search, media = globalThis.matchMedia) {
  const q = new URLSearchParams(search);
  const year = Math.min(2025, Math.max(1940, Number.parseInt(q.get('year') ?? '1985', 10) || 1985));
  const t = q.has('t') ? Math.max(0, Number(q.get('t')) * 1000 || 0) : null;
  const os = Boolean(media?.('(prefers-reduced-motion: reduce)').matches);
  const reduced = q.has('reduced') ? q.get('reduced') === '1' : os;
  return {
    year,
    freeze: t,
    reduced,
    tier: q.get('tier'),
    nogl: q.get('nogl') === '1',
    muted: q.get('muted') === '1' || t !== null,
    captions: q.get('captions') !== '0',
    autoplay: q.get('autoplay') === '1',
  };
}
