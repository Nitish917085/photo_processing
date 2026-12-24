export type ImageStatus = "PROCESSING" | "ACCEPTED" | "REJECTED" | "FAILED";

export interface Photo {
  id: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  status: ImageStatus;
  reasonCode: string | null;
  reasonTitle: string | null;
  reason: string | null;
  previewUrl: string | null;
  width: number | null;
  height: number | null;
  createdAt: string;
}

export interface ImageListResponse {
  images: Photo[];
  maxImages: number;
}
