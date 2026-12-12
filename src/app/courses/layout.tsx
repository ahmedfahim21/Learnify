import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  // Keep the site template going for the course pages under this one.
  title: { default: "Courses", template: "%s · Learnify" },
  description: "Video courses from NPTEL and MIT OpenCourseWare to learn in your own language.",
};

export default function CoursesLayout({ children }: { children: ReactNode }) {
  return children;
}
