import { z } from "zod";

import { LANGUAGES } from "@/lib/languages";
import { isMitOcwCaptionUrl } from "@/lib/transcripts/mitOcwVtt";

import { isVideoFeature, MitOcwFetchError, mitRequest, ocwCourseUrl, reviewedRecordings } from "./catalogue";

const OCW_LICENCE = /^https?:\/\/creativecommons\.org\/licenses\/by-nc-sa\/4\.0\/?$/;
const YOUTUBE_ID = /^[\w-]{11}$/;
const courseSchema = z.object({
  license: z.string().nullish(),
  learning_resource_types: z.array(z.string()),
});
const resourceSchema = z.object({
  title: z.string().min(1),
  uid: z.string().min(1),
  resourcetype: z.string(),
  license: z.string().nullish(),
  parent_title: z.string().nullish(),
  video_metadata: z.object({ youtube_id: z.string().nullish() }).nullish(),
  video_files: z.object({
    video_captions_file: z.unknown().optional(),
    video_captions_resources: z.array(z.object({ file: z.string(), language: z.string() })).nullish(),
  }).nullish(),
});
const gallerySchema = z.object({
  title: z.string().min(1),
  videos: z.union([
    z.array(resourceSchema),
    z.object({ content: z.array(z.string()) }).transform((refs) => refs.content),
  ]).nullish(),
});
const contentMapSchema = z.record(z.string(), z.string());
const resourceType = z.object({ resourcetype: z.string().nullish() });

interface MitOcwLecture {
  title: string;
  sourceUrl: string;
  unitName: string;
  youtubeId: string;
  vttRefs: Record<string, string>;
}

export class MitOcwOutlineError extends Error {
  constructor(sourceUrl: string, cause: unknown) {
    const reason = cause instanceof Error ? cause.message : String(cause);
    super(`MIT OpenCourseWare outline at ${sourceUrl}: ${reason}`, { cause });
    this.name = "MitOcwOutlineError";
  }
}

function courseFile(course: URL, ref: string, directory: "resources" | "video_galleries"): URL | null {
  const url = new URL(ref, course);
  return url.origin === course.origin && !url.username && !url.password && !url.search && !url.hash
    && url.pathname.startsWith(`${course.pathname}${directory}/`) ? url : null;
}

function parseLecture(
  course: URL,
  licence: string | null | undefined,
  video: z.infer<typeof resourceSchema>,
  url: URL,
  unitName: string,
): MitOcwLecture | null {
  const youtubeId = video.video_metadata?.youtube_id;
  if (video.resourcetype !== "Video" || !youtubeId || !YOUTUBE_ID.test(youtubeId) || !OCW_LICENCE.test(video.license || licence || "")) return null;
  const vttRefs: Record<string, string> = {};
  for (const track of video.video_files?.video_captions_resources ?? []) {
    const code = track.language.toLowerCase().split("-")[0];
    const lang = Object.entries(LANGUAGES).find(([key]) => key === code)?.[1];
    const caption = new URL(track.file, course).href;
    if (lang && isMitOcwCaptionUrl(caption)) vttRefs[lang.nptelName] ??= caption;
  }
  return { title: video.title, sourceUrl: url.href.replace(/data\.json$/, ""), unitName, youtubeId, vttRefs };
}

async function mapBatch<T, U>(items: T[], fn: (item: T) => Promise<U>): Promise<U[]> {
  const results: U[] = [];
  for (let n = 0; n < items.length; n += 6) results.push(...await Promise.all(items.slice(n, n + 6).map(fn)));
  return results;
}

