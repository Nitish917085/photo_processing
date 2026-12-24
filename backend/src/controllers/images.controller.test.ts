import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, mock, test } from "node:test";
import type { NextFunction, Request, Response } from "express";

type ControllerModule = typeof import("./images.controller.js");
type DbModule = typeof import("../database/db.js");
type StorageModule = typeof import("../services/storage.js");

let controller: ControllerModule;
let db: DbModule;
let storage: StorageModule;
let root: string;

before(async () => {
  root = await mkdtemp(path.join(tmpdir(), "aragon-controller-"));
  process.env.UPLOAD_DIR = root;
  db = await import("../database/db.js");
  storage = await import("../services/storage.js");
  controller = await import("./images.controller.js");
});

after(async () => {
  await db.closeDb();
  await rm(root, { recursive: true, force: true });
});

function fakeResponse() {
  const captured: { status?: number; body?: unknown } = {};
  const response = {
    status(code: number) {
      captured.status = code;
      return response;
    },
    json(body: unknown) {
      captured.body = body;
      return response;
    },
    type() {
      return response;
    },
    setHeader() {
      return response;
    },
    send() {
      return response;
    },
    end() {
      return response;
    },
  };
  return { response: response as unknown as Response, captured };
}

function stubNext() {
  const errors: unknown[] = [];
  const next: NextFunction = (error?: unknown) => {
    errors.push(error);
  };
  return { next, errors };
}

function stubQuery(handler: (sql: string, params?: unknown[]) => unknown[]) {
  const queryMock = mock.method(
    db.pool,
    "query",
    (async (sql: string, params?: unknown[]) => ({ rows: handler(sql, params) })) as unknown as DbModule["pool"]["query"],
  );
  return () => queryMock.mock.restore();
}

test("uploadImages rejects requests without files", async () => {
  const { response, captured } = fakeResponse();
  const { next, errors } = stubNext();
  await controller.uploadImages({ files: [] } as unknown as Request, response, next);
  assert.equal(captured.status, 400);
  assert.deepEqual(captured.body, { error: "Choose at least one image to upload." });
  assert.equal(errors.length, 0);
});

test("uploadImages rejects uploads beyond the 10-image limit", async () => {
  const restore = stubQuery(() => [{ count: 9 }]);
  const { response, captured } = fakeResponse();
  const { next } = stubNext();
  const files = [1, 2].map(() => ({
    path: path.join(root, "missing.tmp"),
    size: 10,
    originalname: "photo.jpg",
  }));
  try {
    await controller.uploadImages({ files } as unknown as Request, response, next);
  } finally {
    restore();
  }
  assert.equal(captured.status, 409);
  assert.match(String((captured.body as { error: string }).error), /up to 10 images/);
});

test("uploadImages reports the offending file when a file is not a supported image", async () => {
  const badPath = path.join(root, "bad.jpg");
  await writeFile(badPath, Buffer.from("definitely not an image"));
  const restore = stubQuery(() => [{ count: 0 }]);
  const { response, captured } = fakeResponse();
  const { next } = stubNext();
  try {
    await controller.uploadImages(
      { files: [{ path: badPath, size: 24, originalname: "bad.jpg" }] } as unknown as Request,
      response,
      next,
    );
  } finally {
    restore();
  }
  assert.equal(captured.status, 400);
  assert.match(String((captured.body as { error: string }).error), /^bad\.jpg: Only JPG, PNG, and HEIC images are supported\.$/);
});

test("getImagePreview returns 404 for an unknown image", async () => {
  const restore = stubQuery(() => []);
  const { response, captured } = fakeResponse();
  const { next } = stubNext();
  try {
    await controller.getImagePreview(
      { params: { id: randomUUID() } } as unknown as Request,
      response,
      next,
    );
  } finally {
    restore();
  }
  assert.equal(captured.status, 404);
  assert.deepEqual(captured.body, { error: "Image not found." });
});

test("deleteImageById removes the stored files and the metadata row", async () => {
  const id = randomUUID();
  const storageKey = `uploads/${id}.png`;
  const previewKey = `previews/${id}.jpg`;
  await storage.putImage(storageKey, Buffer.from("original"));
  await storage.putImage(previewKey, Buffer.from("preview"));
  const statements: string[] = [];
  const restore = stubQuery((sql) => {
    statements.push(sql);
    if (sql.startsWith("SELECT * FROM images")) {
      return [
        {
          id,
          original_name: "photo.png",
          mime_type: "image/png",
          size_bytes: 8,
          status: "ACCEPTED",
          reason_code: null,
          reason_title: null,
          reason: null,
          storage_key: storageKey,
          preview_key: previewKey,
          width: 40,
          height: 30,
          perceptual_hash: null,
          created_at: new Date(),
          updated_at: new Date(),
        },
      ];
    }
    return [];
  });
  const { response, captured } = fakeResponse();
  const { next } = stubNext();
  try {
    await controller.deleteImageById({ params: { id } } as unknown as Request, response, next);
  } finally {
    restore();
  }
  assert.equal(captured.status, 204);
  assert.ok(statements.some((sql) => sql.startsWith("DELETE FROM images WHERE id = $1")));
  await assert.rejects(storage.getImage(storageKey), /ENOENT/);
  await assert.rejects(storage.getImage(previewKey), /ENOENT/);
});
