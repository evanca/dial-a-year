// Starts every shader program of the room compiling before anything needs it.
// three.js builds a program on the first frame that draws a mesh, so
// the haunts (hidden until they show) and the dial view's objects (outside
// the room view's frustum) would otherwise compile in the middle of an
// animation. renderer.compileAsync visits every mesh, visible or not, and
// uses KHR_parallel_shader_compile where it exists, so the main thread is
// not blocked while the driver links.
//
// The scene is drawn into the composer's render target, where three picks
// linear output and no tone mapping; the compile has to run with that same
// target or it would build programs the frames never use.
//
// shortcut: shadow-depth programs are not covered (compile only builds scene
// materials); upgrade if a first shadow redraw shows a hitch.
export function warmUp({ renderer, scene, camera, target = null }) {
  if (typeof renderer.compileAsync !== 'function') return Promise.resolve(false);
  const previous = renderer.getRenderTarget();
  try {
    renderer.setRenderTarget(target);
    // compileAsync does its program setup before it returns the promise.
    return renderer.compileAsync(scene, camera).then(
      () => true,
      () => false,
    );
  } catch {
    return Promise.resolve(false);
  } finally {
    renderer.setRenderTarget(previous);
  }
}
