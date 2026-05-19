# System Architecture

**Last Updated:** 2026-05-20  
**Status:** v1 (Core flows implemented; DB/history stubs)

## Data Flow Overview

```
┌──────────────────────────────────────────────────────────────────┐
│                    Device (ESP32-S3-CAM)                         │
├──────────────┬──────────────┬────────────────────────────────────┤
│ OV2640 Camera│ HC-SR04 Sonar│  YOLO11-Nano (INT8 quantized)     │
│ 240×240 JPEG │ Distance (cm)│  ~142 ms inference / frame        │
└──────┬───────┴──────┬───────┴────────┬─────────────────────────┘
       │              │                │
       └──────────────┼────────────────┘
                      │
         ┌────────────▼──────────────┐
         │   State Machine (Loop)   │
         │   100 ms cycle           │
         │  IDLE → ARMED → DETECTED │
         │  DETECTED → IDLE (10s)   │
         └────────────┬──────────────┘
                      │
       When DETECTED: publish MQTT alert
                      │
        ┌─────────────▼──────────────┐
        │  MQTT Publish (QoS=1)     │
        │  rescue/node/{id}/alert   │
        │  TLS + X.509 cert         │
        └─────────────┬──────────────┘
                      │
       ┌──────────────▼──────────────┐
       │   AWS IoT Core (Endpoint)  │
       │   - Certificate validation │
       │   - Topic routing          │
       │   - Device shadow storage  │
       └──────────────┬──────────────┘
                      │
       ┌──────────────▼──────────────┐
       │   IoT Rule (SQL SELECT)    │
       │   Matcher: rescue/node/+/* │
       │   Partition: ${iot:ClientId}
       └──────────────┬──────────────┘
                      │
      ┌───────────────┼───────────────┐
      │               │               │
      ▼               ▼               ▼
┌──────────┐   ┌──────────────┐  ┌────────────┐
│ Lambda   │   │ Kinesis      │  │ SQS Queue  │
│ Handler  │   │ Stream       │  │ (24 h TTL) │
└────┬─────┘   │ (24 h ttl)   │  └────────────┘
     │         └──────────────┘
     ├─► Validate payload
     ├─► Fan-out to Kinesis / SQS / SNS
     ├─► Upload snapshot to S3
     └─► Back-fill snapshotUri + broadcast via WebSocket
              │
              ▼
    ┌──────────────────────┐
    │   API Gateway WS     │
    │   Broadcast to all   │
    │   connected clients  │
    └─────────┬────────────┘
              │
              ▼
    ┌──────────────────────┐
    │  React Dashboard     │
    │  (Browser WS client) │
    │  - StatusIndicator   │
    │  - AlertDisplay      │
    │  - Alert history     │
    └──────────────────────┘
```

## Stack Architecture (AWS CDK)

Six stacks deployed independently but with explicit dependencies:

