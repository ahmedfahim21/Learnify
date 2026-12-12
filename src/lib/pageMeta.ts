import { count, eq } from "drizzle-orm";
import type { Metadata } from "next";

import { getDb } from "@/db";
import { courses, lectures } from "@/db/schema";
import { parseCourseId, PROVIDER_NAME } from "@/lib/courses/providers";
import { SOCIAL_IMAGE_ALT } from "@/lib/siteMetadata";

/**
 * Titles and descriptions for shared links to a course or a lecture. Read
 * from the stored catalogue. Unknown ids use the site's default metadata.
 */

const courseTitle = (title: string) => title.replace(/^NOC:\s*/, "");
/** Setting openGraph replaces the site's whole object, image included, so the card is named again here. */
const IMAGE = [{ url: "/opengraph-image", width: 1200, height: 630, alt: SOCIAL_IMAGE_ALT }];

const LEARN = "Pause it to ask a doubt in Hindi, Tamil, Bengali and more, then practise with quizzes and flashcards written from it.";

export async function courseMetadata(rawId: string): Promise<Metadata> {
  const id = parseCourseId(rawId);
  if (id === null) return {};
  const db = getDb();
  const [course] = await db.select().from(courses).where(eq(courses.id, id));
  if (!course) return {};
  const [{ n }] = await db.select({ n: count() }).from(lectures).where(eq(lectures.courseId, id));
  const title = courseTitle(course.title);
  const faculty = course.professor ? ` by ${course.professor.replace(/\s+/g, " ")}` : "";
  const description = `${n ? `${n} lectures` : "Course"} from ${PROVIDER_NAME[course.provider]}${faculty}. ${LEARN}`;
  return { title, description, openGraph: { title, description, images: IMAGE }, twitter: { card: "summary_large_image", title, description, images: IMAGE } };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function lectureMetadata(lectureId: string): Promise<Metadata> {
  if (!UUID.test(lectureId)) return {};
  const [row] = await getDb()
    .select({ title: lectures.title, course: courses.title, professor: courses.professor, provider: courses.provider })
    .from(lectures)
    .innerJoin(courses, eq(courses.id, lectures.courseId))
    .where(eq(lectures.id, lectureId));
  if (!row) return {};
  const title = `${row.title} · ${courseTitle(row.course)}`;
  const faculty = row.professor ? ` by ${row.professor.replace(/\s+/g, " ")}` : "";
  const description = `A lecture from ${PROVIDER_NAME[row.provider]}${faculty}. ${LEARN}`;
  return { title, description, openGraph: { title, description, images: IMAGE }, twitter: { card: "summary_large_image", title, description, images: IMAGE } };
}
