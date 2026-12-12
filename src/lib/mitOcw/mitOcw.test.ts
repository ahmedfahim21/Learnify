import { describe, expect, it, vi } from "vitest";

import { fetchMitOcwCatalogue, type MitOcwCourse, toMitOcwCourseRows } from "./catalogue";
import { fetchMitOcwOutline, MitOcwOutlineError } from "./outline";

const base = "https://ocw.mit.edu/courses/6-006-introduction-to-algorithms-spring-2020/";
const license = "https://creativecommons.org/licenses/by-nc-sa/4.0/";
const record: MitOcwCourse = {
  id: 4345,
  title: "Introduction to Algorithms",
  url: base,
  platform: { code: "ocw" },
  published: true,
  license_cc: true,
  course_feature: ["Lecture Videos"],
  departments: [{ department_id: "6", name: "Electrical Engineering and Computer Science" }],
  runs: [{ instructors: [{ full_name: "Dr. Jason Ku" }], semester: "Spring", year: 2020 }],
};

function responses(routes: Record<string, unknown>) {
  return vi.fn<typeof fetch>(async (request) => {
    const url = String(request);
    if (!(url in routes)) return new Response(null, { status: 404 });
    const body = routes[url];
    if (body instanceof Response) return body;
    return typeof body === "string" ? new Response(body) : Response.json(body);
  });
}

