import { beforeEach, describe, expect, it, vi } from "vitest";

import type { Course, Lecture } from "@/db/schema";

/**
 * The course routes are public reads, so the things worth pinning are the
 * response shapes (every field, and that caption references never leave the
 * server), input validation, and whose fault a failure is.
 */
const mocks = vi.hoisted(() => ({
  listCourses: vi.fn(),
  listDisciplines: vi.fn(),
  listFeatured: vi.fn(),
  listFeaturedMitLectures: vi.fn(),
  getCourseWithLectures: vi.fn(),
  lectureCounts: vi.fn(),
  studyReadiness: vi.fn(),
}));

vi.mock("@/lib/lectures/featured", () => ({ listFeaturedMitLectures: mocks.listFeaturedMitLectures }));

vi.mock("@/lib/courses/repo", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/courses/repo")>();
  return {
    ...real,
    listCourses: mocks.listCourses,
    listDisciplines: mocks.listDisciplines,
    listFeatured: mocks.listFeatured,
    getCourseWithLectures: mocks.getCourseWithLectures,
    lectureCounts: mocks.lectureCounts,
    studyReadiness: mocks.studyReadiness,
  };
});

const { GET: listGET } = await import("./route");
const { COURSE_PAGE_SIZE: PAGE_SIZE } = await import("@/lib/courses/repo");
const { GET: courseGET } = await import("./[courseId]/route");
const { NptelFetchError } = await import("@/lib/nptel/client");
const { MitOcwOutlineError } = await import("@/lib/mitOcw/outline");

const course: Course = {
  id: 106106127,
  provider: "nptel",
  sourceUrl: null,
  term: null,
  title: "Programming, Data Structures and Algorithms using C",
  professor: "Prof. Hema A Murthy",
  institute: "IIT Madras",
  disciplineId: 106,
  disciplineName: "Computer Science and Engineering",
  contentType: "Video",
  humanLangs: ["hi", "ta"],
  outlineFetchedAt: new Date("2026-10-31T00:00:00Z"),
  featuredRank: null,
  captionShare: 0.95,
  syncedAt: new Date("2026-10-31T00:00:00Z"),
};

const lecture: Lecture = {
  id: "0b0e0c7e-5f1a-4f4b-9d55-6d2a4cbb4b11",
  courseId: 106106127,
  position: 0,
  nptelLessonId: 1,
  sourceUrl: null,
  unitName: "Basic Programming Constructs",
  title: "Introduction to Computers and Programming",
  youtubeId: "DYFhgnaZCRE",
  conceptsCovered: null,
  vttRefs: { English: "1ef5G3pl4xZRWLkULHwOJ9q", Tamil: "1ZXj7zNSBlOzEwNUfRcG2Qg", Odiya: "gs://x/y.vtt" },
  createdAt: new Date("2026-10-31T00:00:00Z"),
};

const expectedCourse = {
  id: 106106127,
  provider: "nptel",
  sourceUrl: null,
  term: null,
  title: "Programming, Data Structures and Algorithms using C",
  professor: "Prof. Hema A Murthy",
  institute: "IIT Madras",
  disciplineId: 106,
  disciplineName: "Computer Science and Engineering",
  humanLangs: ["hi", "ta"],
  lectureCount: 42,
  captionShare: 0.95,
};

const mitCourse: Course = {
  ...course,
  id: -2,
  provider: "mitOcw",
  title: "Introduction to Algorithms",
  professor: "Prof. Erik Demaine, Dr. Jason Ku, Prof. Justin Solomon",
  institute: "Massachusetts Institute of Technology",
  sourceUrl: "https://ocw.mit.edu/courses/6-006-introduction-to-algorithms-spring-2020/",
  term: "Spring 2020",
  humanLangs: [],
  captionShare: 1,
};
const expectedMitCourse = {
  id: -2,
  provider: "mitOcw",
  title: "Introduction to Algorithms",
  professor: "Prof. Erik Demaine, Dr. Jason Ku, Prof. Justin Solomon",
  institute: "Massachusetts Institute of Technology",
  sourceUrl: "https://ocw.mit.edu/courses/6-006-introduction-to-algorithms-spring-2020/",
  term: "Spring 2020",
  disciplineId: 106,
  disciplineName: "Computer Science and Engineering",
  humanLangs: [],
  lectureCount: 21,
  captionShare: 1,
};

