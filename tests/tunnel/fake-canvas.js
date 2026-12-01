// A recording 2D canvas for the painters: every call is logged, nothing is drawn.
export function fakeCtx(w = 10, h = 10) {
  const calls = [];
  const target = {
    calls,
    measureText: (t) => ({ width: String(t).length * 8 }),
    createLinearGradient: () => ({ addColorStop() {} }),
    createRadialGradient: () => ({ addColorStop() {} }),
    getImageData: (x, y, iw, ih) => ({ data: new Uint8ClampedArray(iw * ih * 4).fill(128) }),
  };
  return new Proxy(target, {
    get: (t, k) => (k in t ? t[k] : (...args) => { calls.push([k, ...args]); }),
    set: (t, k, v) => { calls.push(['set', k, v]); return true; },
  });
}

export function fakeDoc() {
  const made = [];
  return {
    made,
    createElement(tag) {
      const c = { tag, width: 0, height: 0, ctx: fakeCtx(), getContext() { return this.ctx; } };
      made.push(c);
      return c;
    },
  };
}

export function withDocument(fn) {
  const doc = fakeDoc();
  const prev = globalThis.document;
  globalThis.document = doc;
  try { return fn(doc); } finally { globalThis.document = prev; }
}
