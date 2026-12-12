import { and, asc, count, eq, ilike, inArray, isNotNull, isNull, or, sql } from "drizzle-orm";

import { getDb } from "@/db";
import { type Course, courses, generatedScreens, type Lecture, lectures, type NewCourse, type NewLecture, studyPacks, transcripts } from "@/db/schema";
import { type Lang, LANGUAGES } from "@/lib/languages";
import { fetchMitOcwOutline } from "@/lib/mitOcw/outline";
import { fetchCourseOutline } from "@/lib/nptel/client";
import type { NptelCourseList, NptelLesson } from "@/lib/nptel/decode";
import { STUDY_PROMPT_VERSION } from "@/lib/study/generate";

import { type CatalogueTier, catalogueTier, STUDYABLE_SHARE, VIDEO_ONLY_SHARE } from "./coverage";
import { parseCourseId, type CourseProvider } from "./providers";

/**
 * Both providers' outlines are fetched on first open and cached in Postgres.
 */

// --- Pure mapping (tested directly) -----------------------------------------

export function toCourseRows(list: NptelCourseList, now: Date = new Date()): NewCourse[] {
  const disciplines = new Map(list.disciplines.map((d) => [Number(d.id), d.name.replace(/\s+/g, " ").trim()]));
  return list.courses.map((c) => {
    const disciplineName = disciplines.get(c.disciplineId);
    if (!disciplineName) throw new Error(`course ${c.id} has unknown discipline ${c.disciplineId}`);
    return {
      id: c.id,
      title: c.title.trim(),
      professor: c.professor.replace(/\s+/g, " ").trim(),
      institute: c.instituteName.trim(),
      disciplineId: c.disciplineId,
      disciplineName,
      contentType: c.contentType,
      syncedAt: now,
    };
  });
}

type CaptionCoverage = Pick<NptelLesson, "youtubeId" | "vttIds">;

/** Indic languages with provider subtitles on at least half the playable lectures. */
export function humanLangsOf(lessons: CaptionCoverage[]): Lang[] {
  const playable = lessons.filter((l) => l.youtubeId);
  if (playable.length === 0) return [];
  return (Object.keys(LANGUAGES) as Lang[]).filter((code) => {
    if (code === "en") return false;
    const name = LANGUAGES[code].nptelName;
    const withTrack = playable.filter((l) => l.vttIds[name]).length;
    return withTrack * 2 >= playable.length;
  });
}

export function toLectureRows(courseId: number, lessons: NptelLesson[]): NewLecture[] {
  return lessons.map((l, position) => ({
    courseId,
    position,
    nptelLessonId: l.id,
    unitName: l.unitName,
    title: l.title,
    youtubeId: l.youtubeId,
    conceptsCovered: l.conceptsCovered,
    vttRefs: l.vttIds,
  }));
}

// --- Database ---------------------------------------------------------------

const UPSERT_CHUNK = 500;

/** Upsert the whole NPTEL list. Outline state (`humanLangs`, `outlineFetchedAt`) is left alone. */
export async function syncCourseList(list: NptelCourseList): Promise<number> {
  return upsertCourseRows(toCourseRows(list));
}

/** Catalogue metadata refreshes independently from cached outlines and study data. */
export async function upsertCourseRows(rows: NewCourse[]): Promise<number> {
  const db = getDb();
  for (let i = 0; i < rows.length; i += UPSERT_CHUNK) {
    await db
      .insert(courses)
      .values(rows.slice(i, i + UPSERT_CHUNK))
      .onConflictDoUpdate({
        target: courses.id,
        set: {
          title: sql`excluded.title`,
          professor: sql`excluded.professor`,
          institute: sql`excluded.institute`,
          disciplineId: sql`excluded.discipline_id`,
          disciplineName: sql`excluded.discipline_name`,
          sourceUrl: sql`excluded.source_url`,
          term: sql`excluded.term`,
          contentType: sql`case when ${courses.provider} = 'mitOcw'
            and ${courses.outlineFetchedAt} is not null and ${courses.contentType} = 'Web'
            and ${courses.captionShare} = 0 then 'Web' else excluded.content_type end`,
          syncedAt: sql`excluded.synced_at`,
        },
      });
  }
  return rows.length;
}

export interface CourseWithLectures {
  course: Course;
  lectures: Lecture[];
}

/**
 * A course and its lectures, fetching the provider's outline on first open.
 * Concurrent first opens only store one outline.
 * Returns null for an id that isn't in the course bank.
 */
