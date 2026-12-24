import { useState } from "react";
import { ArrowRight, Ban, CheckCircle2, ChevronDown, ChevronUp, CircleHelp } from "lucide-react";
import { useUpload } from "../../context/UploadContext";
import type { Photo } from "../../types";
import { PhotoCard } from "../PhotoCard/PhotoCard";
import styles from "./PhotoGallery.module.css";

function PhotoSection({ title, description, photos, kind, onDelete }: {
  title: string; description: string; photos: Photo[]; kind: "accepted" | "rejected"; onDelete: (id: string) => void;
}) {
  const [open, setOpen] = useState(true);
  const Icon = kind === "accepted" ? CheckCircle2 : Ban;
  return (
    <section className={`${styles.section} ${styles[kind]}`}>
      <button className={styles.sectionHeading} type="button" onClick={() => setOpen((value) => !value)} aria-expanded={open}>
        <span className={styles.sectionIcon}><Icon size={17} /></span>
        <span className={styles.sectionTitle}>{title}<small>{description}</small></span>
        <span className={styles.sectionCount}>{photos.length}</span>
        {open ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
      </button>
      {open && (photos.length ? (
        <div className={styles.grid}>{photos.map((photo) => <PhotoCard key={photo.id} photo={photo} onDelete={onDelete} />)}</div>
      ) : <p className={styles.empty}>{kind === "accepted" ? "Your approved photos will show up here." : "No photos need replacing. Nice!"}</p>)}
    </section>
  );
}

export function PhotoGallery({ accepted, rejected, onContinue }: {
  accepted: Photo[]; rejected: Photo[]; onContinue: () => void;
}) {
  const { images, deleteImage, isLoading } = useUpload();
  const busyCount = images.filter((image) => image.status === "PROCESSING").length;
  const count = images.length;
  return (
    <main className={styles.gallery}>
      <div className={styles.galleryHead}>
        <div><h2>Uploaded images <span className={styles.help} title="Add between 6 and 10 images. Each photo is checked for clarity and composition."><CircleHelp size={15} /></span></h2>
          <div className={styles.meter}><span style={{ width: `${Math.min(100, count * 10)}%` }} /></div>
        </div>
        <strong className={styles.count}>{count} <span>of 10</span></strong>
      </div>
      {isLoading ? <div className={styles.loading}>Loading your photos...</div> : count > 0 ? (
        <>
          {busyCount > 0 && <div className={styles.checking}><span className={styles.pulse} /> Hang tight — we're checking {busyCount === 1 ? "your photo" : `${busyCount} photos`}.</div>}
          <PhotoSection title="Ready to go" description="These photos meet our quality guidelines." photos={accepted} kind="accepted" onDelete={(id) => void deleteImage(id)} />
          <PhotoSection
            title="Needs attention"
            description={accepted.length >= 6 ? "You can move on. Replacing these is optional." : "Try replacing these to reach the minimum of 6 accepted photos."}
            photos={rejected}
            kind="rejected"
            onDelete={(id) => void deleteImage(id)}
          />
          <div className={styles.nextStep}>
            <div><strong>{accepted.length >= 6 ? "Looking good!" : `${Math.max(0, 6 - accepted.length)} more approved ${6 - accepted.length === 1 ? "photo" : "photos"} to go`}</strong><span>You'll need at least 6 accepted photos to continue.</span></div>
            <button type="button" disabled={accepted.length < 6} onClick={onContinue}>Continue <ArrowRight size={16} /></button>
          </div>
        </>
      ) : null}
    </main>
  );
}
