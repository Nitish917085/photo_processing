import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { config } from "../config/index.js";

const root = path.resolve(config.uploadDir);

export async function putImage(key: string, body: Buffer): Promise<void> {
  const destination = resolveKey(key);
  await mkdir(path.dirname(destination), { recursive: true });
  await writeFile(destination, body, { flag: "wx" });
}

export async function persistUpload(key: string, temporaryPath: string): Promise<void> {
  const destination = resolveKey(key);
  await mkdir(path.dirname(destination), { recursive: true });
  await rename(temporaryPath, destination);
}

export async function getImage(key: string): Promise<Buffer> {
  return readFile(resolveKey(key));
}

export async function deleteImage(key: string): Promise<void> {
  await rm(resolveKey(key), { force: true });
}

export function resolveKey(key: string): string {
  const destination = path.resolve(root, key);
  if (!destination.startsWith(`${root}${path.sep}`)) throw new Error("Invalid image storage key.");
  return destination;
}
