import { readFile } from "node:fs/promises";
import path from "node:path";
import { prepareDataset, type Dataset } from "./usage";

export async function loadDataset(): Promise<Dataset> {
  const source = await readFile(path.join(process.cwd(), "data", "service-usage.json"), "utf8");
  return prepareDataset(JSON.parse(source) as unknown);
}
