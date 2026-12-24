import { generateEmbeddings } from "@lovable.dev/ai-gateway";
import { readFile, writeFile } from "node:fs/promises";
const reviewed: { page: number; section: string; content: string }[] = JSON.parse(
  await readFile("scripts/knowledge/reviewed.json", "utf8"),
);
const rows: { index: number; embedding: number[] }[] = [];
for (let offset = 0; offset < reviewed.length; offset += 30) {
  const batch = reviewed.slice(offset, offset + 30);
  const result = await generateEmbeddings({
    model: "google/gemini-embedding-2",
    input: batch.map((x) => `${x.section}\n${x.content}`),
  });
  if (!result.data || result.data.length !== batch.length) throw new Error("Incomplete embeddings");
  rows.push(...result.data.map((row) => ({ index: row.index + offset, embedding: row.embedding })));
}
const quote = (x: string) => `"${x.replaceAll('"', '""')}"`;
const csv = ["id,source_id,page,section,content,reviewed,embedding"];
for (let i = 0; i < reviewed.length; i++) {
  const row = reviewed[i]!;
  const vector = rows.find((x) => x.index === i)?.embedding;
  if (!Array.isArray(vector) || !vector.every(Number.isFinite)) throw new Error("Invalid vector");
  csv.push(
    [
      `tms2-${row.page}`,
      "tms2-v1",
      String(row.page),
      row.section,
      row.content,
      "true",
      JSON.stringify(vector),
    ]
      .map(quote)
      .join(","),
  );
  console.log("reviewed page", row.page, "vector dimensions", vector.length);
}
for (let n = 2; n <= 204; n++) {
  if (reviewed.some((x) => x.page === n)) continue;
  const page = JSON.parse(
    await readFile(`public/book/pages/page-${String(n).padStart(3, "0")}.json`, "utf8"),
  );
  const content =
    page.texts.map((x: { text: string }) => x.text).join("\n") +
    "\n" +
    page.tables
      .map((t: { rows: string[][] }) => t.rows.map((r) => r.join(" | ").replace(/<\/?[biu]>/g, "").replace(/\n~[\d.]+(?=\n)/g, "\n")).join("\n"))
      .join("\n");
  csv.push(
    [`tms2-${n}`, "tms2-v1", String(n), "Pending source review", content, "false", ""]
      .map(quote)
      .join(","),
  );
}
await writeFile("/tmp/tms-knowledge.csv", csv.join("\n"));
