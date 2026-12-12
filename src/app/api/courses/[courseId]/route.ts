import { getCourseWithLectures, NOT_READY, studyReadiness, toCourseDto, toLectureDto } from "@/lib/courses/repo";
import { parseCourseId, PROVIDER_NAME } from "@/lib/courses/providers";
import { MitOcwOutlineError } from "@/lib/mitOcw/outline";
import { NptelFetchError } from "@/lib/nptel/client";
import { NptelFormatError } from "@/lib/nptel/decode";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ courseId: string }> };

/**
 * A public course and its lectures, with uncached outlines fetched on first open.
 */
export async function GET(_request: Request, context: RouteContext): Promise<Response> {
  const { courseId: raw } = await context.params;
  const courseId = parseCourseId(raw);
  if (courseId === null) {
    return Response.json({ error: "Course id must be a number." }, { status: 400 });
  }

  try {
    const result = await getCourseWithLectures(courseId);
    if (!result) return Response.json({ error: "No such course." }, { status: 404 });
    const ready = await studyReadiness(result.lectures.map((l) => l.id));
    return Response.json({
      course: toCourseDto(result.course, result.lectures.length),
      lectures: result.lectures.map((l) => toLectureDto(l, ready.get(l.id) ?? NOT_READY)),
    });
  } catch (err) {
    const provider = err instanceof MitOcwOutlineError ? "mitOcw" :
      err instanceof NptelFetchError || err instanceof NptelFormatError ? "nptel" : null;
    if (provider && err instanceof Error) {
      console.error(`course ${courseId} outline:`, err.message);
      return Response.json({ error: `Couldn't load this course from ${PROVIDER_NAME[provider]} right now.`, detail: err.message }, { status: 502 });
    }
    throw err;
  }
}