```
┌────────────────────────────────────────────────────────────┐
│ AuthStack (Cognito)                                        │
│ ├─ UserPool                                                │
│ └─ AppClient (SRP auth enabled)                           │
│    ↓ exports: userPool, userPoolClient                     │
├────────────────────────────────────────────────────────────┤
│ IotStack (IoT Core)                                        │
│ ├─ Thing policy (Publish + Subscribe on rescue/node/*)   │
│ ├─ IoT rule role (Assume-as for Lambda/Kinesis)         │
│ └─ Endpoint discovery (manual via AWS CLI)               │
│    ↓ exports: (none; endpoint retrieved via CLI)          │
├────────────────────────────────────────────────────────────┤
│ DataStack (Streaming + Storage)                            │
│ ├─ Kinesis stream (1 shard, 24 h retention)              │
│ ├─ SQS queue + DLQ (visibility timeout 30s)              │
│ ├─ SNS topic (for email alerts)                          │
│ └─ S3 bucket (snapshots, 30-day expiry)                  │
│    ↓ exports: alertStream, alertQueue, alertTopic,       │
│    ↓         snapshotBucket                              │
├────────────────────────────────────────────────────────────┤
│ ComputeStack (Lambda functions)                            │
│ ├─ alert-processor (IoT Rule target)                      │
│ │  entry: infra/lambda/alert-processor/index.ts          │
│ │  env: ALERT_STREAM_NAME, ALERT_QUEUE_URL, ALERT_TOPIC_ │
│ │       SNAPSHOT_BUCKET, STAGE                           │
│ │  IAM: Write Kinesis, Send SQS, Publish SNS, Put S3     │
│ ├─ api-handler (REST GET /alerts, /devices)              │
│ │  entry: infra/lambda/api-handler/index.ts              │
│ │  IAM: Read S3 (snapshots), Read Kinesis (optional)     │
│ └─ ws-handler (WebSocket $connect/$disconnect/default)    │
│    entry: infra/lambda/ws-handler/index.ts               │
│    env: WS_ENDPOINT (injected by ApiStack)               │
│    IAM: execute-api:ManageConnections                     │
│    ↓ exports: apiHandler, wsHandler functions            │
├────────────────────────────────────────────────────────────┤
│ ApiStack (API Gateway)                                     │
│ ├─ REST API                                               │
│ │  ├─ GET /alerts (Cognito authorizer)                   │
│ │  └─ GET /devices (Cognito authorizer)                  │
│ │     → λ api-handler                                    │
│ ├─ WebSocket API                                          │
│ │  ├─ $connect (IAM authorizer)                          │
│ │  ├─ $disconnect                                        │
│ │  └─ $default (broadcast route)                         │
│ │     → λ ws-handler                                     │
│ └─ Outputs: restApiUrl, wsApiUrl                          │
│    ↓ consumed by WebStack + frontend                      │
├────────────────────────────────────────────────────────────┤
│ WebStack (Static hosting)                                  │
│ ├─ S3 bucket (static site)                                │
│ ├─ CloudFront distribution (OAI)                          │
│ ├─ BucketDeployment (from web/dist/)                      │
│ │  REQUIRES: npm run build in web/ first                  │
│ └─ Error 404 → /index.html (SPA routing)                 │
│    ↓ output: CloudFrontUrl                                │
└────────────────────────────────────────────────────────────┘

Deployment Order:
  1. AuthStack (no dependencies)
  2. IotStack (no dependencies)
  3. DataStack (no dependencies)
  4. ComputeStack (depends on DataStack)
  5. ApiStack (depends on AuthStack, ComputeStack)
  6. WebStack (depends on ApiStack)

Note: All stacks share {env, stage} and exported resources
      are passed via CDK construct props.
```

## Device State Machine (Firmware)

Runs in `app_main` loop with 100 ms cycle:

```
┌─────────────────────────────────────────────────────────┐
│                        IDLE                             │
│  No motion detected; camera disabled for low power      │
├─────────────────────────────────────────────────────────┤
│ ┌──────────────────────────────────────────────────┐   │
│ │ Ultrasonic: measure distance                     │   │
│ │ if distance < CONFIG_ULTRASONIC_TRIGGER_CM (30) │   │
│ │   → transition to ARMED                         │   │
│ └──────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────┘
                          │
                          │ proximity trigger
                          ▼
┌─────────────────────────────────────────────────────────┐
│                        ARMED                            │
│  Camera enabled; run YOLO11 inference on every frame   │
├─────────────────────────────────────────────────────────┤
│ ┌──────────────────────────────────────────────────┐   │
│ │ Camera: capture JPEG frame                       │   │
│ │ YOLO11: run inference (ESP-DL)                   │   │
│ │ if confidence >= CONFIG_DETECTION_THRESHOLD     │   │
│ │         (0.75):                                 │   │
│ │   publish MQTT alert                            │   │
│ │   → transition to DETECTED                       │   │
│ │ else:                                            │   │
│ │   → return to IDLE                              │   │
│ └──────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────┘
                          │
                          │ high confidence
                          ▼
┌─────────────────────────────────────────────────────────┐
│                      DETECTED                           │
│  Alert published; wait CONFIG_DETECTION_HOLD_MS (10s) │
├─────────────────────────────────────────────────────────┤
│ ┌──────────────────────────────────────────────────┐   │
│ │ vTaskDelay(10000 ms)    [debounce window]       │   │
│ │ Then → return to IDLE                           │   │
│ └──────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────┘

ERROR state (reserved):
  Set when fatal condition (camera init fail, MQTT disconnect, etc.)
  Logs error and sleeps 5 s, waiting for manual reset via reboot.
```

