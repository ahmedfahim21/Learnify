"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { CourseCard, CourseCardSkeleton } from "@/components/courses/CourseCard";
import { PROVIDER_NAME } from "@/lib/courses/providers";
import type { CourseDto } from "@/lib/courses/repo";
import type { FeaturedLecture } from "@/lib/lectures/featured";

/**
 * Introductory MIT OpenCourseWare lectures and featured NPTEL courses.
 */
/** Enough to pick from without turning the landing page into the catalogue. */
const SHOWN = 6;

interface FeaturedContent {
  courses: CourseDto[];
  mitLectures: FeaturedLecture[];
}

export function FeaturedShelf() {
  const [content, setContent] = useState<FeaturedContent | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/courses?featured=1&provider=nptel&include=mitLectures")
      .then(async (res) => {
        // A crashed route answers 500 with an empty body; report the status, not a JSON parse error.
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body.error ?? `/api/courses?featured=1 → HTTP ${res.status}`);
        setContent(body);
      })
      .catch((err: Error) => {
        console.error("loading the featured shelf failed:", err);
        setError(err.message);
      });
  }, []);

  if (error) return null;

  return (
    <>
      {(content === null || content.mitLectures.length > 0) && (
        <section className="wrap space-y-6" aria-labelledby="featured-mit-heading">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <h2 id="featured-mit-heading" className="text-4xl tracking-[-0.03em] sm:text-5xl">Lectures from {PROVIDER_NAME.mitOcw}</h2>
            <Link href="/courses" className="btn btn-secondary">All courses →</Link>
          </div>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 [&>li]:min-w-0">
            {content === null
              ? Array.from({ length: 3 }, (_, i) => <li key={i}><CourseCardSkeleton /></li>)
              : content.mitLectures.map((lecture) => (
                <li key={lecture.id}>
                  <Link href={`/lecture/${lecture.id}`} className="tile group flex h-full flex-col overflow-hidden rounded-[1.25rem] border border-(--color-line) bg-(--color-node) hover:border-(--color-signal)">
                    {/* eslint-disable-next-line @next/next/no-img-element -- public YouTube thumbnail */}
                    <img src={`https://i.ytimg.com/vi/${lecture.youtubeId}/mqdefault.jpg`} alt="" width={320} height={180} loading="lazy" className="aspect-video w-full bg-(--color-raised) object-cover" />
                    <span className="space-y-1 p-4">
                      <span className="block text-sm text-(--color-mist)">{lecture.courseTitle}</span>
                      <span className="block text-lg leading-snug group-hover:text-(--color-signal)">{lecture.title}</span>
                    </span>
                  </Link>
                </li>
              ))}
          </ul>
        </section>
      )}
      {(content === null || content.courses.length > 0) && (
        <section className="wrap space-y-6" aria-labelledby="featured-heading">
          <h2 id="featured-heading" className="text-4xl tracking-[-0.03em] sm:text-5xl">Featured {PROVIDER_NAME.nptel} courses</h2>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 [&>li]:min-w-0">
            {content === null
              ? Array.from({ length: SHOWN }, (_, i) => <li key={i}><CourseCardSkeleton /></li>)
              : content.courses.slice(0, SHOWN).map((c) => <li key={c.id}><CourseCard course={c} /></li>)}
          </ul>
        </section>
      )}
    </>
  );
}
