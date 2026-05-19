import axios from "axios";

const http = axios.create({
  baseURL: import.meta.env.VITE_API_URL,
});

export function setAuthToken(token: string) {
  http.defaults.headers.common["Authorization"] = `Bearer ${token}`;
}

export async function fetchAlerts() {
  const { data } = await http.get("/alerts");
  return data;
}

export async function fetchDevices() {
  const { data } = await http.get("/devices");
  return data;
}

export function openWebSocket(wsUrl: string, token: string): WebSocket {
  const ws = new WebSocket(`${wsUrl}?token=${encodeURIComponent(token)}`);

  ws.onerror = (err) => console.error("WebSocket error:", err);

  return ws;
}
