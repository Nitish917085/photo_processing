import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";

type Storage = typeof import("./storage.js");

let storage: Storage;
let root: string;

before(async () => {
  root = await mkdtemp(path.join(tmpdir(), "aragon-storage-"));
  process.env.UPLOAD_DIR = root;
  storage = await import("./storage.js");
});

after(async () => {
  await rm(root, { recursive: true, force: true });
});

test("resolveKey rejects path traversal and absolute keys", () => {
  assert.throws(() => storage.resolveKey("../escape.txt"), /Invalid image storage key\./);
  assert.throws(() => storage.resolveKey("uploads/../../escape.txt"), /Invalid image storage key\./);
  assert.throws(() => storage.resolveKey(path.resolve(root, "..", "escape.txt")), /Invalid image storage key\./);
});

test("resolveKey maps nested keys inside the upload directory", () => {
  const resolved = storage.resolveKey("previews/photo.jpg");
  assert.equal(resolved, path.resolve(root, "previews", "photo.jpg"));
});

test("putImage stores bytes once and getImage/deleteImage round-trip them", async () => {
  const key = "uploads/roundtrip.bin";
  const body = Buffer.from("image-bytes");
  await storage.putImage(key, body);
  assert.deepEqual(await storage.getImage(key), body);

  await assert.rejects(storage.putImage(key, body), /EEXIST/);

  await storage.deleteImage(key);
  await assert.rejects(storage.getImage(key), /ENOENT/);
});

test("persistUpload moves a staged file into the upload directory", async () => {
  const stagedPath = path.join(root, "staged.bin");
  await writeFile(stagedPath, Buffer.from("staged-bytes"));
  await storage.persistUpload("uploads/moved.bin", stagedPath);
  assert.deepEqual(await storage.getImage("uploads/moved.bin"), Buffer.from("staged-bytes"));
  await assert.rejects(rm(stagedPath), /ENOENT/);
});
