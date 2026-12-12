const CAPTION_URL = /^https:\/\/ocw\.mit\.edu\/courses\/[a-z0-9][a-z0-9._-]*\/[\w.-]+\.(?:vtt|webvtt)$/;
const MAX_BYTES = 2 * 1024 * 1024;

export const isMitOcwCaptionUrl = (ref: string): boolean => CAPTION_URL.test(ref);

export async function fetchMitOcwVtt(ref: string): Promise<string> {
  if (!isMitOcwCaptionUrl(ref)) throw new Error("Unrecognised MIT OpenCourseWare caption URL");

  const res = await fetch(ref, { redirect: "error", signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`Caption download failed (HTTP ${res.status})`);
  if (Number(res.headers.get("content-length")) > MAX_BYTES) throw new Error("Caption file is too large");

  const body = await res.text();
  if (body.length > MAX_BYTES) throw new Error("Caption file is too large");
  return body;
}