/** Use gallery order when available. OCW Scholar courses also publish video resource indexes. */
export async function fetchMitOcwOutline(sourceUrl: string, fetcher: typeof fetch = fetch): Promise<MitOcwLecture[]> {
  try {
    const course = ocwCourseUrl(sourceUrl);
    const json = async (url: URL) => (await mitRequest(url, fetcher)).json();
    const metadataRequest = json(new URL("data.json", course)).then((body) => courseSchema.parse(body));
    const reviewed = reviewedRecordings(course);
    if (reviewed) {
      const metadata = await metadataRequest;
      const lessons = await mapBatch([...reviewed], async ([slug, youtubeId, unit, englishCaption]) => {
        const url = new URL(`resources/${slug}/data.json`, course);
        const video = resourceSchema.parse(await json(url));
        const lesson = parseLecture(course, metadata.license, video, url, unit);
        if (!lesson) return null;
        if (lesson.youtubeId !== youtubeId) throw new Error(`Recording changed at ${url.href}`);

        // Some resources point to another lecture's captions. Attach only the reviewed English track.
        delete lesson.vttRefs.English;
        if (englishCaption) {
          const caption = new URL(englishCaption, course).href;
          const files = video.video_files;
          const tracks = (files?.video_captions_resources ?? [])
            .filter((track) => /^en(?:-|$)/i.test(track.language)).map((track) => track.file);
          if (typeof files?.video_captions_file === "string") tracks.push(files.video_captions_file);
          if (!isMitOcwCaptionUrl(caption) || !tracks.some((ref) => new URL(ref, course).href === caption)) {
            throw new Error(`Reviewed caption missing at ${url.href}`);
          }
          lesson.vttRefs.English = caption;
        }
        return lesson;
      });
      return lessons.filter((lesson): lesson is MitOcwLecture => lesson !== null);
    }
    const [metadata, contentMap] = await Promise.all([
      metadataRequest,
      json(new URL("content_map.json", course)).then((body) => contentMapSchema.parse(body)),
    ]);
    const files = Object.values(contentMap);
    if (!files.length) throw new Error("Empty published content map");
    const galleries = files.flatMap((path) => {
      const url = courseFile(course, path, "video_galleries");
      return url?.pathname.endsWith("/data.json") ? [url] : [];
    });
    const outline = new Map<string, MitOcwLecture>();
    for (const group of await mapBatch(galleries, async (url) => gallerySchema.parse(await json(url)))) {
      const entries: (string | z.infer<typeof resourceSchema>)[] = group.videos ?? [];
      const candidates = await mapBatch(entries, async (entry) => {
        const uid = typeof entry === "string" ? entry : entry.uid;
        const src = contentMap[uid];
        const url = src ? courseFile(course, src, "resources") : null;
        if (!url?.pathname.endsWith("/data.json")) throw new Error(`Missing resource URL for gallery video ${uid}`);
        const video = typeof entry === "string" ? resourceSchema.parse(await json(url)) : entry;
        return parseLecture(course, metadata.license, video, url, group.title);
      });
      for (const lecture of candidates) {
        if (lecture && !outline.has(lecture.sourceUrl)) outline.set(lecture.sourceUrl, lecture);
      }
    }
    if (!outline.size) {
      const indexes = await mapBatch(metadata.learning_resource_types.filter(isVideoFeature), async (feature) => {
        const slug = feature.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
        let index: string;
        try {
          index = await (await mitRequest(new URL(`resources/${slug}/`, course), fetcher)).text();
        } catch (error) {
          // MIT tags some courses with video without publishing a category page.
          if (error instanceof MitOcwFetchError && error.status === 404) return [];
          throw error;
        }
        const refs = new Set<string>();
        for (const match of index.matchAll(/<a\s+class="resource-list-title"\s+href="([^"]+)"/g)) {
          const url = courseFile(course, match[1], "resources");
          if (url?.pathname.endsWith("/")) refs.add(new URL("data.json", url).href);
        }
        return [...refs];
      });
      const refs = new Set(indexes.flat());
      if (indexes.length === 0 || indexes.some((index) => index.length === 0)) {
        for (const path of files) {
          const url = courseFile(course, path, "resources");
          if (url?.pathname.endsWith("/data.json")) refs.add(url.href);
        }
      }
      const parsed = await mapBatch([...refs], async (ref) => {
        const url = new URL(ref);
        const body = await json(url);
        if (resourceType.parse(body).resourcetype !== "Video") return null;
        const record = resourceSchema.parse(body);
        return parseLecture(course, metadata.license, record, url, record.parent_title || "Lecture videos");
      });
      for (const lecture of parsed) if (lecture) outline.set(lecture.sourceUrl, lecture);
    }
    return [...outline.values()];
  } catch (error) {
    throw new MitOcwOutlineError(sourceUrl, error);
  }
}
