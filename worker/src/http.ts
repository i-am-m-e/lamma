/** What the server's parts share for reading requests and answering them. */
import { isObject, readBody } from './save';

export interface Answer {
  status: number;
  body?: unknown;
  /** Already JSON, as stored. */
  raw?: string;
}

export const answer = (status: number, body?: unknown): Answer => ({ status, body });
export const invalid = () => answer(400, { error: 'invalid' });
export const waitFor = (seconds: number) => answer(429, { error: 'wait', retryAfter: seconds });

export const address = (request: Request) => request.headers.get('cf-connecting-ip') ?? 'unknown';

export async function readJson(request: Request): Promise<Record<string, unknown> | 'big' | null> {
  const raw = await readBody(request);
  if (raw === undefined) return 'big';
  try {
    const data: unknown = JSON.parse(raw);
    return isObject(data) ? data : null;
  } catch {
    return null;
  }
}