## MQTT Contract (Device ↔ Cloud)

**Broker:** `<ENDPOINT>.iot.ap-southeast-1.amazonaws.com:8883`  
**Auth:** X.509 per-device certificate (TLS + client cert)  
**QoS:** Alert=1 (at least once), Status=0 (fire and forget)

### Topics

| Topic | Direction | Frequency | Payload |
|-------|-----------|-----------|---------|
| `rescue/node/{deviceId}/alert` | Device → Cloud | On detection | See below |
| `rescue/node/{deviceId}/status` | Device → Cloud | Every 30 s (optional) | `{"deviceId": "...", "state": "IDLE"}` |

### Alert Payload (v1)

```json
{
  "deviceId":    "node-01",
  "event":       "human_detected",
  "timestamp":   "2026-05-19T10:00:00Z",
  "confidence":  0.87,
  "inferenceMs": 142,
  "snapshotUri": "s3://rescue-node-snapshots-dev-123456789/node-01/2026-05-19T10:00:00Z.jpg"
}
```

- `deviceId`: Matches IoT Thing name (burned into NVS)
- `timestamp`: ISO-8601 UTC (requires NTP sync on device)
- `confidence`: Float 0.0–1.0 from YOLO11
- `inferenceMs`: Elapsed time (ms) in ESP-DL inference
- `snapshotUri`: Populated by Lambda after upload to S3

## Security Model

### Device ↔ Cloud (MQTT)

**X.509 Certificates:**
- CA cert: AWS IoT Core CA (public, embedded in firmware binary or NVS)
- Device cert: Per-device (private key + public cert, stored in `firmware/certs/`)
- Policy: IoT Core Thing policy attached to cert; allows Publish/Subscribe on `rescue/node/{deviceId}/*`

**Constraints:**
- Certificate valid for 10 years (industry standard)
- No hardcoded certificates in git (`.pem` files in `firmware/certs/` are gitignored)
- Cert rotation possible via AWS IoT Jobs (future)

### Web ↔ Cloud (REST + WebSocket)

**Cognito JWT:**
- User authenticates via Cognito SRP (Secure Remote Password)
- Returns ID token (JWT) valid for 1 hour
- Frontend sends `Authorization: Bearer <JWT>` in REST headers
- WebSocket auth: token passed as query param in URL

**Authorizers:**
- REST: Cognito user pool authorizer (validates JWT signature)
- WebSocket: IAM authorizer (allows any authenticated principal; role-based per connection)

**CORS:**
- REST API: `*` (all origins allowed for dev; restrict in prod)
- WebSocket: N/A (browser-initiated; same-origin enforced by browser)

### Data at Rest

| Data | Storage | Encryption | TTL |
|------|---------|------------|-----|
| Alert records | Kinesis stream | Default (KMS) | 24 hours |
| Alert queue | SQS | Default (KMS) | 24 hours (3 retries → DLQ) |
| Snapshots | S3 | Default (SSE-S3) | 30 days |
| Device shadow | IoT Core | Default (KMS) | ∞ (manual purge) |

### No Secrets in Git

- Wi-Fi credentials: `idf.py menuconfig` → NVS (never `.c`/`.h`)
- Device certs: `firmware/certs/` (gitignored)
- API keys: Environment variables only
- `.env.local`: frontend config (gitignored)
- `sdkconfig`: firmware build output (gitignored; only `sdkconfig.defaults` committed)

## API Contracts

### REST (Cognito JWT required)

