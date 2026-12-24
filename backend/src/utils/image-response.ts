import type { ImageRow } from "../database/db.js";

export function imageResponse(image: ImageRow) {
  return {
    id: image.id,
    originalName: image.original_name,
    mimeType: image.mime_type,
    sizeBytes: image.size_bytes,
    status: image.status,
    reasonCode: image.reason_code,
    reasonTitle: image.reason_title,
    reason: image.reason,
    previewUrl: image.preview_key ? `/api/images/${image.id}/preview` : null,
    width: image.width,
    height: image.height,
    createdAt: image.created_at,
  };
}
