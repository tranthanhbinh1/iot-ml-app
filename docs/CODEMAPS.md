# Codemaps — File-by-File Reference

**Last Updated:** 2026-05-20

Quick reference: one line per file explaining its role. For deep dives, see ARCHITECTURE.md and DEVELOPMENT.md by role.

---

## Cloud Infrastructure (infra/)

### CDK App & Stacks

| File | Purpose | Owner |
|------|---------|-------|
| `infra/bin/app.ts` | CDK app entry; instantiates all 6 stacks in dependency order (Auth → Iot → Data → Compute → Api → Web) | Cloud Architect |
| `infra/lib/auth-stack.ts` | Cognito User Pool + App Client for dashboard login (SRP auth enabled, email-based sign-in) | Cloud Architect |
| `infra/lib/iot-stack.ts` | IoT Core Thing policy (allows device Publish/Subscribe on rescue/node/{id}/*); retrieves endpoint via AWS CLI | Cloud Architect |
| `infra/lib/data-stack.ts` | Kinesis stream (1 shard, 24h retention), SQS queue + DLQ (3 retries), SNS topic (email alerts), S3 bucket (30d expiry) | Cloud Architect |
| `infra/lib/compute-stack.ts` | 3 Lambda functions (alert-processor, api-handler, ws-handler) + IAM roles; sets environment variables for each | Cloud Architect |
| `infra/lib/api-stack.ts` | REST API Gateway (GET /alerts, /devices with Cognito auth) + WebSocket API (IAM auth) with Lambda integrations | Cloud Architect |
| `infra/lib/web-stack.ts` | S3 static site + CloudFront distribution with OAI; deploys React build from web/dist/ | Cloud Architect |

### Lambda Handlers

| File | Triggered By | Input | Output | Owner |
|------|--------------|-------|--------|-------|
| `infra/lambda/alert-processor/index.ts` | IoT Rule (SELECT * FROM 'rescue/node/+/alert') | MQTT alert JSON | Records in Kinesis + SQS message + SNS publish; TODO: S3 snapshot upload | Cloud Architect |
| `infra/lambda/api-handler/index.ts` | REST GET /alerts, /devices (Cognito auth) | Query parameters (optional) | JSON response { alerts: [] } or { devices: [] }; TODO: DynamoDB queries | Cloud Architect |
| `infra/lambda/ws-handler/index.ts` | WebSocket $connect, $disconnect, default routes | Event from API Gateway | { statusCode: 200 } or connection management; TODO: DynamoDB connection store | Cloud Architect |

### Configuration

| File | Purpose |
|------|---------|
| `infra/package.json` | Node dependencies (aws-cdk-lib, constructs, TypeScript) |
| `infra/tsconfig.json` | TypeScript compiler config (ES2020 target, module resolution) |
| `infra/cdk.json` | CDK context values (app, context, stage parameter) |

---

## Web Dashboard (web/)

### Core

| File | Purpose | Owner |
|------|---------|-------|
| `web/src/main.tsx` | React entry point; imports App.tsx, mounts to DOM | Web Dev |
| `web/src/App.tsx` | Root component; conditionally renders AuthModal or Dashboard based on auth state | Web Dev |
| `web/src/store.ts` | Jotai atom definitions (authAtom, deviceStateAtom, alertHistoryAtom, alarmActiveAtom); single source of truth for global state | Web Dev |

### Authentication

| File | Purpose | Owner |
|------|---------|-------|
| `web/src/auth/AuthModal.tsx` | Cognito login form; calls CognitoUser.authenticateUser() with SRP challenge; stores JWT in authAtom on success | Web Dev |

### Components

| File | Purpose | Props | Owner |
|------|---------|-------|-------|
| `web/src/components/Dashboard.tsx` | Main view; opens WebSocket, listens for alert messages, updates Jotai atoms, renders StatusIndicator + AlertDisplay list | None; reads from atoms | Web Dev |
| `web/src/components/StatusIndicator.tsx` | Animated state badge (IDLE=blue, DETECTED=red); visual indicator of device state | `state: DeviceState` | Web Dev |
| `web/src/components/AlertDisplay.tsx` | Single alert card; shows device ID, timestamp, confidence %, inference time, optional snapshot link | `alert: Alert` | Web Dev |

### Styling

| File | Purpose |
|------|---------|
| `web/src/components/Dashboard.module.css` | Scoped CSS for Dashboard layout (header, main, history, alarm banner) |
| `web/src/components/StatusIndicator.module.css` | Scoped CSS for StatusIndicator animation + state colors |
| `web/src/components/AlertDisplay.module.css` | Scoped CSS for AlertDisplay card styling |
| `web/src/auth/AuthModal.module.css` | Scoped CSS for login form (overlay, input, button) |

### API Integration

| File | Purpose | Owner |
|------|---------|-------|
| `web/src/api/client.ts` | Axios HTTP client (with Bearer token auth) + WebSocket factory; exports `fetchAlerts()`, `fetchDevices()`, `openWebSocket()` | Web Dev |

### Configuration

| File | Purpose |
|------|---------|
| `web/.env.local.example` | Template for env vars (VITE_USER_POOL_ID, VITE_API_URL, VITE_WS_URL); copy to .env.local and fill from cdk-outputs |
| `web/.env.local` | (gitignored) Actual env vars; consumed by vite.config.ts via import.meta.env |
| `web/vite.config.ts` | Vite build config (React plugin, base path, dev server port) |
| `web/tsconfig.json` | TypeScript config for web (ES2020, React JSX) |
| `web/package.json` | Node dependencies (React, Vite, Axios, Jotai, amazon-cognito-identity-js) |

---

## Firmware (firmware/)

### Application

| File | Purpose | Owner |
|------|---------|-------|
| `firmware/main/main.cpp` | app_main() entry; implements state machine loop (IDLE→ARMED→DETECTED); calls camera_capture(), ultrasonic_measure(), mqtt_publish_alert(); TODO: integrate YOLO11 inference | Firmware Engineer |

### Peripheral Drivers

| File | Purpose | Owner |
|------|---------|-------|
| `firmware/main/camera.h` | Header; declares camera_init(), camera_capture(), camera_return_fb() for OV2640 control | Firmware Engineer |
| `firmware/main/camera.cpp` | OV2640 initialization (I2C config, DVPE pin setup), frame capture (JPEG compression), PSRAM buffer management | Firmware Engineer |
| `firmware/main/ultrasonic.h` | Header; declares ultrasonic_init(), ultrasonic_measure_cm() for HC-SR04 distance measurement | Firmware Engineer |
| `firmware/main/ultrasonic.cpp` | HC-SR04 pulse timing logic (GPIO trigger → wait for echo → calculate distance); ~60ms per measurement | Firmware Engineer |
| `firmware/main/mqtt_client.h` | Header; declares mqtt_client_start(), mqtt_publish_alert(), mqtt_publish_status() for AWS IoT Core | Firmware Engineer |
| `firmware/main/mqtt_client.cpp` | X.509 certificate-based MQTT connection; publishes to rescue/node/{id}/alert (QoS=1) and status (QoS=0) | Firmware Engineer |

### Build & Configuration

| File | Purpose |
|------|---------|
| `firmware/main/CMakeLists.txt` | CMake build config; lists source files, includes, link libraries (esp-idf components) |
| `firmware/main/sdkconfig.defaults` | Safe ESP-IDF defaults (COMMIT THIS); menuconfig overwrites it at build time |
| `firmware/CMakeLists.txt` | Top-level CMake; includes main/ subproject |
| `firmware/idf_component.yml` | (Optional) Component dependencies and metadata |

### Secrets (gitignored)

| Path | Purpose |
|------|---------|
| `firmware/certs/` | Device X.509 certificates (private key, public cert, CA cert); downloaded from IoT Core; never commit |

---

## Models (models/)

### Scripts

| File | Purpose | Input | Output | Owner |
|------|---------|-------|--------|-------|
| `models/export_yolo.py` | Ultralytics YOLO11-Nano export to ONNX; sets input size to 224×224, simplifies graph | `yolo11n.pt` | `yolo11n.onnx` | ML Specialist |
| `models/quantize_int8.py` | INT8 post-training quantization using ONNX Runtime; calibrates on representative images | `yolo11n.onnx` + calibration images | `yolo11n_int8.onnx` | ML Specialist |

### Configuration & Documentation

| File | Purpose |
|------|---------|
| `models/requirements.txt` | Python dependencies (ultralytics, onnxruntime, pillow, numpy) |
| `models/README.md` | Workflow documentation (export → quantize → esp-dl conversion), memory budget, performance targets |

### Build Artifacts (gitignored)

| Path | Purpose |
|------|---------|
| `models/.venv/` | Virtual environment (gitignored) |
| `models/exported/` | Output directory for ONNX + quantized models; consumed by esp-dl tools → .espdl for firmware |
| `models/calibration_images/` | Representative JPEG images for quantization calibration |

---

## Documentation (docs/)

| File | Audience | Purpose |
|------|----------|---------|
| `docs/ARCHITECTURE.md` | All | System design: data flow diagram, stack dependencies, device state machine, security model (X.509 + JWT), API contracts, deployment checklist |
| `docs/DEVELOPMENT.md` | All | Role-by-role setup guides: Cloud Architect (CDK deploy), Web Dev (Vite setup), Firmware Engineer (menuconfig), ML Specialist (YOLO export), QA (integration testing) |
| `docs/CODEMAPS.md` | All | This file; one-line reference for all implementation files |
| `docs/mqtt-contract.md` | Firmware + Cloud | MQTT interface spec (topics, payloads, QoS, X.509 auth); FREEZE by Week 2 |
| `docs/cdk-outputs.md` | All | Outputs from `cdk deploy` (pool IDs, API URLs, IoT endpoint); **FILL after deploy and distribute to team** |
| `docs/integration-test.md` | QA | (TODO) Integration test script + checklist |
| `docs/latency-report.md` | QA | (TODO) Latency measurements from device to UI |
| `docs/stress-test-report.md` | QA | (TODO) Results of 100 alerts/min stress test |

---

## Hardware (hardware/)

| File | Purpose | Owner |
|------|---------|-------|
| `hardware/README.md` | BOM (~500K VND), GPIO map (ultrasonic TRIG/ECHO, camera, LED), enclosure requirements (60° FOV, ventilation) | QA / Firmware |
| `hardware/enclosure/` | (TODO) STL files for 3D printing | QA |
| `hardware/wiring/` | (TODO) Schematic and wiring diagrams | QA |

---

## Root Files

| File | Purpose |
|------|---------|
| `README.md` | Project overview, team roles, quick-start per role, architecture diagram, key contracts, branching policy |
| `.gitignore` | Ignores: sdkconfig, firmware/certs/, web/.env.local, models/.venv/, models/exported/, models/calibration_images/ |

---

## Dependency Graph

```
App (CDK) bin/app.ts
├── AuthStack
├── IotStack
├── DataStack
├── ComputeStack (depends on DataStack)
│   ├── alert-processor Lambda
│   ├── api-handler Lambda
│   └── ws-handler Lambda
├── ApiStack (depends on AuthStack, ComputeStack)
│   ├── REST API + Cognito authorizer
│   └── WebSocket API + IAM authorizer
└── WebStack (depends on ApiStack)
    └── S3 + CloudFront (deploys web/dist/)

Firmware app_main
├── camera.cpp (OV2640 driver)
├── ultrasonic.cpp (HC-SR04 driver)
├── mqtt_client.cpp (AWS IoT Core client)
└── TODO: YOLO11-Nano inference (from ML)

Web React
├── store.ts (Jotai atoms)
├── App.tsx (auth check)
├── AuthModal.tsx (Cognito login)
├── Dashboard.tsx (WebSocket + state broadcast)
│   ├── StatusIndicator.tsx
│   └── AlertDisplay.tsx
└── api/client.ts (Axios + WebSocket)

Models Pipeline
└── export_yolo.py → quantize_int8.py → esp-dl (external tool) → firmware/main/
```

---

## File Count Summary

| Layer | Files | Owner |
|-------|-------|-------|
| **infra/** | 13 | Cloud Architect |
| **web/** | 12 | Web Dev |
| **firmware/** | 8 | Firmware Engineer |
| **models/** | 4 | ML Specialist |
| **hardware/** | 3 | QA |
| **docs/** | 8 | All |
| **Root** | 2 | All |
| **Total** | **50** | — |

---

## Next Steps

1. **Infra**: Deploy all 6 stacks, populate `docs/cdk-outputs.md`
2. **Firmware**: Use cdk-outputs to configure MQTT endpoint + device ID
3. **Web**: Copy `.env.local` from cdk-outputs template
4. **ML**: Export YOLO11 → ONNX → INT8, hand to Firmware
5. **QA**: Follow integration-test.md checklist
6. **All**: Freeze MQTT contract in `docs/mqtt-contract.md` by Week 2