const ctx = (courseId: string) => ({ params: Promise.resolve({ courseId }) });

beforeEach(() => {
  vi.clearAllMocks();
  mocks.listDisciplines.mockResolvedValue([{ id: 106, name: "Computer Science and Engineering", courses: 412 }]);
  mocks.lectureCounts.mockResolvedValue(new Map([[106106127, 42]]));
  mocks.studyReadiness.mockResolvedValue(new Map());
  mocks.listFeaturedMitLectures.mockResolvedValue([]);
});

describe("GET /api/courses", () => {
  it("returns a page of courses with exactly the public fields", async () => {
    mocks.listCourses.mockResolvedValue({ courses: [course], nextCursor: "0.106106127" });
    const res = await listGET(new Request("http://x/api/courses?discipline=106&q=%20data%20&cursor=1.5"));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ courses: [expectedCourse], nextCursor: "0.106106127" });
    // The cursor carries the coverage tier the previous page ended in, and its last id.
    expect(mocks.listCourses).toHaveBeenCalledWith({ disciplineId: 106, provider: undefined, q: "data", cursor: { tier: 1, id: 5 }, limit: PAGE_SIZE });
    expect(mocks.listDisciplines).not.toHaveBeenCalled();
  });

  it("filters by MIT OCW and pages from a negative course id", async () => {
    mocks.listCourses.mockResolvedValue({ courses: [mitCourse], nextCursor: "0.-2" });
    mocks.lectureCounts.mockResolvedValue(new Map([[-2, 21]]));
    const res = await listGET(new Request("http://x/api/courses?provider=mitOcw&cursor=0.-3"));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ courses: [expectedMitCourse], nextCursor: "0.-2" });
    expect(mocks.listCourses).toHaveBeenCalledWith({ disciplineId: undefined, provider: "mitOcw", q: undefined, cursor: { tier: 0, id: -3 }, limit: PAGE_SIZE });
    expect(mocks.lectureCounts).toHaveBeenCalledWith([-2]);
    expect(mocks.listDisciplines).not.toHaveBeenCalled();
  });

  it("scopes the first page's disciplines to the selected provider", async () => {
    mocks.listCourses.mockResolvedValue({ courses: [], nextCursor: null });
    await listGET(new Request("http://x/api/courses?provider=nptel"));
    expect(mocks.listDisciplines).toHaveBeenCalledWith("nptel");
  });

  it("includes the disciplines with the first page only", async () => {
    mocks.listCourses.mockResolvedValue({ courses: [], nextCursor: null });
    const body = await (await listGET(new Request("http://x/api/courses"))).json();
    expect(body).toEqual({
      courses: [],
      nextCursor: null,
      disciplines: [{ id: 106, name: "Computer Science and Engineering", courses: 412 }],
    });
  });

  it("serves the featured shelf, edge-cached, without paging", async () => {
    mocks.listFeatured.mockResolvedValue([course]);
    const res = await listGET(new Request("http://x/api/courses?featured=1"));
    expect(await res.json()).toEqual({ courses: [expectedCourse] });
    expect(res.headers.get("cache-control")).toMatch(/s-maxage=600/);
    expect(mocks.listFeatured).toHaveBeenCalledExactlyOnceWith(undefined);
    expect(mocks.listCourses).not.toHaveBeenCalled();
    expect(mocks.listFeaturedMitLectures).not.toHaveBeenCalled();
  });

  it("serves featured NPTEL courses and MIT starter lectures in the home feed", async () => {
    mocks.listFeatured.mockResolvedValue([course]);
    const mitLecture = {
      id: "0b0e0c7e-5f1a-4f4b-9d55-6d2a4cbb4b11",
      title: "Lecture 1: Algorithms and Computation",
      courseTitle: "Introduction to Algorithms",
      youtubeId: "ZA-tUyM_y7s",
    };
    mocks.listFeaturedMitLectures.mockResolvedValue([mitLecture]);
    const res = await listGET(new Request("http://x/api/courses?featured=1&provider=nptel&include=mitLectures"));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ courses: [expectedCourse], mitLectures: [mitLecture] });
    expect(res.headers.get("cache-control")).toMatch(/s-maxage=600/);
    expect(mocks.listFeatured).toHaveBeenCalledExactlyOnceWith("nptel");
    expect(mocks.listFeaturedMitLectures).toHaveBeenCalledTimes(1);
    expect(mocks.listCourses).not.toHaveBeenCalled();
  });

  it("leaves the lecture count null for a course nobody has opened, without counting it", async () => {
    mocks.listCourses.mockResolvedValue({ courses: [{ ...course, outlineFetchedAt: null }], nextCursor: null });
    const body = await (await listGET(new Request("http://x/api/courses?cursor=0.1"))).json();
    expect(body.courses).toEqual([{ ...expectedCourse, lectureCount: null }]);
    expect(mocks.lectureCounts).toHaveBeenCalledWith([]);
  });

  it("treats a blank search as no search", async () => {
    mocks.listCourses.mockResolvedValue({ courses: [], nextCursor: null });
    await listGET(new Request("http://x/api/courses?q=%20%20"));
    expect(mocks.listCourses).toHaveBeenCalledWith({ disciplineId: undefined, provider: undefined, q: undefined, cursor: undefined, limit: PAGE_SIZE });
  });

  it.each(["discipline=abc", "provider=unknown", "cursor=-1", "cursor=5", "cursor=4.5", "cursor=1.x", "cursor=0.-2147483649", `q=${"x".repeat(101)}`])("rejects %s without querying", async (qs) => {
    const res = await listGET(new Request(`http://x/api/courses?${qs}`));
    expect(res.status).toBe(400);
    expect(mocks.listCourses).not.toHaveBeenCalled();
  });
});

