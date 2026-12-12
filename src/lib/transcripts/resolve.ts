import { LANGUAGES, type Lang } from "@/lib/languages";
import { PROVIDER_NAME, type CourseProvider } from "@/lib/courses/providers";

import { mergeCues, type Segment } from "./merge";
import { type Cue, parseVtt } from "./vtt";

/**
 * Where a lecture's subtitles come from, in order of preference.
 *
 * English: the provider's caption file, then the YouTube track. Another
 * language: a matching provider track, then machine translation from English.
 *
 * The fetchers are passed in, so the chain is tested without the network and
 * the same code runs in the job, the spike and scripts.
 */

export interface TranscriptSources {
  nptelVtt: (ref: string) => Promise<string>;
  mitOcwVtt: (ref: string) => Promise<string>;
  youtubeCues: (videoId: string) => Promise<Cue[]>;
  translate: (english: Segment[], lang: Lang, opts?: TranslateRun) => Promise<{ segments: Segment[]; model: string }>;
}

/** How a translation run is labelled, resumed and checkpointed (see translateSegments). */
export interface TranslateRun {
  /** Labels the Sarvam calls in logs, e.g. "lecture 325080ef/hi". */
  tag?: string;
  already?: ReadonlyMap<number, string>;
  onTranslated?: (items: { i: number; text: string }[]) => void | Promise<void>;
}

export interface LectureRefs {
  provider?: CourseProvider;
  youtubeId: string | null;
  vttRefs: Record<string, string>;
}

export interface Resolved {
  source: CourseProvider | "youtube" | "sarvam";
  segments: Segment[];
  durationSec: number;
  model: string | null;
  /** What was tried and why it didn't work, for logs and the failure message. */
  attempts: string[];
}

export class TranscriptUnavailableError extends Error {
  constructor(
    readonly lang: Lang,
    readonly attempts: string[],
  ) {
    super(`No ${LANGUAGES[lang].name} transcript: ${attempts.join("; ")}`);
    this.name = "TranscriptUnavailableError";
  }
}

/** A human track whose length is off from the English by more than this is for a different cut. */
const MAX_DURATION_DRIFT = 0.1;

const durationOf = (segments: Segment[]) => Math.max(0, ...segments.map((s) => s.endSec));
const reason = (err: unknown) => (err instanceof Error ? err.message : String(err));

async function fromProvider(provider: CourseProvider, ref: string, sources: TranscriptSources): Promise<Segment[]> {
  const fetchVtt = provider === "mitOcw" ? sources.mitOcwVtt : sources.nptelVtt;
  const segments = mergeCues(parseVtt(await fetchVtt(ref)));
  if (segments.length === 0) throw new Error("caption file has no cues");
  return segments;
}

export async function resolveEnglish(lecture: LectureRefs, sources: TranscriptSources): Promise<Resolved> {
  const attempts: string[] = [];
  const provider = lecture.provider ?? "nptel";

  const ref = lecture.vttRefs[LANGUAGES.en.nptelName];
  if (ref) {
    try {
      const segments = await fromProvider(provider, ref, sources);
      return { source: provider, segments, durationSec: durationOf(segments), model: null, attempts };
    } catch (err) {
      attempts.push(`${PROVIDER_NAME[provider]} caption file: ${reason(err)}`);
    }
  } else {
    attempts.push(`${PROVIDER_NAME[provider]} lists no English caption file`);
  }

  if (lecture.youtubeId) {
    try {
      const segments = mergeCues(await sources.youtubeCues(lecture.youtubeId));
      if (segments.length === 0) throw new Error("caption track has no cues");
      return { source: "youtube", segments, durationSec: durationOf(segments), model: null, attempts };
    } catch (err) {
      attempts.push(`YouTube captions: ${reason(err)}`);
    }
  } else {
    attempts.push("lecture has no YouTube video");
  }

  throw new TranscriptUnavailableError("en", attempts);
}

export async function resolveLanguage(
  lecture: LectureRefs,
  lang: Lang,
  english: Resolved,
  sources: TranscriptSources,
  run?: TranslateRun,
): Promise<Resolved> {
  if (lang === "en") return english;
  const attempts: string[] = [];
  const provider = lecture.provider ?? "nptel";

  const ref = lecture.vttRefs[LANGUAGES[lang].nptelName];
  if (ref) {
    try {
      const segments = await fromProvider(provider, ref, sources);
      const durationSec = durationOf(segments);
      const drift = Math.abs(durationSec - english.durationSec) / english.durationSec;
      if (drift > MAX_DURATION_DRIFT) {
        throw new Error(
          `runs ${Math.round(durationSec)}s against the English ${Math.round(english.durationSec)}s; likely a different cut`,
        );
      }
      return { source: provider, segments, durationSec, model: null, attempts };
    } catch (err) {
      attempts.push(`${PROVIDER_NAME[provider]} ${LANGUAGES[lang].name} caption file: ${reason(err)}`);
    }
  }

  try {
    const { segments, model } = await sources.translate(english.segments, lang, run);
    return { source: "sarvam", segments, durationSec: english.durationSec, model, attempts };
  } catch (err) {
    attempts.push(`machine translation: ${reason(err)}`);
    throw new TranscriptUnavailableError(lang, attempts);
  }
}
