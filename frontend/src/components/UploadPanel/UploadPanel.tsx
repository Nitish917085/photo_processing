import { useRef, useState, type DragEvent } from "react";
import { Check, FileImage, ImagePlus, LoaderCircle, ScanFace, Upload as UploadIcon } from "lucide-react";
import { useUpload } from "../../context/UploadContext";
import styles from "./UploadPanel.module.css";

export function UploadPanel({ acceptedCount }: { acceptedCount: number }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const { images, pendingUploads, isUploading, uploadFiles } = useUpload();
  const processingImages = images.filter((image) => image.status === "PROCESSING");
  const full = images.length + pendingUploads.length >= 10;

  function onDrop(event: DragEvent<HTMLButtonElement>) {
    event.preventDefault();
    setDragging(false);
    if (!full && !isUploading) void uploadFiles(event.dataTransfer.files);
  }

  return (
    <aside className={styles.panel}>
      <div className={styles.eyebrow}><ScanFace size={19} /><span>YOUR PHOTO SET</span></div>
      <h1>Upload photos</h1>
      <p className={styles.intro}>Now the fun begins! Choose at least 6 of your best photos. A mix of close-ups, selfies and mid-range shots helps us capture your face and style.</p>
      <input
        ref={inputRef}
        className={styles.fileInput}
        type="file"
        accept="image/jpeg,image/png,image/heic,.jpg,.jpeg,.png,.heic"
        multiple
        onChange={(event) => {
          if (event.currentTarget.files) void uploadFiles(event.currentTarget.files);
          event.currentTarget.value = "";
        }}
      />
      <button
        className={`${styles.dropzone} ${dragging ? styles.dragging : ""}`}
        type="button"
        onClick={() => !full && !isUploading && inputRef.current?.click()}
        onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        disabled={full || isUploading}
      >
        <span className={styles.uploadButton}>
          {isUploading ? <><LoaderCircle className={styles.spin} size={16} /> Uploading...</> : <><UploadIcon size={16} /> Choose photos</>}
        </span>
        <strong>{full ? "You've reached the 10 photo limit" : "Click to upload or drag and drop"}</strong>
        <span className={styles.fileTypes}>PNG, JPG, HEIC up to 120 MB each</span>
      </button>
      <p className={styles.uploadNote}><ImagePlus size={14} /> Uploading can take up to 1 minute</p>
      {(pendingUploads.length > 0 || processingImages.length > 0) && (
        <div className={styles.processingList} aria-label="Photos uploading or being checked">
          {pendingUploads.map((photo) => (
            <div className={styles.processingRow} key={photo.id}>
              <span className={styles.fileIcon}><FileImage size={16} /></span>
              <span className={styles.fileDetails}><strong title={photo.name}>{photo.name}</strong><small>Uploading...</small></span>
              <LoaderCircle className={styles.spin} size={16} aria-label="Uploading" />
            </div>
          ))}
          {processingImages.map((photo) => (
            <div className={styles.processingRow} key={photo.id}>
              <span className={styles.fileIcon}><FileImage size={16} /></span>
              <span className={styles.fileDetails}><strong title={photo.originalName}>{photo.originalName}</strong><small>Checking photo...</small></span>
              <LoaderCircle className={styles.spin} size={16} aria-label="Checking photo" />
            </div>
          ))}
        </div>
      )}
      <div className={styles.counter}>
        <span className={styles.counterIcon}><Check size={15} /></span>
        <span><strong>{acceptedCount} of 6 photos accepted</strong><small>At least 6 clear photos are required</small></span>
      </div>
      <div className={styles.tip}>
        <span className={styles.tipIcon}><ScanFace size={17} /></span>
        <p><strong>Quick tip</strong> Use photos with different lighting, backgrounds, and outfits for the best results.</p>
      </div>
    </aside>
  );
}
