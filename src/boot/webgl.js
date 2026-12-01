// Can this browser open the room? The room's renderer needs WebGL 2. The
// probe context is released at once, so it never counts against the
// browser's context limit. `?nowebgl` forces the 2D fallback for tests and
// review. `createCanvas` is for tests.
export function hasWebGL({ params = new URLSearchParams(), createCanvas = () => document.createElement('canvas') } = {}) {
  if (params.has('nowebgl')) return false;
  try {
    const gl = createCanvas().getContext('webgl2');
    if (!gl) return false;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return true;
  } catch {
    return false;
  }
}
