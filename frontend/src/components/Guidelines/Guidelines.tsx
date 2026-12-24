import { useState } from "react";
import { Ban, CheckCircle2, ChevronDown, ChevronUp } from "lucide-react";
import styles from "./Guidelines.module.css";

function Guideline({ title, tone, children }: { title: string; tone: "good" | "avoid"; children: string }) {
  const [open, setOpen] = useState(false);
  const Icon = tone === "good" ? CheckCircle2 : Ban;
  return (
    <section className={`${styles.card} ${styles[tone]}`}>
      <button type="button" className={styles.heading} onClick={() => setOpen((value) => !value)} aria-expanded={open}>
        <Icon size={18} /><strong>{title}</strong>{open ? <ChevronUp size={17} /> : <ChevronDown size={17} />}
      </button>
      {open && <p>{children}</p>}
    </section>
  );
}

export function Guidelines() {
  return (
    <div className={styles.guidelines}>
      <Guideline title="Photo requirements" tone="good">Use a clear, well-lit photo of just you. Face the camera, keep your face in focus, and make sure it fills a reasonable part of the frame.</Guideline>
      <Guideline title="Photo restrictions" tone="avoid">Avoid blurry or very small photos, group shots, duplicate-looking images, and photos where your face is too far away.</Guideline>
    </div>
  );
}
