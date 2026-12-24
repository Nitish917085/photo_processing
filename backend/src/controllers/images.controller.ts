import { randomUUID } from "node:crypto";
import { rm } from "node:fs/promises";
import type { NextFunction, Request, Response } from "express";
import { pool, type ImageRow } from "../database/db.js";
import { queueImage } from "../services/image-queue.js";
import { deleteImage, getImage, persistUpload } from "../services/storage.js";
import { verifyUpload } from "../services/image-validation.js";
import { imageResponse } from "../utils/image-response.js";
import { MAX_IMAGES } from "../utils/image-limits.js";

export async function listImages(_request: Request, response: Response, next: NextFunction): Promise<void> {
  try {
    const { rows } = await pool.query<ImageRow>("SELECT * FROM images ORDER BY created_at ASC");
    response.json({ images: rows.map(imageResponse), maxImages: MAX_IMAGES });
  } catch (error) {
    next(error);
  }
}

export async function uploadImages(request: Request, response: Response, next: NextFunction): Promise<void> {
  const files = request.files;
  try {
    if (!Array.isArray(files) || files.length === 0) {
      response.status(400).json({ error: "Choose at least one image to upload." });
      return;
    }

    const { rows: countRows } = await pool.query<{ count: number }>("SELECT count(*)::int AS count FROM images");
    const count = countRows[0]?.count ?? 0;
    if (count + files.length > MAX_IMAGES) {
      response.status(409).json({ error: `You can upload up to ${MAX_IMAGES} images. Remove an image before adding more.` });
      return;
    }

    const checks: Array<{ mimeType: string } | { error: string }> = await Promise.all(files.map(async (file) => {
      try {
        return { mimeType: await verifyUpload(file.path, file.size) };
      } catch (error) {
        return { error: error instanceof Error ? error.message : "This image could not be uploaded." };
      }
    }));
    const invalid = checks.findIndex((check) => "error" in check);
    if (invalid !== -1) {
      const check = checks[invalid]!;
      response.status(400).json({ error: `${files[invalid]!.originalname}: ${"error" in check ? check.error : ""}` });
      return;
    }

    const created: ImageRow[] = [];
    const storedKeys: string[] = [];
    try {
      for (const [index, file] of files.entries()) {
        const check = checks[index]!;
        if (!("mimeType" in check)) continue;
        const id = randomUUID();
        const extension = check.mimeType === "image/png" ? "png" : check.mimeType === "image/heic" ? "heic" : "jpg";
        const storageKey = `uploads/${id}.${extension}`;
        await persistUpload(storageKey, file.path);
        storedKeys.push(storageKey);
        const { rows } = await pool.query<ImageRow>(
          `INSERT INTO images (id, original_name, mime_type, size_bytes, storage_key)
           VALUES ($1, $2, $3, $4, $5)
           RETURNING *`,
          [id, file.originalname, check.mimeType, file.size, storageKey],
        );
        created.push(rows[0]!);
      }
    } catch (error) {
      await pool.query("DELETE FROM images WHERE id = ANY($1::uuid[])", [created.map((image) => image.id)]);
      await Promise.all(storedKeys.map((key) => deleteImage(key)));
      throw error;
    }

    created.forEach(({ id }) => queueImage(id));
    response.status(202).json({ images: created.map(imageResponse), message: "Photos uploaded. We're checking them now." });
  } catch (error) {
    next(error);
  } finally {
    if (Array.isArray(files)) await Promise.all(files.map((file) => rm(file.path, { force: true })));
  }
}

export async function getImagePreview(request: Request, response: Response, next: NextFunction): Promise<void> {
  try {
    const id = request.params.id;
    if (!id) {
      response.status(400).json({ error: "Image ID is required." });
      return;
    }
    const { rows } = await pool.query<ImageRow>("SELECT * FROM images WHERE id = $1", [id]);
    const image = rows[0];
    if (!image) {
      response.status(404).json({ error: "Image not found." });
      return;
    }
    const key = image.preview_key ?? image.storage_key;
    const body = await getImage(key);
    response.type(image.preview_key ? "image/jpeg" : image.mime_type);
    response.setHeader("Cache-Control", "private, max-age=300");
    response.send(body);
  } catch (error) {
    next(error);
  }
}

export async function deleteImageById(request: Request, response: Response, next: NextFunction): Promise<void> {
  try {
    const id = request.params.id;
    if (!id) {
      response.status(400).json({ error: "Image ID is required." });
      return;
    }
    const { rows } = await pool.query<ImageRow>("SELECT * FROM images WHERE id = $1", [id]);
    const image = rows[0];
    if (!image) {
      response.status(404).json({ error: "Image not found." });
      return;
    }
    await Promise.all([
      deleteImage(image.storage_key),
      ...(image.preview_key ? [deleteImage(image.preview_key)] : []),
    ]);
    await pool.query("DELETE FROM images WHERE id = $1", [image.id]);
    response.status(204).end();
  } catch (error) {
    next(error);
  }
}
