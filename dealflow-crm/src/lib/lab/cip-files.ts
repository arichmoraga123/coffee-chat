import "server-only";
import { readFile } from "fs/promises";
import path from "path";
import { CASES } from "./cases";

const DIR = path.join(process.cwd(), "content", "cip");

/** Reads a case's deck file. Only known case ids reach the filesystem. */
export async function readCip(caseId: string, ext: "pdf" | "json"): Promise<Buffer | null> {
  if (!CASES.some((c) => c.id === caseId)) return null;
  try {
    return await readFile(path.join(DIR, `${caseId}.${ext}`));
  } catch {
    return null;
  }
}
