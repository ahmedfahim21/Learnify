/**
 * Fetch every video course's lecture outline for a provider, the way a first
 * visit would, so each course has a caption share and the catalogue can rank
 * courses by how much of them can be studied. Safe to re-run: it only picks
 * courses whose outline isn't fetched yet. No Sarvam calls.
 *
 *   pnpm exec tsx --env-file=.env scripts/backfillOutlines.ts --provider=mitOcw
 *
 * MIT traverses resource indexes with its own batching, one course at a time.
 * Courses that fail are listed at the end and the script exits non-zero.
 */
import { parseArgs } from "node:util";
import { and, asc, eq, isNull } from "drizzle-orm";

import { getDb } from "@/db";
import { courses } from "@/db/schema";
import { COURSE_PROVIDERS, PROVIDER_NAME } from "@/lib/courses/providers";
import { getCourseWithLectures } from "@/lib/courses/repo";

const PAUSE_MS = 400;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const { values } = parseArgs({ options: {
    provider: { type: "string", default: "nptel" },
    limit: { type: "string" },
  } });
  const provider = COURSE_PROVIDERS.find((value) => value === values.provider);
  if (!provider) throw new Error(`Unknown provider: ${values.provider}`);
  const limit = values.limit === undefined ? undefined : Number(values.limit);
  if (limit !== undefined && (!Number.isSafeInteger(limit) || limit <= 0 || limit > 2_147_483_647)) throw new Error("--limit must be a positive integer");
  const concurrency = process.env.BACKFILL_CONCURRENCY ? Number(process.env.BACKFILL_CONCURRENCY) : provider === "mitOcw" ? 1 : 3;
  const todo = await getDb()
    .select({ id: courses.id })
    .from(courses)
    .where(and(eq(courses.provider, provider), eq(courses.contentType, "Video"), isNull(courses.outlineFetchedAt)))
    .orderBy(asc(courses.id))
    .limit(limit ?? 2_147_483_647);
  console.log(`${todo.length} ${PROVIDER_NAME[provider]} courses to fetch`);

  const failed: { id: number; error: string }[] = [];
  let done = 0;
  let next = 0;
  const worker = async () => {
    while (next < todo.length) {
      const { id } = todo[next++];
      try {
        await getCourseWithLectures(id);
      } catch (err) {
        failed.push({ id, error: err instanceof Error ? err.message : String(err) });
        console.error(`course ${id} failed:`, err instanceof Error ? err.message : err);
      }
      done++;
      if (done % 50 === 0) console.log(`${done}/${todo.length} (${failed.length} failed)`);
      await sleep(PAUSE_MS);
    }
  };
  await Promise.all(Array.from({ length: concurrency }, worker));

  console.log(`Fetched ${done - failed.length} of ${todo.length}.`);
  if (failed.length > 0) {
    console.error(`${failed.length} failed:\n${failed.map((f) => `  ${f.id}: ${f.error}`).join("\n")}`);
    process.exit(1);
  }
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
