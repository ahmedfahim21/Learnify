import { ArrowRight, BookOpen, Keyboard, Layers, Mic, Rewind, Trophy } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";

import { BrandLogo, BRANDS } from "@/components/site/Brands";
import { CyclingLanguage } from "@/components/site/CyclingLanguage";
import { FeaturedShelf } from "@/components/site/FeaturedShelf";
import { InstituteMarquee } from "@/components/site/InstituteMarquee";
import { LectureSources } from "@/components/site/LectureSources";

/**
 * Landing page, kept to what a student needs to decide: what this is (the
 * hero: ask a lecture your doubt), proof (a real doubt and answer, then real
 * practice), whose lectures these are, how it works in three steps, and
 * lectures to start on. NPTEL translates some courses itself; Learnify adds
 * what it doesn't have, so the copy leads with asking and practising, not
 * with translation.
 */

const HeroDemo = dynamic(() => import("@/components/site/HeroDemo"), {
  loading: () => <div className="h-[30rem] animate-pulse rounded-3xl bg-(--color-raised)" />,
});

// Steps numbered in three scripts: Devanagari, Bengali, Tamil. Each shows
// what does the work: NPTEL and YouTube, how you ask, Sarvam and OpenUI.
const STEPS = [
  {
    numeral: "१",
    numeralLang: "hi",
    title: "Pick a lecture",
    body: "Choose a course from NPTEL or MIT OpenCourseWare. Watch the original lecture in YouTube's player and practise with material drawn from its transcript.",
  },
  {
    numeral: "২",
    numeralLang: "bn",
    title: "Pause and ask",
    body: "Stuck? Say or type your doubt in your language. The answer comes from what the professor said around that moment, with a jump back to where it was explained.",
  },
  {
    numeral: "௩",
    numeralLang: "ta",
    title: "Practise it",
    body: "Quizzes, flashcards and notes written from the same lecture, pitched to your goal and level. Sarvam's Indian-language models write them; OpenUI turns them into screens you play with.",
  },
];

const MODES = [
  { icon: Mic, label: "Doubts by voice", colour: "var(--color-deep)" },
  { icon: Trophy, label: "Quizzes", colour: "var(--color-accent)" },
  { icon: Layers, label: "Flashcards", colour: "var(--color-flow)" },
  { icon: BookOpen, label: "Notes", colour: "var(--color-signal)" },
];

export default function HomePage() {
  return (
    <main className="space-y-24 pb-8">
      <section className="haze">
       <div className="wrap grid items-center gap-12 pt-12 sm:pt-20 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <div className="space-y-8">
          <LectureSources />
          <h1 className="text-[2.6rem] leading-[1.06] tracking-[-0.035em] sm:text-[4rem]">
            <span className="sr-only">Pause a lecture and ask. Answers in your language.</span>
            <span aria-hidden>
              Pause a lecture and ask.
              <br />
              Answers in <CyclingLanguage />
            </span>
          </h1>
          <p className="max-w-lg text-xl leading-relaxed text-(--color-mist)">
            Ask by voice or text and get an answer from what the professor just said. Then practise it with quizzes and flashcards from the same lecture.
          </p>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
            <Link href="/courses" className="btn btn-primary text-lg">
              Pick a lecture <ArrowRight size={18} aria-hidden />
            </Link>
            <a href="#how-heading" className="btn btn-secondary">
              How it works
            </a>
          </div>
          <ul className="flex flex-wrap gap-2" aria-label="What you get">
            {MODES.map((m) => (
              <li key={m.label} className="inline-flex items-center gap-2 rounded-full bg-(--color-node)/80 py-1 pr-3.5 pl-1 shadow-(--shadow-soft) backdrop-blur">
                <span className="flex h-7 w-7 items-center justify-center rounded-full text-white" style={{ background: m.colour }}>
                  <m.icon size={14} aria-hidden />
                </span>
                <span className="text-sm">{m.label}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Proof, not a picture: one real lecture and what was written from it. */}
        <HeroDemo />
       </div>
      </section>

      <InstituteMarquee />

      <section className="wrap space-y-10" aria-labelledby="how-heading">
        <div className="space-y-3 text-center">
          <p className="eyebrow">How it works</p>
          <h2 id="how-heading" className="scroll-mt-24 text-4xl tracking-[-0.03em] sm:text-5xl">
            One lecture, three steps
          </h2>
        </div>
        <ol className="grid gap-4 md:grid-cols-3">
          {STEPS.map((s, n) => (
            <li
              key={s.title}
              className="glow-corner flex flex-col gap-3 rounded-[1.5rem] border border-(--color-line)/70 bg-(--color-node) p-7 shadow-(--shadow-soft)"
              style={{ "--glow": GLOWS[n] } as React.CSSProperties}
            >
              <span lang={s.numeralLang} aria-hidden className="block text-4xl leading-none text-(--color-deep)">
                {s.numeral}
              </span>
              <h3 className="text-xl">{s.title}</h3>
              <p className="leading-relaxed text-(--color-mist)">{s.body}</p>
              <div className="mt-auto flex flex-wrap items-center gap-2 pt-3">
                {n === 0 && (
                  <>
                    <BrandChip brand="nptel" />
                    <BrandChip brand="mitOcw" />
                    <BrandChip brand="youtube" label="YouTube" />
                  </>
                )}
                {n === 1 &&
                  [
                    { icon: Mic, label: "Say it" },
                    { icon: Keyboard, label: "Type it" },
                    { icon: Rewind, label: "Jump back" },
                  ].map((c) => (
                    <span key={c.label} className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-(--color-line) bg-(--color-node) px-3 text-sm">
                      <c.icon size={15} className="text-(--color-signal)" aria-hidden /> {c.label}
                    </span>
                  ))}
                {n === 2 && (
                  <>
                    <BrandChip brand="sarvam" />
                    <BrandChip brand="openui" />
                  </>
                )}
              </div>
            </li>
          ))}
        </ol>
      </section>

      <FeaturedShelf />
    </main>
  );
}

/** Each step's corner glow: mint, indigo, teal. */
const GLOWS = ["var(--haze-mint)", "var(--haze-cool)", "var(--color-accent)"];

/** Heights that give the logos the same visual weight: Sarvam's wordmark is wide and bold, OpenUI's has room around it. */
const BRAND_HEIGHT: Record<keyof typeof BRANDS, number> = { sarvam: 11, openui: 24, nptel: 16, mitOcw: 34, youtube: 16, github: 16 };

function BrandChip({ brand, label }: { brand: keyof typeof BRANDS; label?: string }) {
  return (
    <a
      href={BRANDS[brand].href}
      target="_blank"
      rel="noreferrer"
      className="tile inline-flex min-h-10 items-center gap-2 rounded-full border border-(--color-line) bg-white px-3.5 text-sm"
    >
      <BrandLogo brand={brand} height={BRAND_HEIGHT[brand]} mark={Boolean(label)} className={brand === "mitOcw" ? "rounded-sm" : undefined} />
      {label}
    </a>
  );
}
