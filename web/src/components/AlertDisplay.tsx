import type { Alert } from "../store";
import styles from "./AlertDisplay.module.css";

interface Props {
  alert: Alert;
}

export function AlertDisplay({ alert }: Props) {
  const ts = new Date(alert.timestamp).toLocaleString();
  const pct = Math.round(alert.confidence * 100);

  return (
    <div className={styles.card}>
      <div className={styles.row}>
        <span className={styles.device}>{alert.deviceId}</span>
        <span className={styles.time}>{ts}</span>
      </div>
      <div className={styles.row}>
        <span className={styles.confidence}>
          Confidence: <strong>{pct}%</strong>
        </span>
        <span className={styles.inference}>{alert.inferenceMs} ms</span>
      </div>
      {alert.snapshotUri && (
        <a
          className={styles.snapshot}
          href={alert.snapshotUri}
          target="_blank"
          rel="noreferrer"
        >
          View snapshot
        </a>
      )}
    </div>
  );
}
