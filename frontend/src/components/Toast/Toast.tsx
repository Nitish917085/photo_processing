import { AlertCircle, Check, X } from "lucide-react";
import styles from "./Toast.module.css";

export function Toast({ message, onClose, success = false }: { message: string; onClose: () => void; success?: boolean }) {
  const Icon = success ? Check : AlertCircle;
  return (
    <div className={`${styles.toast} ${success ? styles.success : ""}`} role="status">
      <Icon size={17} /><span>{message}</span>
      <button type="button" aria-label="Dismiss notification" onClick={onClose}><X size={17} /></button>
    </div>
  );
}
