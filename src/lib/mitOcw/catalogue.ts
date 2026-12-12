import { z } from "zod";

import type { NewCourse } from "@/db/schema";

import { reviewedOutlines } from "./reviewedOutlines";

export const OCW_ORIGIN = "https://ocw.mit.edu";
const API_ORIGIN = "https://api.learn.mit.edu";
const COURSE_FEED = "/api/v1/courses/";

const courseRecord = z.object({
  id: z.number().int().positive().max(2_147_483_645),
  title: z.string().trim().min(1),
  url: z.string(),
  platform: z.object({ code: z.literal("ocw") }),
  published: z.boolean(),
  license_cc: z.boolean().nullable(),
  course_feature: z.array(z.string()).nullable(),
  departments: z.array(z.object({ department_id: z.string(), name: z.string().min(1) })),
  runs: z.array(z.object({
    instructors: z.array(z.object({ full_name: z.string() })),
    semester: z.string().nullable(),
    year: z.number().int().nullable(),
  })),
});

const pageSchema = z.object({ count: z.number().int().positive(), next: z.string().nullable(), results: z.array(courseRecord) });
export type MitOcwCourse = z.infer<typeof courseRecord>;

/** Keep the URLs and database ids from the original 67-lecture import. */
const SEEDED_IDS = new Map([[5107, -3], [4345, -2], [5230, -1]]);
export const MIT_OCW_STARTER_IDS = [...SEEDED_IDS.values()];

export function ocwCourseUrl(raw: string): URL {
  const url = new URL(raw);
  if (url.origin !== OCW_ORIGIN || url.username || url.password || !/^\/courses\/[a-z0-9][a-z0-9._-]*\/?$/.test(url.pathname) || url.search || url.hash) {
    throw new Error(`Invalid MIT OpenCourseWare course URL: ${raw}`);
  }
  if (!url.pathname.endsWith("/")) url.pathname += "/";
  return url;
}

export function reviewedRecordings(course: URL) {
  return reviewedOutlines[course.pathname.split("/")[2]];
}

export function isVideoFeature(feature: string): boolean {
  return /\bvideos?\b/i.test(feature);
}

export class MitOcwFetchError extends Error {
  constructor(readonly status: number, url: string | URL) {
    super(`MIT OpenCourseWare fetch failed (HTTP ${status}): ${url}`);
    this.name = "MitOcwFetchError";
  }
}

export async function mitRequest(url: string | URL, fetcher: typeof fetch): Promise<Response> {
  const response = await fetcher(url, {
    redirect: "error",
    signal: AbortSignal.timeout(15_000),
    cache: "no-store",
  });
  if (!response.ok) throw new MitOcwFetchError(response.status, url);
  return response;
}

export async function fetchMitOcwCatalogue(fetcher: typeof fetch = fetch): Promise<MitOcwCourse[]> {
  let next: string | null = `${API_ORIGIN}${COURSE_FEED}?platform=ocw&limit=100`;
  let count: number | undefined;
  const visited = new Set<string>();
  const ids = new Set<number>();
  const rows: MitOcwCourse[] = [];
  while (next) {
    const pageUrl = new URL(next, API_ORIGIN);
    if (pageUrl.origin !== API_ORIGIN || pageUrl.username || pageUrl.password || pageUrl.pathname !== COURSE_FEED || pageUrl.searchParams.get("platform") !== "ocw") {
      throw new Error(`Unexpected MIT OpenCourseWare pagination URL: ${pageUrl}`);
    }
    if (visited.has(pageUrl.href)) throw new Error("MIT OpenCourseWare catalogue repeated a page");
    visited.add(pageUrl.href);
    const page = pageSchema.parse(await (await mitRequest(pageUrl, fetcher)).json());
    count ??= page.count;
    if (page.count !== count) throw new Error("MIT OpenCourseWare catalogue changed during pagination; retry the sync");
    for (const row of page.results) {
      if (ids.has(row.id)) throw new Error(`Duplicate MIT OpenCourseWare course id: ${row.id}`);
      ids.add(row.id);
      rows.push(row);
    }
    next = page.next;
  }
  if (rows.length !== count) throw new Error(`Incomplete MIT OpenCourseWare catalogue (${rows.length} of ${count})`);
  return rows;
}

function disciplineId(departmentId: string): number {
  if (departmentId === "6") return 106;
  if (departmentId === "18") return 111;
  // A separate range for MIT departments without an equivalent NPTEL subject.
  let hash = 0;
  for (const character of departmentId) hash = Math.imul(hash, 31) + character.charCodeAt(0);
  return 1_000_000 + ((hash >>> 0) % 100_000_000);
}

export function toMitOcwCourseRows(list: MitOcwCourse[], now = new Date()): NewCourse[] {
  const disciplines = new Map<number, string>();
  return list.filter((course) => course.published).map((course) => {
    const courseUrl = ocwCourseUrl(course.url);
    const department = course.departments[0];
    const key = department?.department_id ?? "";
    const id = disciplineId(key);
    const existing = disciplines.get(id);
    if (existing !== undefined && existing !== key) throw new Error(`MIT OpenCourseWare department id collision: ${key}, ${existing}`);
    disciplines.set(id, key);
    const disciplineName = id === 106 ? "Computer Science and Engineering" : department?.name ?? "Interdisciplinary";
    const run = course.runs[0];
    return {
      id: SEEDED_IDS.get(course.id) ?? -(course.id + 3),
      provider: "mitOcw",
      sourceUrl: courseUrl.href,
      title: course.title,
      professor: [...new Set(run?.instructors.map((person) => person.full_name.trim()).filter(Boolean))].join(", "),
      institute: "Massachusetts Institute of Technology",
      disciplineId: id,
      disciplineName,
      term: [run?.semester, run?.year].filter(Boolean).join(" ") || null,
      contentType: course.license_cc && (course.course_feature?.some(isVideoFeature) || reviewedRecordings(courseUrl)?.length) ? "Video" : "Web",
      syncedAt: now,
    };
  });
}