export async function getCourseWithLectures(courseId: number): Promise<CourseWithLectures | null> {
  const db = getDb();
  let [course] = await db.select().from(courses).where(eq(courses.id, courseId));
  if (!course) return null;

  if (!course.outlineFetchedAt && (course.provider === "nptel" || course.contentType === "Video")) {
    const outline = await loadOutline(course);
    const stored = await db.transaction(async (tx) => {
      const [updated] = await tx
        .update(courses)
        .set({
          humanLangs: humanLangsOf(outline.coverage),
          captionShare: captionShareOf(outline.coverage),
          outlineFetchedAt: new Date(),
          contentType: course.provider === "mitOcw" && !outline.rows.length ? "Web" : course.contentType,
        })
        .where(and(eq(courses.id, courseId), isNull(courses.outlineFetchedAt)))
        .returning();
      if (!updated) {
        const [existing] = await tx.select().from(courses).where(eq(courses.id, courseId));
        return existing;
      }
      const { rows } = outline;
      if (rows.length > 0) {
        await tx
          .insert(lectures)
          .values(rows)
          .onConflictDoUpdate({
            target: [lectures.courseId, lectures.position],
            set: {
              nptelLessonId: sql`excluded.nptel_lesson_id`,
              unitName: sql`excluded.unit_name`,
              title: sql`excluded.title`,
              youtubeId: sql`excluded.youtube_id`,
              sourceUrl: sql`excluded.source_url`,
              conceptsCovered: sql`excluded.concepts_covered`,
              vttRefs: sql`excluded.vtt_refs`,
            },
          });
      }
      return updated;
    });
    if (!stored) return null;
    course = stored;
  }

  const rows = await db
    .select()
    .from(lectures)
    .where(eq(lectures.courseId, courseId))
    .orderBy(asc(lectures.position));
  return { course, lectures: rows };
}

async function loadOutline(course: Course): Promise<{ rows: NewLecture[]; coverage: CaptionCoverage[] }> {
  if (course.provider === "nptel") {
    const outline = await fetchCourseOutline(course.id);
    return { rows: toLectureRows(course.id, outline.lessons), coverage: outline.lessons };
  }
  if (!course.sourceUrl) throw new Error(`MIT OpenCourseWare course ${course.id} is missing its source URL`);
  const lessons = await fetchMitOcwOutline(course.sourceUrl);
  return {
    rows: lessons.map((lesson, position) => ({ ...lesson, courseId: course.id, position })),
    coverage: lessons.map((lesson) => ({ youtubeId: lesson.youtubeId, vttIds: lesson.vttRefs })),
  };
}

export const COURSE_PAGE_SIZE = 30;

/** Share of lessons with a video and provider English captions; 0 for a course with none. */
export function captionShareOf(lessons: CaptionCoverage[]): number {
  if (lessons.length === 0) return 0;
  return lessons.filter((l) => l.youtubeId && l.vttIds[LANGUAGES.en.nptelName]).length / lessons.length;
}

// --- Featured shelf ----------------------------------------------------------

/** Disciplines a first visitor most likely wants: first-year basics, CS, maths, EE, physics. */
export const STARTER_DISCIPLINES = [122, 106, 111, 108, 115];

export interface FeatureScore {
  eligible: boolean;
  score: number;
  /** Share of lectures with both a video and NPTEL English captions. */
  coverage: number;
  humanLangs: Lang[];
}

/**
 * How good a first-visit course is. Eligible only if at least 90% of its
 * lectures have a video and English captions (no dead ends on the shelf).
 * Ranked by how many Indic languages have human subtitles, then by an
 * introductory title (and against a clearly advanced one), then by being in
 * a starter discipline.
 */
/** Titles a first visitor can start cold on, and titles that assume a degree's worth already. */
const INTRODUCTORY = /\b(introduct\w*|basic|basics|fundamentals?|elementary|programming|data structures|calculus|engineering mathematics|first course)\b/i;
const ADVANCED = /\b(advanced|quantum field|path integral|commutative algebra|algebraic geometry|topology|research|seminar)\b/i;

export function scoreForShelf(disciplineId: number, lessons: NptelLesson[], title = ""): FeatureScore {
  if (lessons.length === 0) return { eligible: false, score: 0, coverage: 0, humanLangs: [] };
  const coverage = captionShareOf(lessons);
  const humanLangs = humanLangsOf(lessons);
  const starter = STARTER_DISCIPLINES.indexOf(disciplineId);
  const level = INTRODUCTORY.test(title) ? 6 : 0;
  const penalty = ADVANCED.test(title) ? 15 : 0;
  const score = humanLangs.length * 10 + (starter === -1 ? 0 : 5 - starter) + level - penalty;
  return { eligible: coverage >= 0.9, score, coverage, humanLangs };
}

