import { atom } from "jotai";

export type DeviceState = "IDLE" | "ARMED" | "DETECTED" | "ERROR";

export interface Alert {
  deviceId: string;
  event: string;
  timestamp: string;
  confidence: number;
  inferenceMs: number;
  snapshotUri?: string;
}

export interface AuthState {
  isAuthenticated: boolean;
  username: string | null;
  token: string | null;
}

export const authAtom = atom<AuthState>({
  isAuthenticated: false,
  username: null,
  token: null,
});

export const deviceStateAtom = atom<DeviceState>("IDLE");

export const latestAlertAtom = atom<Alert | null>(null);

export const alertHistoryAtom = atom<Alert[]>([]);

export const alarmActiveAtom = atom<boolean>(
  (get) => get(deviceStateAtom) === "DETECTED"
);
