import { vi } from 'vitest';

type Answer = Pick<Response, 'ok' | 'status' | 'json' | 'arrayBuffer'>;

export const reply = (content: unknown): Answer => ({
  ok: true,
  status: 200,
  json: async () => content,
  arrayBuffer: async () => new Uint8Array(content as Buffer).buffer,
});

export const failWith = (status: number): Answer => ({ ...reply(null), ok: false, status });

// Replaces the network. Returns the list of requested addresses, which grows with every request.
export function stubFetch(answer: (url: URL) => Answer): URL[] {
  const urls: URL[] = [];
  vi.stubGlobal('fetch', async (address: string) => {
    const url = new URL(address);
    urls.push(url);
    return answer(url);
  });
  return urls;
}