export async function setFeatured(ranked: number[]): Promise<void> {
  const db = getDb();
  await db.transaction(async (tx) => {
    await tx.update(courses).set({ featuredRank: null }).where(isNotNull(courses.featuredRank));
    for (const [n, id] of ranked.entries()) {
      await tx.update(courses).set({ featuredRank: n + 1 }).where(eq(courses.id, id));
    }
  });
}

export async function listFeatured(provider?: CourseProvider): Promise<Course[]> {
  return getDb()
    .select()
    .from(courses)
    .where(and(isNotNull(courses.featuredRank), provider === undefined ? undefined : eq(courses.provider, provider)))
    .orderBy(asc(courses.featuredRank));
}

export interface Discipline {
  id: number;
  name: string;
  courses: number;
}

/** Disciplines with how many video courses each has, largest first. */
export async function listDisciplines(provider?: CourseProvider): Promise<Discipline[]> {
  const rows = await getDb()
    .select({ id: courses.disciplineId, name: courses.disciplineName, courses: count() })
    .from(courses)
    .where(and(eq(courses.contentType, "Video"), provider === undefined ? undefined : eq(courses.provider, provider)))
    .groupBy(courses.disciplineId, courses.disciplineName)
    .orderBy(sql`count(*) desc`, asc(courses.disciplineName));
  return rows;
}

export interface ListCoursesQuery {
  disciplineId?: number;
  provider?: CourseProvider;
  q?: string;
  /** Where the previous page ended: its last course's tier and id. */
  cursor?: CourseCursor;
  limit: number;
}

export interface CourseCursor {
  tier: CatalogueTier;
  id: number;
}

export interface CoursePage {
  courses: Course[];
  nextCursor: string | null;
}

const tierSql = sql<number>`(case
  when ${courses.captionShare} >= 1 then 0
  when ${courses.captionShare} >= ${STUDYABLE_SHARE} then 1
  when ${courses.captionShare} < ${VIDEO_ONLY_SHARE} then 3
  else 2 end)`;
const shuffleSql = sql<string>`md5(${courses.id}::text)`;

/** The opaque page cursor, "tier.id", and back; null for anything else. */
export const encodeCursor = (c: CourseCursor) => `${c.tier}.${c.id}`;
export function decodeCursor(raw: string): CourseCursor | null {
  const m = /^([0123])\.(-?\d{1,12})$/.exec(raw);
  if (!m) return null;
  const id = parseCourseId(m[2]);
  return id === null ? null : { tier: Number(m[1]) as CatalogueTier, id };
}

/**
 * Browse video courses, optionally by discipline and a search over title,
 * professor and institute. Complete captions come first. Both providers
 * share a stable shuffle within each tier, so a cursor resumes the same order.
 */
export async function listCourses({ disciplineId, provider, q, cursor, limit }: ListCoursesQuery): Promise<CoursePage> {
  const term = q?.trim();
  const pattern = term ? `%${term.replace(/[\\%_]/g, (c) => `\\${c}`)}%` : null;
  const rows = await getDb()
    .select()
    .from(courses)
    .where(
      and(
        eq(courses.contentType, "Video"),
        provider === undefined ? undefined : eq(courses.provider, provider),
        disciplineId === undefined ? undefined : eq(courses.disciplineId, disciplineId),
        cursor === undefined ? undefined : sql`(${tierSql}, ${shuffleSql}, ${courses.id})
          > (${cursor.tier}, md5(${cursor.id}::integer::text), ${cursor.id})`,
        pattern
          ? or(
              ilike(courses.title, pattern),
              ilike(courses.professor, pattern),
              ilike(courses.institute, pattern),
            )
          : undefined,
      ),
    )
    .orderBy(tierSql, shuffleSql, asc(courses.id))
    .limit(limit + 1);
  const page = rows.slice(0, limit);
  const last = page[page.length - 1];
  return { courses: page, nextCursor: rows.length > limit ? encodeCursor({ tier: catalogueTier(last.captionShare), id: last.id }) : null };
}

// --- Context for lists ------------------------------------------------------

