import { parseArgs } from "node:util";

import { upsertCourseRows } from "@/lib/courses/repo";
import { fetchMitOcwCatalogue, toMitOcwCourseRows } from "@/lib/mitOcw/catalogue";

async function main() {
  const { values } = parseArgs({ options: { "dry-run": { type: "boolean" } } });
  const rows = toMitOcwCourseRows(await fetchMitOcwCatalogue());
  const count = values["dry-run"] ? rows.length : await upsertCourseRows(rows);
  const video = rows.filter((course) => course.contentType === "Video").length;
  console.log(`${values["dry-run"] ? "Validated" : "Synced"} ${count} MIT OpenCourseWare courses (${video} with a video tag or reviewed teaching recordings).`);
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
