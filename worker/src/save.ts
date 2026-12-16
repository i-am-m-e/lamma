/** A saved copy of progress, as both progress codes and accounts keep it. */

export const MAX_BYTES = 64 * 1024;
const VERSIONS = [1, 2];

export const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * A save is a progress object with a known version, and the time it was saved. Returns it tidied,
 * or null. With blankName, the learner's name is emptied: accounts never hold one.
 */
export function validSave(raw: string, blankName = false): string | null {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isObject(data) || !isObject(data.progress) || !VERSIONS.includes(data.progress.version as number)) return null;
  if (typeof data.savedAt !== 'string' || Number.isNaN(Date.parse(data.savedAt))) return null;
  let progress = data.progress;
  if (blankName && isObject(progress.settings) && 'name' in progress.settings) {
    progress = { ...progress, settings: { ...progress.settings, name: '' } };
  }
  return JSON.stringify({ progress, savedAt: data.savedAt });
}

/** The request's text, or undefined when it is over 64 KB. */
export async function readBody(request: Request): Promise<string | undefined> {
  if (Number(request.headers.get('content-length') ?? 0) > MAX_BYTES) return undefined;
  const raw = await request.text();
  return new TextEncoder().encode(raw).length > MAX_BYTES ? undefined : raw;
}

/** What a retired progress code holds once its progress belongs to an account. */
export const RETIRED = JSON.stringify({ retired: true });

export function isRetired(saved: string): boolean {
  try {
    const data: unknown = JSON.parse(saved);
    return isObject(data) && data.retired === true;
  } catch {
    return false;
  }
}
