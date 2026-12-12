export const documentLimit = 128 * 1024;
export function fetchTimeout() {
  if (typeof AbortSignal.timeout === 'function') return AbortSignal.timeout(12_000);
  const controller = new AbortController();
  setTimeout(() => controller.abort(), 12_000);
  return controller.signal;
}

export class RejectedContent extends Error {}

export async function boundedText(response: Response, budget: number, types: RegExp) {
  const type = response.headers.get('content-type')?.split(';')[0]?.trim() ?? '';
  if (!types.test(type)) {
    await response.body?.cancel().catch(() => undefined);
    throw new Error('Unexpected source response type.');
  }
  if (Number(response.headers.get('content-length')) > budget) {
    await response.body?.cancel().catch(() => undefined);
    throw new RejectedContent('Source exceeds the size limit.');
  }
  if (!response.body) return '';
  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
  let bytes = 0;
  let result = '';
  function decode(value?: Uint8Array) {
    try {
      return decoder.decode(value, { stream: !!value });
    } catch {
      throw new RejectedContent('Source is not valid UTF-8.');
    }
  }
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.length;
      if (bytes > budget) throw new RejectedContent('Source exceeds the size limit.');
      result += decode(value);
    }
    return result + decode();
  } catch (error) {
    await reader.cancel().catch(() => undefined);
    throw error;
  } finally {
    reader.releaseLock();
  }
}

export const documentMime = /^(?:text\/(?:plain|(?:x-)?markdown|mdx)|application\/(?:mdx|octet-stream))$/i;
export const jsonMime = /^application\/(?:json|[\w.+-]+\+json)$/i;
