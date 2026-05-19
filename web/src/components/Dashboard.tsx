import { useEffect } from "react";
import { useAtom, useSetAtom } from "jotai";
import {
  authAtom,
  deviceStateAtom,
  latestAlertAtom,
  alertHistoryAtom,
  alarmActiveAtom,
  type Alert,
} from "../store";
import { openWebSocket } from "../api/client";
import { StatusIndicator } from "./StatusIndicator";
import { AlertDisplay } from "./AlertDisplay";
import styles from "./Dashboard.module.css";

export function Dashboard() {
  const [auth, setAuth] = useAtom(authAtom);
  const [deviceState, setDeviceState] = useAtom(deviceStateAtom);
  const setLatestAlert = useSetAtom(latestAlertAtom);
  const [alertHistory, setAlertHistory] = useAtom(alertHistoryAtom);
  const [alarmActive] = useAtom(alarmActiveAtom);

  useEffect(() => {
    if (!auth.token) return;

    const ws = openWebSocket(import.meta.env.VITE_WS_URL, auth.token);

    ws.onmessage = (event) => {
      try {
        const alert: Alert = JSON.parse(event.data);
        setLatestAlert(alert);
        setAlertHistory((prev) => [alert, ...prev].slice(0, 50));
        setDeviceState("DETECTED");
        // Auto-reset to IDLE after 10 s
        setTimeout(() => setDeviceState("IDLE"), 10_000);
      } catch {
        console.warn("Unparseable WS message:", event.data);
      }
    };

    return () => ws.close();
  }, [auth.token, setDeviceState, setLatestAlert, setAlertHistory]);

  const handleLogout = () =>
    setAuth({ isAuthenticated: false, username: null, token: null });

  return (
    <div className={`${styles.layout} ${alarmActive ? styles.alarm : ""}`}>
      <header className={styles.header}>
        <span className={styles.brand}>Rescue Node</span>
        <span className={styles.user}>{auth.username}</span>
        <button className={styles.logout} onClick={handleLogout}>
          Sign out
        </button>
      </header>

      <main className={styles.main}>
        {alarmActive && (
          <div className={styles.alarmBanner} role="alert">
            ALARM — Human Detected
          </div>
        )}

        <StatusIndicator state={deviceState} />

        <section className={styles.history}>
          <h2 className={styles.historyTitle}>Recent Alerts</h2>
          {alertHistory.length === 0 ? (
            <p className={styles.empty}>No alerts yet.</p>
          ) : (
            alertHistory.map((alert) => (
              <AlertDisplay key={`${alert.deviceId}-${alert.timestamp}`} alert={alert} />
            ))
          )}
        </section>
      </main>
    </div>
  );
}
