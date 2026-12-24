import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import sharp from "sharp";
import { validateImage, verifyUpload } from "./image-validation.js";

const MAX_FILE_BYTES = 120 * 1024 * 1024;
const REJECTION_CODES = new Set(["BLURRY", "FACE_TOO_SMALL", "SIMILAR_IMAGE"]);

let workDir: string;
let pngPath: string;
let jpegPath: string;
let heicPath: string;
let emptyPath: string;
let disguisedPath: string;
let png: Buffer;
let jpeg: Buffer;

before(async () => {
  workDir = await mkdtemp(path.join(tmpdir(), "aragon-validation-"));
  png = await sharp({ create: { width: 40, height: 30, channels: 3, background: { r: 200, g: 10, b: 10 } } })
    .png()
    .toBuffer();
  jpeg = await sharp(png).jpeg().toBuffer();
  const heic = Buffer.concat([
    Buffer.from([0, 0, 0, 0x18]),
    Buffer.from("ftypheic"),
    Buffer.from([0, 0, 0, 0]),
    Buffer.from("mif1heic"),
  ]);
  pngPath = path.join(workDir, "photo.png");
  jpegPath = path.join(workDir, "photo.jpg");
  heicPath = path.join(workDir, "photo.heic");
  emptyPath = path.join(workDir, "empty.jpg");
  disguisedPath = path.join(workDir, "text.jpg");
  await Promise.all([
    writeFile(pngPath, png),
    writeFile(jpegPath, jpeg),
    writeFile(heicPath, heic),
    writeFile(emptyPath, Buffer.alloc(0)),
    writeFile(disguisedPath, Buffer.from("hello this is not an image")),
  ]);
});

after(async () => {
  await rm(workDir, { recursive: true, force: true });
});

test("verifyUpload accepts JPEG, PNG, and HEIC files and returns their MIME type", async () => {
  assert.equal(await verifyUpload(pngPath, png.length), "image/png");
  assert.equal(await verifyUpload(jpegPath, jpeg.length), "image/jpeg");
  assert.equal(await verifyUpload(heicPath, 24), "image/heic");
});

test("verifyUpload rejects non-image files even when named .jpg", async () => {
  await assert.rejects(verifyUpload(disguisedPath, 26), /Only JPG, PNG, and HEIC images are supported\./);
});

test("verifyUpload rejects empty files", async () => {
  await assert.rejects(verifyUpload(emptyPath, 0), /This image file is empty\./);
});

test("verifyUpload rejects files larger than 120 MB", async () => {
  await assert.rejects(verifyUpload(jpegPath, MAX_FILE_BYTES + 1), /Images must be 120 MB or smaller\./);
  assert.equal(await verifyUpload(jpegPath, MAX_FILE_BYTES), "image/jpeg");
});

test("validateImage decodes metadata, builds a JPEG preview, and reviews 3 of every 5 photos as accepted", async () => {
  const results = await Promise.all(Array.from({ length: 10 }, () => validateImage(png, "image/png")));

  for (const result of results) {
    assert.equal(result.width, 40);
    assert.equal(result.height, 30);
    assert.ok(result.preview.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])), "preview should be JPEG");
  }

  const accepted = results.filter((result) => result.accepted);
  const rejected = results.filter((result) => !result.accepted);
  assert.equal(accepted.length, 6);
  assert.equal(rejected.length, 4);

  for (const result of rejected) {
    assert.equal(result.accepted, false);
    assert.ok(REJECTION_CODES.has(result.reasonCode), `unexpected reasonCode ${result.reasonCode}`);
    assert.ok(result.reasonTitle.length > 0);
    assert.ok(result.reason.length > 0);
  }
});
