import { BrandLogo, BRANDS } from "@/components/site/Brands";
import { Logo } from "@/components/site/Logo";
import { COURSE_PROVIDERS } from "@/lib/courses/providers";

const REPO = "https://github.com/ahmedfahim21/Learnify";

const BUILT_WITH = [
  { brand: "sarvam", what: "Indian-language AI", logoHeight: 12 },
  { brand: "openui", what: "Generative UI", logoHeight: 26 },
] as const;
const SOURCE_LOGO_HEIGHT = { nptel: 16, mitOcw: 13 };

/**
 * Site-wide credit and licence for lectures and the study material made here.
 */
export function Footer() {
  return (
    <footer className="mt-24 border-t border-(--color-line) bg-(--color-surface)">
      <div className="wrap grid gap-10 py-12 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:gap-16">
        <div className="max-w-md space-y-4">
          <Logo size={30} />
          <nav aria-label="Lecture sources" className="space-y-2.5">
            <p className="label">Lecture sources</p>
            <ul className="flex flex-wrap gap-2">
              {COURSE_PROVIDERS.map((provider) => (
                <li key={provider}>
                  <a
                    href={BRANDS[provider].href}
                    target="_blank"
                    rel="noreferrer"
                    className="flex h-9 w-28 items-center justify-center rounded-lg border border-(--color-line) bg-white px-2.5 transition-colors hover:border-(--color-faint)"
                  >
                    <BrandLogo brand={provider} height={SOURCE_LOGO_HEIGHT[provider]} />
                  </a>
                </li>
              ))}
            </ul>
          </nav>
          <p className="text-sm leading-relaxed text-(--color-mist)">
            Lectures and the study material adapted from them are shared under{" "}
            <a href="https://creativecommons.org/licenses/by-nc-sa/4.0/" target="_blank" rel="noreferrer" className="link">
              CC BY-NC-SA 4.0
            </a>.
          </p>
        </div>
        <nav aria-label="Built with" className="space-y-3">
          <p className="label">Built with</p>
          <ul className="space-y-2.5">
            {BUILT_WITH.map(({ brand, what, logoHeight }) => (
              <li key={brand}>
                <a
                  href={BRANDS[brand].href}
                  target="_blank"
                  rel="noreferrer"
                  className="group flex items-center gap-3"
                >
                  <span className="flex h-9 w-28 items-center rounded-lg border border-(--color-line) bg-white px-2.5 transition-colors group-hover:border-(--color-faint)">
                    <BrandLogo brand={brand} height={logoHeight} />
                  </span>
                  <span className="text-sm text-(--color-mist) group-hover:text-(--color-fg)">{what}</span>
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <nav aria-label="Source" className="space-y-3">
          <p className="label">Source</p>
          <a
            href={REPO}
            target="_blank"
            rel="noreferrer"
            className="group flex items-center gap-3"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-(--color-line) bg-white transition-colors group-hover:border-(--color-faint)">
              <BrandLogo brand="github" height={18} mark />
            </span>
            <span className="text-sm text-(--color-mist) group-hover:text-(--color-fg)">GitHub</span>
          </a>
        </nav>
      </div>
    </footer>
  );
}
