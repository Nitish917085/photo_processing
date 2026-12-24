import { Check, Image as ImageIcon, LoaderCircle, Trash2 } from "lucide-react";
import type { Photo } from "../../types";
import styles from "./PhotoCard.module.css";

const reasons: Record<string, string> = {
  FILE_TOO_SMALL: "This photo file is too small. Please choose a higher-quality image.",
  BLURRY: "We detected a blurry face. Please ensure the face is in focus.",
  FACE_TOO_SMALL: "Face is too far from the camera. Please ensure the face is at an appropriate distance.",
  SIMILAR_IMAGE: "This photo looks too similar to another uploaded photo. Try a different angle, background, or lighting.",
  MULTIPLE_FACES: "More than one face was detected. Upload a photo with only you in it.",
  NO_FACE: "We couldn't detect a face. Please upload a clear photo of yourself.",
  LOW_RESOLUTION: "This photo's resolution is too low. Choose a larger image.",
  INVALID_IMAGE: "This file could not be read as an image.",
};

const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:4000";
const reasonLabels: Record<string, string> = {
  BLURRY: "Blurry face detected",
  FACE_TOO_SMALL: "Face is too far away",
  SIMILAR_IMAGE: "Too similar to another face",
};

export function PhotoCard({ photo, onDelete }: { photo: Photo; onDelete: (id: string) => void }) {
  const busy = photo.status === "PROCESSING";
  const reason = photo.reason ?? (photo.reasonCode ? reasons[photo.reasonCode] : null);
  const statusText = busy ? "Checking photo" : photo.status === "ACCEPTED" ? "Photo accepted" : photo.status === "FAILED" ? "Check failed" : reason ?? "Photo rejected";
  const reasonLabel = photo.reasonCode ? reasonLabels[photo.reasonCode] : undefined;

  return (
    <article className={`${styles.card} ${photo.status === "REJECTED" || photo.status === "FAILED" ? styles.rejected : ""}`}>
      <div className={styles.imageWrap}>
        {photo.previewUrl ? (
          <img src={`${API_URL}${photo.previewUrl}`} alt={photo.originalName} />
        ) : <span className={styles.placeholder}><ImageIcon size={30} /></span>}
        {busy && <span className={styles.scrim}><LoaderCircle className={styles.spin} size={27} /></span>}
        <button className={styles.delete} type="button" onClick={() => onDelete(photo.id)} aria-label={`Remove ${photo.originalName}`}>
          <Trash2 size={15} />
        </button>
        {!busy && photo.status === "ACCEPTED" && <span className={styles.approved}><Check size={13} /></span>}
      </div>
      <div className={styles.caption}>
        {photo.status === "REJECTED" && reason && (
          <button className={`${styles.status} ${styles.reasonTrigger}`} type="button" aria-describedby={`reason-${photo.id}`}>
            {photo.reasonTitle ?? reasonLabel ?? "Needs attention"}
            <span className={styles.tooltip} id={`reason-${photo.id}`} role="tooltip">
              <strong>Try again</strong>
              <span>{reason}</span>
            </span>
          </button>
        )}
        {photo.status !== "REJECTED" && (
          <span className={styles.status} title={statusText}>
            {busy ? "Checking photo..." : photo.status === "ACCEPTED" ? "Looks good" : reason ?? "Could not check"}
          </span>
        )}
      </div>
    </article>
  );
}
