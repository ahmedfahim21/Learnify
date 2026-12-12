import { and, asc, eq, inArray, isNotNull, sql } from "drizzle-orm";

import { getDb } from "@/db";
import { courses, lectures } from "@/db/schema";
import { MIT_OCW_STARTER_IDS } from "@/lib/mitOcw/catalogue";

export interface FeaturedLecture {
  id: string;
  title: string;
  courseTitle: string;
  youtubeId: string;
}

export async function listFeaturedMitLectures(): Promise<FeaturedLecture[]> {
  return getDb()
    .select({
      id: lectures.id,
      title: lectures.title,
      courseTitle: courses.title,
      youtubeId: sql<string>`${lectures.youtubeId}`,
    })
    .from(lectures)
    .innerJoin(courses, eq(courses.id, lectures.courseId))
    .where(and(
      inArray(courses.id, MIT_OCW_STARTER_IDS),
      eq(courses.provider, "mitOcw"),
      eq(courses.contentType, "Video"),
      eq(lectures.position, 0),
      isNotNull(lectures.youtubeId),
      sql`${lectures.vttRefs} ? 'English'`,
    ))
    .orderBy(asc(courses.id));
}