**GET /alerts**
```
Request:
  Authorization: Bearer <JWT>

Response 200:
  {
    "success": true,
    "data": [
      {
        "deviceId": "node-01",
        "event": "human_detected",
        "timestamp": "2026-05-19T10:00:00Z",
        "confidence": 0.87,
        "inferenceMs": 142,
        "snapshotUri": "s3://..."
      }
    ],
    "meta": { "total": 50, "page": 1, "limit": 50 }
  }

Response 401:
  { "success": false, "error": "Unauthorized" }
```

**GET /devices**
```
Request:
  Authorization: Bearer <JWT>

Response 200:
  {
    "success": true,
    "data": [
      { "deviceId": "node-01", "status": "IDLE" },
      { "deviceId": "node-02", "status": "DETECTED" }
    ]
  }
```

### WebSocket (Cognito JWT via query param)

**Connect:**
```
URL: wss://<WS_API_ENDPOINT>?token=<JWT>
AWS Lambda authorizer validates JWT, allows connection
```

**Message (default route):**
```json
{
  "deviceId": "node-01",
  "event": "human_detected",
  "timestamp": "2026-05-19T10:00:00Z",
  "confidence": 0.87,
  "inferenceMs": 142,
  "snapshotUri": "s3://..."
}
```

**Disconnect:**
```
Browser closes connection or timeout after 10 min of inactivity
Lambda handler cleans up from DynamoDB (future)
```

## Deployment Checklist

### Pre-Deploy
- [ ] AWS account configured (`aws configure`)
- [ ] CDK CLI installed (`npm i -g aws-cdk`)
- [ ] Region set (default: `ap-southeast-1`)
- [ ] All 6 stack files exist and import correctly

### Deploy
```bash
cd infra
npm install
cdk bootstrap   # creates S3 + IAM for CDK artifacts
cdk diff        # review changes
cdk deploy --all --require-approval=never
```

### Post-Deploy
- [ ] All 6 stacks reach `CREATE_COMPLETE` or `UPDATE_COMPLETE`
- [ ] Retrieve outputs via AWS Console or:
  ```bash
  aws cloudformation describe-stacks --stack-name RescueNode-Auth-dev \
    --query 'Stacks[0].Outputs'
  ```
- [ ] Populate `docs/cdk-outputs.md` with:
  - UserPoolId, UserPoolClientId
  - IotEndpoint (via `aws iot describe-endpoint --endpoint-type iot:Data-ATS`)
  - RestApiUrl, WsApiUrl
  - CloudFrontUrl, SiteBucketName
- [ ] Share outputs with all team members

### Destroy (Dev Only)
```bash
cdk destroy --all   # deletes all 6 stacks
```

Note: S3 buckets may need manual empty before deletion if they contain objects.

## Performance Targets

| Metric | Target | Notes |
|--------|--------|-------|
| Device inference | > 7 FPS | YOLO11-Nano @ 224×224 on ESP32-S3 |
| MQTT publish latency | < 500 ms | From detection to IoT Core receipt |
| Alert-to-UI latency | < 2 s | From device alert to dashboard update |
| Lambda cold start | < 3 s | First alert after deploy |
| Dashboard load time | < 2 s | Initial page + auth |

## Limitations & Future Work

**v1 (Current):**
- ✅ Real-time alert broadcast via WebSocket
- ✅ Device state machine (IDLE → ARMED → DETECTED)
- ✅ MQTT alert publishing
- ✅ Cognito JWT auth
- ⚠️ Lambda handlers are stubs (no DynamoDB alert history, no S3 snapshot upload)

**v2 (Next):**
- [ ] DynamoDB alert table + API query by date/device
- [ ] S3 snapshot upload + presigned URLs
- [ ] Multi-device dashboard (device selector)
- [ ] Alert acknowledgment + manual re-arm
- [ ] Confidence tuning per device

**v3 (Future):**
- [ ] IoT Jobs for certificate rotation
- [ ] Device shadow sync (config push)
- [ ] TimeStream for time-series metrics (FPS, inference time)
- [ ] Mobile app (React Native / Flutter)