describe("GET /api/courses/[courseId]", () => {
  it("returns an MIT course and a studyable lecture with an English caption track", async () => {
    const mitLecture = {
      ...lecture,
      courseId: -2,
      nptelLessonId: null,
      unitName: "Lecture videos",
      title: "Lecture 1: Algorithms and Computation",
      youtubeId: "ZA-tUyM_y7s",
      sourceUrl: mitCourse.sourceUrl + "resources/lecture-1-algorithms-and-computation/",
      vttRefs: { English: mitCourse.sourceUrl + "dd0823c3851b5df3a7e0b447eaa76050_ZA-tUyM_y7s.vtt" },
    };
    mocks.getCourseWithLectures.mockResolvedValue({ course: mitCourse, lectures: [mitLecture] });
    const res = await courseGET(new Request("http://x"), ctx("-2"));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      course: { ...expectedMitCourse, lectureCount: 1 },
      lectures: [{
        id: lecture.id,
        position: 0,
        nptelLessonId: null,
        unitName: "Lecture videos",
        title: "Lecture 1: Algorithms and Computation",
        youtubeId: "ZA-tUyM_y7s",
        captionLangs: ["en"],
        ready: { notes: [], quiz: [], pack: [], transcript: false },
        studyable: true,
      }],
    });
    expect(mocks.getCourseWithLectures).toHaveBeenCalledWith(-2);
  });

  it("returns the course and its lectures, without caption references", async () => {
    mocks.getCourseWithLectures.mockResolvedValue({ course, lectures: [lecture] });
    const res = await courseGET(new Request("http://x"), ctx("106106127"));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({
      course: { ...expectedCourse, lectureCount: 1 },
      lectures: [
        {
          id: "0b0e0c7e-5f1a-4f4b-9d55-6d2a4cbb4b11",
          position: 0,
          nptelLessonId: 1,
          unitName: "Basic Programming Constructs",
          title: "Introduction to Computers and Programming",
          youtubeId: "DYFhgnaZCRE",
          captionLangs: ["en", "ta", "od"],
          ready: { notes: [], quiz: [], pack: [], transcript: false },
          studyable: true,
        },
      ],
    });
    expect(JSON.stringify(body)).not.toMatch(/1ef5G3pl|gs:\/\//);
    expect(mocks.getCourseWithLectures).toHaveBeenCalledWith(106106127);
  });

  it("says which study screens are already written for each lecture, by language", async () => {
    mocks.getCourseWithLectures.mockResolvedValue({ course, lectures: [lecture] });
    mocks.studyReadiness.mockResolvedValue(new Map([[lecture.id, { notes: ["hi", "bn"], quiz: ["hi"], pack: ["en", "hi"], transcript: true }]]));

    const body = await (await courseGET(new Request("http://x"), ctx("106106127"))).json();

    expect(body.lectures[0].ready).toEqual({ notes: ["hi", "bn"], quiz: ["hi"], pack: ["en", "hi"], transcript: true });
    expect(mocks.studyReadiness).toHaveBeenCalledWith([lecture.id]);
  });

  it("marks a lecture video only when it has no English captions and no stored transcript", async () => {
    const bare = { ...lecture, id: "1c1e0c7e-5f1a-4f4b-9d55-6d2a4cbb4b12", vttRefs: { Tamil: "x" } };
    const fetched = { ...lecture, id: "2d2e0c7e-5f1a-4f4b-9d55-6d2a4cbb4b13", vttRefs: {} };
    mocks.getCourseWithLectures.mockResolvedValue({ course, lectures: [lecture, bare, fetched] });
    mocks.studyReadiness.mockResolvedValue(new Map([[fetched.id, { notes: [], quiz: [], pack: [], transcript: true }]]));

    const body = await (await courseGET(new Request("http://x"), ctx("106106127"))).json();

    // NPTEL's English captions, none at all, and a transcript stored from YouTube.
    expect(body.lectures.map((l: { studyable: boolean }) => l.studyable)).toEqual([true, false, true]);
    expect(body.lectures[1].captionLangs).toEqual(["ta"]);
  });

  it("404s an id that isn't in the bank", async () => {
    mocks.getCourseWithLectures.mockResolvedValue(null);
    expect((await courseGET(new Request("http://x"), ctx("1"))).status).toBe(404);
  });

  it.each(["abc", "12.5", "--3", "1e5", "2147483648"])("400s a malformed id %s without querying", async (id) => {
    expect((await courseGET(new Request("http://x"), ctx(id))).status).toBe(400);
    expect(mocks.getCourseWithLectures).not.toHaveBeenCalled();
  });

  it("answers 502 with the reason when NPTEL fails", async () => {
    mocks.getCourseWithLectures.mockRejectedValue(new NptelFetchError("https://nptel.ac.in/courses/1/__data.json", 503));
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await courseGET(new Request("http://x"), ctx("1"));
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({
      error: "Couldn't load this course from NPTEL right now.",
      detail: "NPTEL fetch failed: https://nptel.ac.in/courses/1/__data.json → HTTP 503",
    });
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });

  it("lets our own failures surface as errors", async () => {
    mocks.getCourseWithLectures.mockRejectedValue(new Error("db down"));
    await expect(courseGET(new Request("http://x"), ctx("1"))).rejects.toThrow("db down");
  });

  it("reports MIT outline fetch failures instead of publishing an empty outline", async () => {
    const error = new MitOcwOutlineError(expectedMitCourse.sourceUrl, new Error("HTTP 503"));
    mocks.getCourseWithLectures.mockRejectedValue(error);
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const res = await courseGET(new Request("http://x"), ctx("-2"));
      expect(res.status).toBe(502);
      expect(await res.json()).toEqual({
        error: "Couldn't load this course from MIT OpenCourseWare right now.",
        detail: error.message,
      });
      expect(spy).toHaveBeenCalledExactlyOnceWith("course -2 outline:", error.message);
    } finally {
      spy.mockRestore();
    }
  });
});
