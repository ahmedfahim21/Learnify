export const COURSE_PROVIDERS = ["nptel", "mitOcw"] as const;
export type CourseProvider = (typeof COURSE_PROVIDERS)[number];

export const PROVIDER_NAME: Record<CourseProvider, string> = {
  nptel: "NPTEL",
  mitOcw: "MIT OpenCourseWare",
};

export const MIT_OCW_LICENSE_URL = "https://ocw.mit.edu/pages/privacy-and-terms-of-use/";

/** NPTEL uses its own positive ids. Learnify assigns negative ids to MIT OCW courses. */
export function parseCourseId(raw: string): number | null {
  const id = Number(raw);
  return /^-?\d+$/.test(raw) && id >= -2147483648 && id <= 2147483647 ? id : null;
}