describe("MIT OpenCourseWare catalogue", () => {
  const first = "https://api.learn.mit.edu/api/v1/courses/?platform=ocw&limit=100";
  const next = "https://api.learn.mit.edu/api/v1/courses/?platform=ocw&limit=100&offset=100";

  it("reads every page and preserves the seeded course's id", async () => {
    const web = {
      ...record,
      id: 7000,
      title: "Introduction to Engineering Concepts",
      url: "https://ocw.mit.edu/courses/res.ll-004-engineering/",
      course_feature: ["Lecture Notes"],
      departments: [],
    };
    const fetcher = responses({
      [first]: { count: 2, results: [record], next },
      [next]: { count: 2, results: [web], next: null },
    });
    const now = new Date("2026-12-12T00:00:00Z");
    expect(toMitOcwCourseRows(await fetchMitOcwCatalogue(fetcher), now)).toEqual([
      {
        id: -2, provider: "mitOcw", sourceUrl: base, title: record.title, professor: "Dr. Jason Ku",
        institute: "Massachusetts Institute of Technology", disciplineId: 106, disciplineName: "Computer Science and Engineering",
        term: "Spring 2020", contentType: "Video", syncedAt: now,
      },
      {
        id: -7003, provider: "mitOcw", sourceUrl: web.url, title: web.title, professor: "Dr. Jason Ku",
        institute: "Massachusetts Institute of Technology", disciplineId: 1000000, disciplineName: "Interdisciplinary",
        term: "Spring 2020", contentType: "Web", syncedAt: now,
      },
    ]);
    expect(fetcher.mock.calls.map(([url]) => String(url))).toEqual([first, next]);
  });

  it("fails the sync when the catalogue ends early", async () => {
    const fetcher = responses({ [first]: { count: 2, results: [record], next: null } });
    await expect(fetchMitOcwCatalogue(fetcher)).rejects.toThrow("Incomplete MIT OpenCourseWare catalogue (1 of 2)");
  });

  it("rejects a foreign pagination link before requesting it", async () => {
    const fetcher = responses({ [first]: { count: 2, results: [record], next: "https://example.com/api/v1/courses/?platform=ocw" } });
    await expect(fetchMitOcwCatalogue(fetcher)).rejects.toThrow("Unexpected MIT OpenCourseWare pagination URL");
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});

describe("MIT OpenCourseWare outlines", () => {
  const id = "video-one";
  const resource = base + "resources/lecture-1/";
  const caption = base + "lecture-1.vtt";
  const video = {
    uid: id, title: "Algorithms and Computation", resourcetype: "Video", license,
    parent_title: "First unit",
    video_metadata: { youtube_id: "ZA-tUyM_y7s" },
    video_files: { video_captions_resources: [{ file: caption, language: "en" }, { file: "https://example.com/caption.vtt", language: "ta" }] },
  };
  const course = { license, learning_resource_types: ["Lecture Videos"] };

  it("keeps the gallery order, validates caption URLs, and skips restricted or unplayable videos", async () => {
    const gallery = base + "video_galleries/lecture-videos/data.json";
    const nextResource = base + "resources/lecture-2/";
    const fetcher = responses({
      [base + "data.json"]: course,
      [base + "content_map.json"]: {
        gallery, [id]: resource + "data.json", "video-two": nextResource + "data.json",
        restricted: base + "resources/restricted/data.json", unplayable: base + "resources/unplayable/data.json",
      },
      [gallery]: {
        title: "Lecture videos",
        videos: [
          { ...video, title: "Second lecture", uid: "video-two", video_files: null, video_metadata: { youtube_id: "nykOeWgQcHM" } },
          { ...video, uid: "restricted", license: "All rights reserved" },
          { ...video, uid: "unplayable", video_metadata: null },
          video,
        ],
      },
    });
    expect(await fetchMitOcwOutline(base, fetcher)).toEqual([
      { title: "Second lecture", sourceUrl: nextResource, unitName: "Lecture videos", youtubeId: "nykOeWgQcHM", vttRefs: {} },
      { title: video.title, sourceUrl: resource, unitName: "Lecture videos", youtubeId: "ZA-tUyM_y7s", vttRefs: { English: caption } },
    ]);
    expect(fetcher).toHaveBeenCalledTimes(3);
  });

  it("reads the video resource index for a course without a gallery", async () => {
    const fetcher = responses({
      [base + "data.json"]: course,
      [base + "content_map.json"]: { [id]: resource + "data.json" },
      [base + "resources/lecture-videos/"]: `<a class="resource-list-title" href="${new URL(resource).pathname}">Lecture</a>`,
      [resource + "data.json"]: video,
    });
    expect(await fetchMitOcwOutline(base, fetcher)).toEqual([
      { title: video.title, sourceUrl: resource, unitName: "First unit", youtubeId: "ZA-tUyM_y7s", vttRefs: { English: caption } },
    ]);
  });

  it("resolves legacy gallery references and skips nested pages without videos", async () => {
    const gallery = base + "video_galleries/week-one/data.json";
    const assignment = base + "video_galleries/week-one/assignment/data.json";
    const fetcher = responses({
      [base + "data.json"]: course,
      [base + "content_map.json"]: { gallery, assignment, [id]: resource + "data.json" },
      [gallery]: { title: "Week one", videos: { content: [id] } },
      [assignment]: { title: "Assignment" },
      [resource + "data.json"]: video,
    });
    expect(await fetchMitOcwOutline(base, fetcher)).toEqual([
      { title: video.title, sourceUrl: resource, unitName: "Week one", youtubeId: "ZA-tUyM_y7s", vttRefs: { English: caption } },
    ]);
  });

  it("reports a failed index fetch instead of caching an empty outline", async () => {
    const fetcher = responses({
      [base + "data.json"]: course,
      [base + "content_map.json"]: { [id]: resource + "data.json" },
      [base + "resources/lecture-videos/"]: new Response(null, { status: 503 }),
    });
    await expect(fetchMitOcwOutline(base, fetcher)).rejects.toThrow(MitOcwOutlineError);
    expect(fetcher).toHaveBeenCalledTimes(3);
  });

  it("checks the content map when a video tag has no category page", async () => {
    const image = base + "resources/course-cover/data.json";
    const fetcher = responses({
      [base + "data.json"]: course,
      [base + "content_map.json"]: { cover: image },
      [image]: { resourcetype: "Image" },
    });
    await expect(fetchMitOcwOutline(base, fetcher)).resolves.toEqual([]);
    expect(fetcher).toHaveBeenCalledTimes(4);
  });
});
