import { pool, type ImageRow } from "../database/db.js";
import { validateImage } from "./image-validation.js";
import { getImage, putImage } from "./storage.js";

const pending: string[] = [];
let running = 0;
const CONCURRENCY = 2;

export function queueImage(id: string): void {
  pending.push(id);
  drain();
}

export async function resumePendingImages(): Promise<void> {
  const { rows } = await pool.query<{ id: string }>(
    "SELECT id FROM images WHERE status = 'PROCESSING' ORDER BY created_at",
  );
  rows.forEach(({ id }) => queueImage(id));
}

function drain(): void {
  while (running < CONCURRENCY && pending.length) {
    const id = pending.shift()!;
    running += 1;
    void processImage(id)
      .catch((error: unknown) => console.error(`Image worker stopped for ${id}:`, error))
      .finally(() => {
        running -= 1;
        drain();
      });
  }
}

export async function processImage(id: string): Promise<void> {
  const { rows } = await pool.query<ImageRow>(
    "SELECT * FROM images WHERE id = $1 AND status = 'PROCESSING'",
    [id],
  );
  const image = rows[0];
  if (!image) return;
  try {
    const buffer = await getImage(image.storage_key);
    const result = await validateImage(buffer, image.mime_type);
    const previewKey = `previews/${id}.jpg`;
    if (result.preview) await putImage(previewKey, result.preview);
    await pool.query(
      `UPDATE images
       SET status = $2, reason_code = $3, reason_title = $4, reason = $5,
           width = $6, height = $7, preview_key = $8, updated_at = now()
       WHERE id = $1`,
      [
        id,
        result.accepted ? "ACCEPTED" : "REJECTED",
        result.accepted ? null : result.reasonCode,
        result.accepted ? null : result.reasonTitle,
        result.accepted ? null : result.reason,
        result.width ?? null,
        result.height ?? null,
        result.preview ? previewKey : null,
      ],
    );
  } catch (error) {
    console.error(`Image validation failed for ${id}:`, error);
    await pool.query(
      `UPDATE images
       SET status = 'FAILED', reason_code = 'PROCESSING_FAILED', reason_title = 'Check failed',
           reason = 'We could not check this photo. Please try uploading it again.',
           updated_at = now()
       WHERE id = $1`,
      [id],
    );
  }
}
