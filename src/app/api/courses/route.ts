import { z } from "zod";

import { COURSE_PAGE_SIZE, decodeCursor, lectureCounts, listCourses, listDisciplines, listFeatured, toCourseDto } from "@/lib/courses/repo";
import type { Course } from "@/db/schema";
import { COURSE_PROVIDERS } from "@/lib/courses/providers";
import { listFeaturedMitLectures } from "@/lib/lectures/featured";

export const runtime = "nodejs";

const query = z.object({
  discipline: z.coerce.number().int().positive().optional(),
  provider: z.enum(COURSE_PROVIDERS).optional(),
  q: z.string().trim().max(100).optional(),
  cursor: z.string().transform((raw, ctx) => decodeCursor(raw) ?? (ctx.addIssue({ code: "custom", message: "Invalid cursor" }), z.NEVER)).optional(),
  featured: z.enum(["1"]).optional(),
  include: z.enum(["mitLectures"]).optional(),
});

/**
 * Browse the public video course bank.
 * The first page also carries the disciplines, for the filter.
 */
export async function GET(request: Request): Promise<Response> {
  const params = Object.fromEntries(new URL(request.url).searchParams);
  const parsed = query.safeParse(params);
  if (!parsed.success) {
    return Response.json({ error: "Invalid query", issues: parsed.error.issues }, { status: 400 });
  }
  const { discipline, provider, q, cursor, featured, include } = parsed.data;
  if (featured) {
    const [featuredCourses, mitLectures] = await Promise.all([
      listFeatured(provider),
      include === "mitLectures" ? listFeaturedMitLectures() : null,
    ]);
    return Response.json(
      { courses: await withCounts(featuredCourses), ...(mitLectures !== null ? { mitLectures } : {}) },
      { headers: { "cache-control": "public, s-maxage=600, stale-while-revalidate=86400" } },
    );
  }
  const [page, disciplines] = await Promise.all([
    listCourses({ disciplineId: discipline, provider, q: q || undefined, cursor, limit: COURSE_PAGE_SIZE }),
    // The filter chips only need the list once, with the first page.
    cursor === undefined ? listDisciplines(provider) : null,
  ]);
  return Response.json({
    courses: await withCounts(page.courses),
    nextCursor: page.nextCursor,
    ...(disciplines ? { disciplines } : {}),
  });
}

async function withCounts(list: Course[]) {
  const counts = await lectureCounts(list.filter((c) => c.outlineFetchedAt).map((c) => c.id));
  return list.map((c) => toCourseDto(c, counts.get(c.id) ?? null));
}
