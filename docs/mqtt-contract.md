# MQTT Interface Contract

Cross-team agreement between Firmware and Cloud. Freeze by end of Week 2.

## Broker

| Item | Value |
|------|-------|
| Endpoint | `<IoT_ENDPOINT>.iot.<REGION>.amazonaws.com` (from `cdk deploy` → `IotEndpoint` output) |
| Port | 8883 (TLS / MQTT over TCP) |
| Auth | X.509 per-device certificate (issued by IoT Core) |
| QoS | 1 for alerts, 0 for heartbeats |

## Topics

| Topic | Direction | QoS | Description |
|-------|-----------|-----|-------------|
| `rescue/node/{deviceId}/alert` | Device → Cloud | 1 | Human detection event |
| `rescue/node/{deviceId}/status` | Device → Cloud | 0 | Heartbeat / state update |

`{deviceId}` matches the IoT Core Thing name and is burned into NVS via `idf.py menuconfig`.

## Alert Payload (v1)

```json
{
  "deviceId":    "node-01",
  "event":       "human_detected",
  "timestamp":   "2026-05-19T10:00:00Z",
  "confidence":  0.87,
  "inferenceMs": 142,
  "snapshotUri": "s3://rescue-node-snapshots-dev-<ACCOUNT>/node-01/2026-05-19T10:00:00Z.jpg"
}
```

| Field | Producer | Consumer | Notes |
|-------|----------|----------|-------|
| `deviceId` | Firmware | Cloud, UI | Matches IoT Thing name |
| `event` | Firmware | Cloud | Always `"human_detected"` for v1 |
| `timestamp` | Firmware | Cloud, UI | ISO-8601 UTC; requires NTP sync |
| `confidence` | Embedded AI | UI, QA | Float 0.0–1.0 |
| `inferenceMs` | Firmware | QA | Wall-clock time of ESP-DL inference |
| `snapshotUri` | Lambda (back-filled) | UI | Optional until Week 5 |

## Status Payload

```json
{
  "deviceId": "node-01",
  "state":    "IDLE"
}
```

Valid `state` values: `IDLE`, `ARMED`, `DETECTED`, `ERROR`

## IoT Rule (managed by Cloud)

Matches `SELECT * FROM 'rescue/node/+/alert'` and routes to:
1. Lambda `alert-processor`
2. Kinesis Data Stream `rescue-node-alerts-dev`

## Change Log

| Date | Version | Change | Author |
|------|---------|--------|--------|
| 2026-05-20 | v1 | Initial contract | Cloud Architect |
