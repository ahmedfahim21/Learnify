import { type Lang, isLang } from "@/lib/languages";
import { lectureStatus, type LectureStatus } from "@/lib/jobs/prepare";
import { identifyCards, type IdentifiedCard } from "@/lib/flashcards/review";
import { type PublicPack, publicPack } from "@/lib/study/grading";
import { dbPackDeps } from "@/lib/study/store";
import type { Segment } from "@/lib/transcripts/merge";
import { dbDeps as transcriptDeps } from "@/lib/transcripts/store";
import type { Transcript } from "@/db/schema";

/**
 * What the lecture player reads: the lecture, its subtitles in English and
 * the chosen language, the study pack without answer keys, and how far
 * preparation has got. Shared by GET /api/lectures/[id] and the prepare route.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Validate route input before it reaches Postgres (a malformed uuid is a 500 there, not a 400). */
export function parseLectureRequest(lectureId: string, langParam: string | null): { lectureId: string; lang: Lang } | Response {
  if (!UUID.test(lectureId)) return Response.json({ error: "Lecture id must be a uuid." }, { status: 400 });
  const lang = langParam ?? "en";
  if (!isLang(lang)) return Response.json({ error: `Unsupported language "${lang}".` }, { status: 400 });
  return { lectureId, lang };
}

export interface TrackDto {
  lang: Lang;
  source: Transcript["source"];
  durationSec: number;
  segments: Segment[];
}

export interface LectureView {
  lecture: {
    id: string;
    courseId: number;
    position: number;
    unitName: string;
    title: string;
    youtubeId: string | null;
  };
  attribution: {
    courseTitle: string;
    professor: string;
    term: string | null;
    sourceUrl: string;
  } | null;
  status: LectureStatus;
  /** The English transcript: grounding for generated screens and the clock's length. Not shown as subtitles. */
  subtitles: { en: TrackDto | null };
  /** The pack without answer keys; flashcards carry ids stable across languages. */
  pack: ViewPack | null;
}

export type ViewPack = Omit<PublicPack, "flashcards"> & { flashcards: IdentifiedCard[] };

export async function getLectureView(lectureId: string, lang: Lang): Promise<LectureView | null> {
  const lecture = await transcriptDeps.getLecture(lectureId);
  if (!lecture) return null;

  const [status, en, packRow, englishPack] = await Promise.all([
    lectureStatus(lectureId, lang),
    transcriptDeps.getStored(lectureId, "en"),
    dbPackDeps.getStored(lectureId, lang),
    lang === "en" ? null : dbPackDeps.getStored(lectureId, "en"),
  ]);
  const track = (t: typeof en): TrackDto | null =>
    t ? { lang: t.lang as Lang, source: t.source, durationSec: t.durationSec, segments: t.segments } : null;

  return {
    lecture: {
      id: lecture.id,
      courseId: lecture.courseId,
      position: lecture.position,
      unitName: lecture.unitName,
      title: lecture.title,
      youtubeId: lecture.youtubeId,
    },
    attribution: lecture.course.provider === "mitOcw" && lecture.sourceUrl
      ? {
          courseTitle: lecture.course.title,
          professor: lecture.course.professor,
          term: lecture.course.term,
          sourceUrl: lecture.sourceUrl,
        }
      : null,
    status,
    subtitles: { en: track(en) },
    pack: packRow
      ? {
          ...publicPack(packRow.payload),
          flashcards: identifyCards(lectureId, packRow.payload.flashcards, (englishPack ?? packRow).payload.flashcards),
        }
      : null,
  };
}