/** How many lectures each course has, for courses whose outline is fetched. */
export async function lectureCounts(courseIds: number[]): Promise<Map<number, number>> {
  if (courseIds.length === 0) return new Map();
  const rows = await getDb()
    .select({ courseId: lectures.courseId, n: count() })
    .from(lectures)
    .where(inArray(lectures.courseId, courseIds))
    .groupBy(lectures.courseId);
  return new Map(rows.map((r) => [r.courseId, r.n]));
}

/** What's already written for each lecture, by language: free for the next student to open. */
export interface Readiness {
  notes: Lang[];
  quiz: Lang[];
  pack: Lang[];
  /** An English transcript is stored. */
  transcript: boolean;
}

export const NOT_READY: Readiness = { notes: [], quiz: [], pack: [], transcript: false };

export async function studyReadiness(lectureIds: string[]): Promise<Map<string, Readiness>> {
  const out = new Map<string, Readiness>();
  if (lectureIds.length === 0) return out;
  const db = getDb();
  const [screens, packs, english] = await Promise.all([
    db
      .selectDistinct({ lectureId: generatedScreens.lectureId, lang: generatedScreens.lang, kind: generatedScreens.kind })
      .from(generatedScreens)
      .where(inArray(generatedScreens.lectureId, lectureIds)),
    db
      .selectDistinct({ lectureId: studyPacks.lectureId, lang: studyPacks.lang })
      .from(studyPacks)
      .where(and(inArray(studyPacks.lectureId, lectureIds), eq(studyPacks.promptVersion, STUDY_PROMPT_VERSION))),
    db
      .select({ lectureId: transcripts.lectureId })
      .from(transcripts)
      .where(and(inArray(transcripts.lectureId, lectureIds), eq(transcripts.lang, "en"))),
  ]);
  const entry = (id: string) => {
    let r = out.get(id);
    if (!r) out.set(id, (r = { notes: [], quiz: [], pack: [], transcript: false }));
    return r;
  };
  for (const s of screens) if (s.kind === "notes" || s.kind === "quiz") entry(s.lectureId)[s.kind].push(s.lang as Lang);
  for (const p of packs) entry(p.lectureId).pack.push(p.lang as Lang);
  for (const t of english) entry(t.lectureId).transcript = true;
  return out;
}

// --- Response shapes --------------------------------------------------------
// What the browser gets. Caption references (Drive ids, gs:// paths) stay on
// the server: only the transcript pipeline fetches them.

export interface CourseDto {
  id: number;
  provider: CourseProvider;
  sourceUrl: string | null;
  term: string | null;
  title: string;
  professor: string;
  institute: string;
  disciplineId: number;
  disciplineName: string;
  /** null until the course has been opened once and its outline fetched. */
  humanLangs: string[] | null;
  /** null until the course has been opened once and its outline fetched. */
  lectureCount: number | null;
  /** Share of lectures that can be studied (video and English captions); null until the outline is fetched. */
  captionShare: number | null;
}

export interface LectureDto {
  id: string;
  position: number;
  nptelLessonId: number | null;
  unitName: string;
  title: string;
  youtubeId: string | null;
  /** Language codes with a provider subtitle track for this lecture, English included. */
  captionLangs: Lang[];
  /** Study screens already written for it, by language. */
  ready: Readiness;
  /**
   * Whether anything can be studied from it: it needs English text, from
   * provider captions or a stored transcript. Without either it's video only.
   */
  studyable: boolean;
}

export function toCourseDto(c: Course, lectureCount: number | null = null): CourseDto {
  return {
    id: c.id,
    provider: c.provider,
    sourceUrl: c.sourceUrl,
    term: c.term,
    title: c.title,
    professor: c.professor,
    institute: c.institute,
    disciplineId: c.disciplineId,
    disciplineName: c.disciplineName,
    humanLangs: c.humanLangs,
    lectureCount: c.outlineFetchedAt ? lectureCount ?? 0 : null,
    captionShare: c.captionShare,
  };
}

export function toLectureDto(l: Lecture, ready: Readiness = NOT_READY): LectureDto {
  return {
    id: l.id,
    position: l.position,
    nptelLessonId: l.nptelLessonId,
    unitName: l.unitName,
    title: l.title,
    youtubeId: l.youtubeId,
    captionLangs: (Object.keys(LANGUAGES) as Lang[]).filter((code) => l.vttRefs[LANGUAGES[code].nptelName]),
    ready,
    studyable: Boolean(l.vttRefs[LANGUAGES.en.nptelName]) || ready.transcript,
  };
}
