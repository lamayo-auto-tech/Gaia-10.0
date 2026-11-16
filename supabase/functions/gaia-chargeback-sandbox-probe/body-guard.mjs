/**
 * Supabase Dashboard may transmit an empty stream or an empty JSON object
 * when the request editor appears blank. Both contain no user data.
 * Reject all other POST bodies with bounded memory/read iterations.
 */
export async function allowedProbeBody(request) {
  if (request.body === null) return true;
  const reader = request.body.getReader();
  const chunks = [];
  let size = 0;
  let iterations = 0;
  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      iterations += 1;
      if (iterations > 16 || chunk.value.byteLength > 16 - size) return false;
      chunks.push(chunk.value);
      size += chunk.value.byteLength;
    }
    const body = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) {
      body.set(chunk, offset);
      offset += chunk.byteLength;
    }
    const text = new TextDecoder('utf-8', {fatal: true}).decode(body).trim();
    return text === '' || text === '{}';
  } catch {
    return false;
  } finally {
    try { await reader.cancel(); } catch { /* previously closed */ }
    reader.releaseLock();
  }
}
