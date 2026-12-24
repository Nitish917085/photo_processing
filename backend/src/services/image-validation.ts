import { fileTypeFromFile } from "file-type";
import convert from "heic-convert";
import sharp from "sharp";

const MAX_FILE_BYTES = 120 * 1024 * 1024;
const DEMO_REJECTION_RATE = 0.4;
const REVIEW_BATCH_SIZE = 5;
let reviewOutcomes: boolean[] = [];

const rejectionCategories = [
  { reasonCode: "BLURRY", reasonTitle: "Blurry face detected", reason: "The face in this photo appears blurry. Upload a sharper, well-focused image." },
  { reasonCode: "FACE_TOO_SMALL", reasonTitle: "Face is too far away", reason: "Your face appears too small in the photo. Move closer to the camera and try again." },
  { reasonCode: "SIMILAR_IMAGE", reasonTitle: "Too similar to another face", reason: "This photo looks too similar to another uploaded photo. Try a different angle, background, or lighting." },
] as const;

type ImageMetadata = { width: number; height: number; preview: Buffer };

export type ImageCheck =
  | ({ accepted: true } & ImageMetadata)
  | ({ accepted: false; reasonCode: string; reasonTitle: string; reason: string } & ImageMetadata);

function randomReview(metadata: ImageMetadata): ImageCheck {
  if (reviewOutcomes.length === 0) {
    const rejectedCount = Math.round(REVIEW_BATCH_SIZE * DEMO_REJECTION_RATE);
    reviewOutcomes = [
      ...Array<boolean>(REVIEW_BATCH_SIZE - rejectedCount).fill(true),
      ...Array<boolean>(rejectedCount).fill(false),
    ];
    for (let index = reviewOutcomes.length - 1; index > 0; index -= 1) {
      const swapIndex = Math.floor(Math.random() * (index + 1));
      [reviewOutcomes[index], reviewOutcomes[swapIndex]] = [reviewOutcomes[swapIndex]!, reviewOutcomes[index]!];
    }
  }
  const accepted = reviewOutcomes.pop()!;
  if (accepted) {
    return { accepted: true, ...metadata };
  }
  const rejectionIndex = Math.floor(Math.random() * rejectionCategories.length);
  return { accepted: false, ...rejectionCategories[rejectionIndex]!, ...metadata };
}

export async function verifyUpload(filePath: string, size: number): Promise<string> {
  if (size > MAX_FILE_BYTES) throw new Error("Images must be 120 MB or smaller.");
  if (size === 0) throw new Error("This image file is empty.");
  const detected = await fileTypeFromFile(filePath);
  if (!detected || !["image/jpeg", "image/png", "image/heic"].includes(detected.mime)) {
    throw new Error("Only JPG, PNG, and HEIC images are supported.");
  }
  return detected.mime;
}

async function toJpeg(buffer: Buffer, mime: string): Promise<Buffer> {
  if (mime !== "image/heic") return buffer;
  const result = await convert({ buffer, format: "JPEG", quality: 0.88 });
  return Buffer.from(result);
}

export async function validateImage(buffer: Buffer, mime: string): Promise<ImageCheck> {
  const normalized = await toJpeg(buffer, mime);
  const { width, height } = await sharp(normalized).metadata();
  if (!width || !height) throw new Error("Image dimensions could not be read.");
  const preview = await sharp(normalized).rotate().jpeg({ quality: 84 }).toBuffer();
  return randomReview({ width, height, preview });
}

