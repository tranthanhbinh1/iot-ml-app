import type { DeviceState } from "../store";
import styles from "./StatusIndicator.module.css";

const labels: Record<DeviceState, string> = {
  IDLE: "Searching",
  ARMED: "Searching (Armed)",
  DETECTED: "Human Detected",
  ERROR: "Error",
};

interface Props {
  state: DeviceState;
}

export function StatusIndicator({ state }: Props) {
  return (
    <div className={`${styles.container} ${styles[state.toLowerCase()]}`}>
      <span className={styles.dot} />
      <span className={styles.label}>{labels[state]}</span>
    </div>
  );
}
