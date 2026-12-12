import { BrandLogo } from "./Brands";

export function LectureSources() {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
      <span className="label text-(--color-mist)">Lectures from</span>
      <span className="sr-only">NPTEL and MIT OpenCourseWare</span>
      <span className="lecture-source-logos" aria-hidden="true">
        <span className="lecture-source-logo">
          <BrandLogo brand="nptel" height={26} />
        </span>
        <span className="lecture-source-logo">
          <BrandLogo brand="mitOcw" height={54} className="rounded-md" />
        </span>
      </span>
    </div>
  );
}
