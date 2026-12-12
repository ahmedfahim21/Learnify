# Learnify

Pause a lecture and ask. Answers in your language.

Watch lectures from [NPTEL](https://nptel.ac.in) and [MIT OpenCourseWare](https://ocw.mit.edu). Pause, then say or type your doubt in Hindi, Tamil, Bengali or another Indian language. Learnify answers from what the professor said around that moment, then helps you practise it with quizzes and flashcards from the same lecture.

![Learnify homepage with featured MIT OpenCourseWare lectures](docs/screenshots/landing.png)

| Quiz, in Bengali | Notes, in Tamil |
| --- | --- |
| ![Bengali practice quiz](docs/screenshots/quiz.png) | ![Tamil notes with a flip card](docs/screenshots/notes.png) |
| Learning setup | Mixed course catalogue |
| ![Choosing a study language](docs/screenshots/setup.png) | ![Course cards labelled NPTEL and MIT OpenCourseWare](docs/screenshots/mixed-catalogue.png) |

<img src="docs/screenshots/phone.png" alt="MIT Introduction to Algorithms course outline on a phone" width="260" align="right">

## What it does

- **Doubts, by voice or text:** pause, ask in your language, get an answer grounded in that moment of the lecture: key ideas, comparison tables, worked examples, a quick check, and a jump back to where it was explained.
- **Quizzes that play like a game:** five question types, streaks and points. Every answer key is checked against the lecture before it's saved.
- **Flashcards and a concept map**, with spaced review.
- **Interactive notes:** chapters with key ideas, worked examples and flip cards.
- **Nothing is generated until you ask**, and everything generated is saved and shared with the next student.

## How it's built

- **Next.js 15**, TypeScript, Tailwind v4, Supabase (Postgres and Auth) via Drizzle.
- **[Sarvam AI](https://www.sarvam.ai):**
  - `sarvam-105b-conversations` answers doubts and writes notes and quizzes. DeepSeek Flash on Sarvam Token Factory checks the quiz answers.
  - Sarvam-Translate covers Assamese, Nepali, Konkani, Maithili, Dogri, Sanskrit and Bodo;
  - Saaras v4 turns spoken doubts into text, biased toward the lecture's own terms; Bulbul reads answers aloud.
- **[OpenUI](https://www.openui.com):** the model writes OpenUI Lang against Learnify's own components (`src/lib/openui`), validated before it's stored.
- **Lectures:** NPTEL and MIT OpenCourseWare videos play in YouTube's embedded player. Learnify loads timed captions from the course provider.

## Run it

You need Node 20+, a [Supabase](https://supabase.com) project and a [Sarvam](https://dashboard.sarvam.ai) API key.

```bash
OPENUI_TELEMETRY_DISABLED=1 npm install
```

```bash
cp .env.example .env
```

Fill in `.env` (each variable says where to find it), enable Google sign-in in Supabase, and add `http://localhost:3000/auth/callback` to its redirect URLs. Then:

```bash
npm run db:migrate
```

Import the MIT OpenCourseWare catalogue. Video outlines load on first open.

```bash
pnpm exec tsx --env-file=.env scripts/mitOcwSync.ts
```

For NPTEL, run `pnpm exec tsx --env-file=.env scripts/nptelSync.ts`.

```bash
npm run dev
```

## Test it

```bash
npm test
```

```bash
npm run typecheck
```

```bash
npm run lint
```

The tests cover the API routes, NPTEL decoding, the Sarvam client, translation, generated-screen checks and answer-key fixes, and that every table has row-level security. `GET /api/health` reports which settings a deployment is missing.

## Licence of the content

Lectures are provided by [NPTEL](https://nptel.ac.in) and [MIT OpenCourseWare](https://ocw.mit.edu/pages/privacy-and-terms-of-use/) under [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/). MIT lectures show faculty credit and a link to the original. Learnify shares study material it adapts from these lectures under the same licence.
