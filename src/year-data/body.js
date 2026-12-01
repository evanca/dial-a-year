// Reads a JSON response body with a byte cap: a declared
// Content-Length over the cap is refused before any byte is read, and a
// streamed body stops the moment it passes the cap, so a huge or endless
// file never fills memory before the schema check. Throws an error with
// `tooLarge: true`; any other failure is a body that is not JSON.

export const MAX_BODY_BYTES = 512 * 1024;

const tooLarge = (max) => Object.assign(new Error(`body over ${max} bytes`), { tooLarge: true });

async function readStream(body, max) {
  const reader = body.getReader();
  const chunks = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await reader.cancel().catch(() => {});
      throw tooLarge(max);
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let at = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, at);
    at += chunk.byteLength;
  }
  return new TextDecoder().decode(bytes);
}

export async function readJsonCapped(response, max = MAX_BODY_BYTES) {
  const declared = Number(response.headers?.get?.('content-length'));
  if (Number.isFinite(declared) && declared > max) throw tooLarge(max);
  if (typeof response.body?.getReader === 'function') return JSON.parse(await readStream(response.body, max));
  if (typeof response.text === 'function') {
    const text = await response.text();
    // UTF-16 length is at most the UTF-8 byte count, so this never refuses a
    // body under the cap; the stream path above counts real bytes.
    if (text.length > max) throw tooLarge(max);
    return JSON.parse(text);
  }
  return response.json(); // test doubles without a body; real responses have one
}
