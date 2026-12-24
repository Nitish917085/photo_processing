import { useEffect, useState } from "react";
import { BrandHeader } from "./components/BrandHeader/BrandHeader";
import { Guidelines } from "./components/Guidelines/Guidelines";
import { PhotoGallery } from "./components/PhotoGallery/PhotoGallery";
import { Toast } from "./components/Toast/Toast";
import { UploadPanel } from "./components/UploadPanel/UploadPanel";
import { useUpload } from "./context/UploadContext";
import styles from "./App.module.css";

export default function App() {
  const { images, error, dismissError } = useUpload();
  const accepted = images.filter((image) => image.status === "ACCEPTED");
  const rejected = images.filter((image) => image.status === "REJECTED" || image.status === "FAILED");
  const [readyMessage, setReadyMessage] = useState(false);

  useEffect(() => {
    if (!error) return;
    const timeout = window.setTimeout(dismissError, 6500);
    return () => window.clearTimeout(timeout);
  }, [error, dismissError]);

  return (
    <div className={styles.app}>
      <BrandHeader acceptedCount={accepted.length} />
      <div className={styles.layout}>
        <UploadPanel acceptedCount={accepted.length} />
        <div className={styles.content}>
          <PhotoGallery accepted={accepted} rejected={rejected} onContinue={() => setReadyMessage(true)} />
          <Guidelines />
        </div>
      </div>
      <footer className={styles.footer}>Photos are stored in the configured upload directory. Remove a photo to delete it.</footer>
      {error && <Toast message={error} onClose={dismissError} />}
      {readyMessage && <Toast success message="Your photos are ready. You're all set for the next step!" onClose={() => setReadyMessage(false)} />}
    </div>
  );
}
