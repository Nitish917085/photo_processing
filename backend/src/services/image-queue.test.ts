import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, mock, test } from "node:test";
import sharp from "sharp";

type DbModule = typeof import("../database/db.js");
type QueueModule = typeof import("./image-queue.js");
type StorageModule = typeof import("./storage.js");

let db: DbModule;
let queue: QueueModule;
let storage: StorageModule;
let root: string;
let png: Buffer;

before(async () => {
  root = await mkdtemp(path.join(tmpdir(), "aragon-queue-"));
  process.env.UPLOAD_DIR = root;
  db = await import("../database/db.js");
  queue = await import("./image-queue.js");
  storage = await import("./storage.js");
  png = await sharp({ create: { width: 40, height: 30, channels: 3, background: { r: 10, g: 120, b: 200 } } })
    .png()
    .toBuffer();
});

after(async () => {
  await db.closeDb();
  await rm(root, { recursive: true, force: true });
});

function processingRow(id: string, storageKey: string, mimeType: string): import("../database/db.js").ImageRow {
  const now = new Date();
  return {
    id,
    original_name: "photo",
    mime_type: mimeType,
    size_bytes: 100,
    status: "PROCESSING",
    reason_code: null,
    reason_title: null,
    reason: null,
    storage_key: storageKey,
    preview_key: null,
    width: null,
    height: null,
    perceptual_hash: null,
    created_at: now,
    updated_at: now,
  };
}

function stubPool(row: import("../database/db.js").ImageRow | null) {
  const updates: Array<{ sql: string; params: unknown[] }> = [];
  const queryMock = mock.method(
    db.pool,
    "query",
    (async (sql: string, params?: unknown[]) => {
      if (sql.includes("SELECT * FROM images")) return { rows: row ? [row] : [] };
      updates.push({ sql, params: params ?? [] });
      return { rows: [] };
    }) as unknown as DbModule["pool"]["query"],
  );
  return { updates, restore: () => queryMock.mock.restore() };
}

test("processImage validates the stored file and writes the review outcome", async () => {
  const id = randomUUID();
  const storageKey = `uploads/${id}.png`;
  await storage.putImage(storageKey, png);
  const stub = stubPool(processingRow(id, storageKey, "image/png"));
  try {
    await queue.processImage(id);
  } finally {
    stub.restore();
  }

  assert.equal(stub.updates.length, 1);
  const [imageId, status, reasonCode, reasonTitle, reason, width, height, previewKey] = stub.updates[0]!.params;
  assert.equal(imageId, id);
  assert.ok(status === "ACCEPTED" || status === "REJECTED");
  assert.equal(width, 40);
  assert.equal(height, 30);
  assert.equal(previewKey, `previews/${id}.jpg`);

  if (status === "ACCEPTED") {
    assert.equal(reasonCode, null);
    assert.equal(reasonTitle, null);
    assert.equal(reason, null);
  } else {
    assert.ok(["BLURRY", "FACE_TOO_SMALL", "SIMILAR_IMAGE"].includes(String(reasonCode)));
    assert.ok(reasonTitle);
    assert.ok(reason);
  }

  const preview = await storage.getImage(String(previewKey));
  assert.ok(preview.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])), "preview should be JPEG");
});

test("processImage marks undecodable uploads as FAILED", async () => {
  const id = randomUUID();
  const storageKey = `uploads/${id}.jpg`;
  await storage.putImage(storageKey, Buffer.from("not really a jpeg"));
  const stub = stubPool(processingRow(id, storageKey, "image/jpeg"));
  const errorLog = mock.method(console, "error", () => {});
  try {
    await queue.processImage(id);
  } finally {
    stub.restore();
    errorLog.mock.restore();
  }

  assert.equal(stub.updates.length, 1);
  const update = stub.updates[0]!;
  assert.deepEqual(update.params, [id]);
  assert.match(update.sql, /SET status = 'FAILED', reason_code = 'PROCESSING_FAILED'/);
});

test("processImage ignores rows that are missing or no longer processing", async () => {
  const stub = stubPool(null);
  try {
    await queue.processImage(randomUUID());
  } finally {
    stub.restore();
  }
  assert.equal(stub.updates.length, 0);
});
