import { Flame, X } from "lucide-react";
import styles from "./BrandHeader.module.css";

export function BrandHeader({ acceptedCount }: { acceptedCount: number }) {
  const progress = Math.min(100, 54 + (acceptedCount / 10) * 46);
  return (
    <header className={styles.header}>
      <a className={styles.brand} href="/" aria-label="Aragon.ai home">
        <span className={styles.mark}><Flame size={19} fill="white" /></span>
        <span>Aragon<span className={styles.dot}>.</span>ai</span>
      </a>
      <div className={styles.progress} role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} aria-label="Setup progress">
        <span style={{ width: `${progress}%` }} />
      </div>
      <button className={styles.close} aria-label="Close" onClick={() => window.history.back()}><X size={20} /></button>
    </header>
  );
}
