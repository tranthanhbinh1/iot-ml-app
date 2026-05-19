# Development Setup & Workflows

**Last Updated:** 2026-05-20

Each role has specific setup, workflows, and integration points. Read your section first; then cross-reference ARCHITECTURE.md and CODEMAPS.md as needed.

---

## Cloud Architect (infra/)

**Responsibilities:** Deploy & manage all 6 AWS CDK stacks, populate `cdk-outputs.md`, hand off endpoints to other roles.

### Prerequisites

- Node.js 20+
- AWS CLI v2
- AWS account with credentials configured (`aws configure`)
- CDK CLI: `npm install -g aws-cdk`

### First-Time Setup

```bash
cd infra
npm install

# Verify CDK is working
cdk --version

# Check credentials
aws sts get-caller-identity  # should show your account ID

# One-time bootstrap (per account/region)
cdk bootstrap aws://<ACCOUNT_ID>/ap-southeast-1
```

### Deploy All Stacks

```bash
cdk synth          # Verify all stacks synthesize (no TypeScript errors)
cdk diff           # Review changes before deploy
cdk deploy --all   # Deploy all 6 stacks in dependency order
```

Expected output:
```
RescueNode-Auth-dev: deploying... [1/6]
RescueNode-Iot-dev: deploying... [2/6]
RescueNode-Data-dev: deploying... [3/6]
RescueNode-Compute-dev: deploying... [4/6]
RescueNode-Api-dev: deploying... [5/6]
RescueNode-Web-dev: deploying... [6/6]
...
Outputs:
  RescueNode-Auth-dev.UserPoolId = us-southeast-1_xxxxxxxxx
  RescueNode-Auth-dev.UserPoolClientId = 1a2b3c4d5e6f7g8h9i0j
  RescueNode-Iot-dev.IotEndpoint = <run AWS CLI command below>
  RescueNode-Data-dev.AlertStreamName = rescue-node-alerts-dev
  RescueNode-Data-dev.SnapshotBucketName = rescue-node-snapshots-dev-123456789
  RescueNode-Api-dev.RestApiUrl = https://abcdef.execute-api.ap-southeast-1.amazonaws.com/dev/
  RescueNode-Api-dev.WsApiUrl = wss://ghijkl.execute-api.ap-southeast-1.amazonaws.com/dev/
  RescueNode-Web-dev.CloudFrontUrl = https://d1234567890abc.cloudfront.net/
  RescueNode-Web-dev.SiteBucketName = rescue-node-web-dev-123456789
```

### Retrieve IoT Endpoint

IoT endpoint is not directly output by CDK (determined at account level). Retrieve it manually:

```bash
aws iot describe-endpoint --endpoint-type iot:Data-ATS --region ap-southeast-1
# Output: "arn:aws:iot:ap-southeast-1:123456789:endpoint/xxxxxxx-ats.iot.ap-southeast-1.amazonaws.com"
# Extract the domain: xxxxxxx-ats.iot.ap-southeast-1.amazonaws.com
```

### Populate cdk-outputs.md

Fill `/docs/cdk-outputs.md` with all outputs. This is the **single source of truth** for firmware + web + QA:

```markdown
# CDK Deploy Outputs

**Last updated:** 2026-05-20
**Stage:** dev

## Auth Stack
| Output | Value |
|--------|-------|
| UserPoolId | us-southeast-1_xxxxxxxxx |
| UserPoolClientId | 1a2b3c4d5e6f7g8h9i0j |

## IoT Stack
| Output | Value |
| IotEndpoint | xxxxxxx-ats.iot.ap-southeast-1.amazonaws.com |

## Data Stack
| AlertStreamName | rescue-node-alerts-dev |
| SnapshotBucketName | rescue-node-snapshots-dev-123456789 |

## API Stack
| RestApiUrl | https://abcdef.execute-api.ap-southeast-1.amazonaws.com/dev/ |
| WsApiUrl | wss://ghijkl.execute-api.ap-southeast-1.amazonaws.com/dev/ |

## Web Stack
| CloudFrontUrl | https://d1234567890abc.cloudfront.net/ |
| SiteBucketName | rescue-node-web-dev-123456789 |

## Frontend .env.local template
VITE_USER_POOL_ID=us-southeast-1_xxxxxxxxx
VITE_USER_POOL_CLIENT_ID=1a2b3c4d5e6f7g8h9i0j
VITE_API_URL=https://abcdef.execute-api.ap-southeast-1.amazonaws.com/dev/
VITE_WS_URL=wss://ghijkl.execute-api.ap-southeast-1.amazonaws.com/dev/
VITE_CLOUDFRONT_URL=https://d1234567890abc.cloudfront.net/

## Firmware config (menuconfig)
MQTT_BROKER_URI=mqtts://xxxxxxx-ats.iot.ap-southeast-1.amazonaws.com:8883
DEVICE_ID=node-01
```

### Stack Files & Responsibilities

| File | Stack | What it does |
|------|-------|------------|
| `bin/app.ts` | CDK App Entry | Instantiates all 6 stacks, passes dependencies |
| `lib/auth-stack.ts` | AuthStack | Cognito User Pool + App Client for dashboard login |
| `lib/iot-stack.ts` | IotStack | IoT Core Thing policy + endpoint retrieval |
| `lib/data-stack.ts` | DataStack | Kinesis stream, SQS queue+DLQ, SNS topic, S3 bucket |
| `lib/compute-stack.ts` | ComputeStack | 3 Lambda functions + IAM roles |
| `lib/api-stack.ts` | ApiStack | REST API + WebSocket API with authorizers |
| `lib/web-stack.ts` | WebStack | S3 static site + CloudFront distribution |

### Lambda Handlers

Each handler is a minimal stub that needs completion:

#### alert-processor (IoT Rule target)

**File:** `infra/lambda/alert-processor/index.ts`  
**Triggered by:** IoT Rule matching `SELECT * FROM 'rescue/node/+/alert'`  
**What it does:** Validates MQTT alert payload, fans out to Kinesis/SQS/SNS

**Current implementation:**
```typescript
// Validates that deviceId, event, timestamp are present
// Publishes to Kinesis, SQS, SNS in parallel
// TODO: Upload snapshot to S3, back-fill snapshotUri
```

**Integration points:**
- Input: MQTT alert JSON from IoT Core
- Output: Record in Kinesis stream (time-series archive)
- Output: Message in SQS queue (async processing)
- Output: Notification in SNS topic (email alerts)
- Future: Upload JPEG snapshot to S3

#### api-handler (REST endpoints)

**File:** `infra/lambda/api-handler/index.ts`  
**Triggered by:** API Gateway REST GET /alerts, /devices  
**What it does:** Returns recent alerts and device list (stubs)

**Current implementation:**
```typescript
if (path === "/alerts") {
  return { alerts: [], message: "not yet implemented" };
}
if (path === "/devices") {
  return { devices: [], message: "not yet implemented" };
}
```

**Integration points:**
- Future: Query DynamoDB for alert history
- Future: Query IoT Things for device list
- Returns JWT-authenticated response to web dashboard

#### ws-handler (WebSocket routes)

**File:** `infra/lambda/ws-handler/index.ts`  
**Triggered by:** API Gateway WebSocket $connect, $disconnect, $default  
**What it does:** Manages WebSocket connections, broadcasts alerts

**Current implementation:**
```typescript
if (routeKey === "$connect") {
  // TODO: store connectionId in DynamoDB
}
if (routeKey === "$disconnect") {
  // TODO: remove connectionId from DynamoDB
}
// Default route: echo back to connection
```

**Integration points:**
- Stores active WebSocket connections in DynamoDB (future)
- Broadcasts incoming alerts to all connected clients
- Environment variable: `WS_ENDPOINT` (injected by ApiStack after creation)

### Common Tasks

**Deploy only one stack:**
```bash
cdk deploy RescueNode-Data-dev   # redeploy DataStack only
```

**See stack resources in AWS Console:**
```bash
# Open AWS CloudFormation console
# Select region ap-southeast-1
# Find stack: RescueNode-Data-dev, RescueNode-Compute-dev, etc.
```

**Destroy all stacks (dev only):**
```bash
cdk destroy --all --force   # Deletes all resources
```

**Check stack drift (resource changes outside CDK):**
```bash
cdk diff   # Shows what would change on next deploy
```

---

## Full-Stack Developer (web/)

**Responsibilities:** Build React dashboard, integrate Cognito auth, handle WebSocket messages, display alerts.

### Prerequisites

- Node.js 20+
- `cdk-outputs.md` from Cloud Architect (contains API URLs + pool IDs)

### First-Time Setup

```bash
cd web
npm install

# Create .env.local from template in cdk-outputs.md
cat > .env.local << 'EOF'
VITE_USER_POOL_ID=<from cdk-outputs>
VITE_USER_POOL_CLIENT_ID=<from cdk-outputs>
VITE_API_URL=<from cdk-outputs>
VITE_WS_URL=<from cdk-outputs>
VITE_CLOUDFRONT_URL=<from cdk-outputs>
EOF

npm run dev   # Start dev server at http://localhost:5173
```

### File Structure & Data Flow

```
web/src/
├── main.tsx                    # React entry point
├── App.tsx                     # Root component; conditional auth check
├── store.ts                    # Jotai atoms (global state)
│   ├── authAtom               # { isAuthenticated, username, token }
│   ├── deviceStateAtom        # "IDLE" | "ARMED" | "DETECTED" | "ERROR"
│   ├── latestAlertAtom        # Alert object or null
│   └── alertHistoryAtom       # Alert[] (max 50)
├── auth/
│   └── AuthModal.tsx          # Cognito login form
├── components/
│   ├── Dashboard.tsx          # Main view; opens WS, listens for alerts
│   ├── StatusIndicator.tsx    # Animated state badge
│   └── AlertDisplay.tsx       # Single alert card
└── api/
    └── client.ts              # Axios HTTP client + WebSocket factory
```

### State Management (Jotai)

The app uses **Jotai** for lightweight, composable state. No Redux or Context baggage.

**Key atoms** (in `store.ts`):
```typescript
authAtom            // { isAuthenticated, username, token }
deviceStateAtom     // "IDLE" | "ARMED" | "DETECTED" | "ERROR"
latestAlertAtom     // Most recent Alert object
alertHistoryAtom    // Alert[] (keep last 50)
alarmActiveAtom     // Computed: deviceState === "DETECTED"
```

**Usage in components:**
```typescript
import { useAtom } from "jotai";
import { authAtom, deviceStateAtom } from "../store";

export function MyComponent() {
  const [auth, setAuth] = useAtom(authAtom);
  const [deviceState, setDeviceState] = useAtom(deviceStateAtom);
  
  // Read + write state
  setDeviceState("DETECTED");
  
  // Or read-only:
  const [deviceState] = useAtom(deviceStateAtom);
  const [alarmActive] = useAtom(alarmActiveAtom);
}
```

### Authentication Flow (Cognito)

**AuthModal.tsx** handles login:
1. User enters email + password
2. `CognitoUser.authenticateUser()` sends SRP challenge to Cognito
3. On success: extract JWT token + username, store in `authAtom`
4. App.tsx checks `auth.isAuthenticated` → shows Dashboard if true

**Current implementation:**
```typescript
// In AuthModal.tsx
const user = new CognitoUser({ Username: email, Pool: userPool });
user.authenticateUser(authDetails, {
  onSuccess: (session) => {
    setAuth({
      isAuthenticated: true,
      username: email,
      token: session.getIdToken().getJwtToken(),
    });
  },
});
```

**Token usage:**
- REST: `Authorization: Bearer <token>` header in api/client.ts
- WebSocket: Query param `?token=<token>` in URL

### WebSocket Connection & Alert Broadcast

**Dashboard.tsx** opens WebSocket on mount:
```typescript
useEffect(() => {
  if (!auth.token) return;
  
  const ws = openWebSocket(import.meta.env.VITE_WS_URL, auth.token);
  
  ws.onmessage = (event) => {
    const alert: Alert = JSON.parse(event.data);
    setLatestAlert(alert);
    setAlertHistory((prev) => [alert, ...prev].slice(0, 50));
    setDeviceState("DETECTED");
    // Auto-reset to IDLE after 10 s
    setTimeout(() => setDeviceState("IDLE"), 10_000);
  };
  
  return () => ws.close();
}, [auth.token]);
```

**Message format:** Backend sends Alert JSON:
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

### Component: StatusIndicator

Displays device state with animation:
- **IDLE:** Blue "Searching"
- **ARMED:** Blue "Searching (Armed)"
- **DETECTED:** Red flashing "Human Detected"
- **ERROR:** Gray "Error"

**Props:**
```typescript
interface Props {
  state: DeviceState;  // "IDLE" | "ARMED" | "DETECTED" | "ERROR"
}
```

### Component: AlertDisplay

Shows a single alert card:
- Device ID + timestamp
- Confidence percentage
- Inference time (ms)
- Optional snapshot link (if snapshotUri present)

**Props:**
```typescript
interface Props {
  alert: Alert;
}
```

### API Client (axios)

**File:** `api/client.ts`

```typescript
// HTTP client with Bearer token auth
const http = axios.create({
  baseURL: import.meta.env.VITE_API_URL,
});

export function setAuthToken(token: string) {
  http.defaults.headers.common["Authorization"] = `Bearer ${token}`;
}

export async function fetchAlerts() {
  const { data } = await http.get("/alerts");
  return data;  // [{ deviceId, event, timestamp, confidence, ... }]
}

export async function fetchDevices() {
  const { data } = await http.get("/devices");
  return data;  // [{ deviceId, status }, ...]
}

// WebSocket factory
export function openWebSocket(wsUrl: string, token: string): WebSocket {
  return new WebSocket(`${wsUrl}?token=${encodeURIComponent(token)}`);
}
```

**Call `setAuthToken()`** after successful login in AuthModal.

### Development Workflow

```bash
# Dev server (hot reload)
npm run dev

# Type check
npm run type-check  # (if configured)

# Build for production
npm run build

# Preview production build locally
npm run preview
```

### Common Tasks

**Add a new component:**
```bash
# Create src/components/NewComponent.tsx
# Create src/components/NewComponent.module.css (scoped styles)
# Import + use in Dashboard.tsx
```

**Update Cognito pool ID:**
- Edit `.env.local`
- Restart dev server

**Test WebSocket locally (mock):**
```typescript
// In Dashboard.tsx, add a dev-only mock
if (import.meta.env.DEV) {
  setTimeout(() => {
    const mockAlert: Alert = {
      deviceId: "node-test",
      event: "human_detected",
      timestamp: new Date().toISOString(),
      confidence: 0.85,
      inferenceMs: 120,
    };
    setLatestAlert(mockAlert);
  }, 2000);
}
```

---

## Firmware Engineer (firmware/)

**Responsibilities:** Device state machine, camera capture, YOLO inference, MQTT publishing.

### Prerequisites

- ESP-IDF 5.x ([install guide](https://docs.espressif.com/projects/esp-idf/en/latest/esp32s3/get-started/))
- VS Code + ESP-IDF Extension (recommended)
- ESP32-S3-CAM board + USB cable
- `cdk-outputs.md` from Cloud Architect (MQTT endpoint + device ID)

### First-Time Setup

```bash
cd firmware

# Set target device
idf.py set-target esp32s3

# Configure via menuconfig
idf.py menuconfig
# Navigate to:
#   RescueNode → Device & Network
#     - Device ID: node-01 (or node-02, etc.)
#     - Wi-Fi SSID: your network name
#     - Wi-Fi Password: your network password
#     - MQTT Broker URI: mqtts://xxxxxxx-ats.iot.ap-southeast-1.amazonaws.com:8883
#     - [Save & Exit]
```

### Build & Flash

```bash
# Build
idf.py build

# Flash to device (requires USB connection)
idf.py flash

# Monitor serial output
idf.py monitor
# (Press Ctrl+] to exit)

# All-in-one: build + flash + monitor
idf.py build flash monitor
```

### File Structure & Responsibilities

```
firmware/main/
├── main.cpp                    # app_main: state machine loop
├── camera.h / camera.cpp       # OV2640 init + frame capture
├── ultrasonic.h / ultrasonic.cpp
  # HC-SR04 distance measurement
├── mqtt_client.h / mqtt_client.cpp
  # MQTT connect + publish_alert + publish_status
├── CMakeLists.txt             # Build config
└── sdkconfig.defaults         # Safe defaults; COMMIT THIS
```

### Device State Machine (main.cpp)

The core loop runs every 100 ms:

```cpp
extern "C" void app_main() {
    // Initialize
    nvs_flash_init();           // NVS (config storage)
    camera_init();              // OV2640
    ultrasonic_init();          // HC-SR04
    mqtt_client_start();        // Connect to IoT Core
    
    enum class DeviceState { IDLE, ARMED, DETECTED, ERROR };
    static DeviceState g_state = DeviceState::IDLE;
    
    while (true) {
        float distance_cm = ultrasonic_measure_cm();
        
        switch (g_state) {
            case DeviceState::IDLE:
                if (distance_cm < CONFIG_ULTRASONIC_TRIGGER_CM) {
                    g_state = DeviceState::ARMED;
                }
                break;
            
            case DeviceState::ARMED: {
                // TODO: Replace placeholder with real inference
                // float confidence = run_yolo_inference(camera_capture());
                float confidence = 0.0f;  // stub
                
                if (confidence >= CONFIG_DETECTION_THRESHOLD) {
                    mqtt_publish_alert(confidence, inferenceMs);
                    g_state = DeviceState::DETECTED;
                } else {
                    g_state = DeviceState::IDLE;
                }
                break;
            }
            
            case DeviceState::DETECTED:
                vTaskDelay(pdMS_TO_TICKS(CONFIG_DETECTION_HOLD_MS));
                g_state = DeviceState::IDLE;
                break;
            
            case DeviceState::ERROR:
                ESP_LOGE(TAG, "Error state");
                vTaskDelay(pdMS_TO_TICKS(5000));
                break;
        }
        
        vTaskDelay(pdMS_TO_TICKS(100));
    }
}
```

**Key config macros** (set via `idf.py menuconfig`):
- `CONFIG_ULTRASONIC_TRIGGER_CM`: Distance threshold (default 30 cm)
- `CONFIG_DETECTION_THRESHOLD`: Confidence threshold (default 0.75)
- `CONFIG_DETECTION_HOLD_MS`: Debounce window (default 10000 ms)

### Camera (OV2640)

**Header:** `camera.h`
```cpp
esp_err_t camera_init();               // Init + allocate PSRAM
struct camera_fb_t* camera_capture();  // Get latest frame (JPEG)
void camera_return_fb(camera_fb_t* fb); // Release frame buffer
```

**Usage in main.cpp:**
```cpp
camera_init();  // Once at startup

// In ARMED state:
camera_fb_t* frame = camera_capture();
if (frame) {
    // Process frame (inference, save to S3, etc.)
    camera_return_fb(frame);  // Release buffer
}
```

**Output:** JPEG frame in PSRAM, ready for inference or upload.

### Ultrasonic (HC-SR04)

**Header:** `ultrasonic.h`
```cpp
esp_err_t ultrasonic_init();           // Init GPIO + timer
float ultrasonic_measure_cm();         // Measure distance (blocking)
```

**Usage:**
```cpp
ultrasonic_init();  // Once at startup

// In main loop:
float distance = ultrasonic_measure_cm();
if (distance < 30.0f) {  // cm
    // Proximity trigger
}
```

**Timing:** ~60 ms per measurement (HC-SR04 spec: requires 10 µs pulse + ~460 µs echo time).

### MQTT Client (X.509)

**Header:** `mqtt_client.h`
```cpp
esp_err_t mqtt_client_start();                        // Connect to broker
void mqtt_client_stop();
void mqtt_publish_alert(float confidence, uint32_t ms); // rescue/node/{id}/alert
void mqtt_publish_status(const char* state_str);     // rescue/node/{id}/status
```

**Certificate Setup:**
1. Generate device cert + key in AWS IoT Core console
2. Download `.pem.crt` (public), `.private.key` (private), `.ca.pem` (CA)
3. Place in `firmware/certs/` (gitignored; never commit)
4. Embedded in firmware binary during `idf.py build`

**Publish examples:**
```cpp
// On human detection
mqtt_publish_alert(0.87f, 142);  // confidence, inference_ms

// Heartbeat
mqtt_publish_status("IDLE");
```

**Topic format:** `rescue/node/{DEVICE_ID}/alert` (DEVICE_ID from menuconfig).

### Integration: Inference Placeholder

**Current main.cpp line 45:**
```cpp
// TODO: run ESP-DL inference on camera frame
float confidence = run_inference();
float confidence = 0.0f;  // Replace with real inference call
```

**After ML team delivers .espdl model:**
1. Copy model file to `firmware/main/`
2. Include ESP-DL headers
3. Load model from SPIFFS or PSRAM
4. Call inference on camera frame:
   ```cpp
   camera_fb_t* frame = camera_capture();
   float confidence = run_yolo_inference(frame->buf, frame->len);
   camera_return_fb(frame);
   
   if (confidence >= CONFIG_DETECTION_THRESHOLD) {
       mqtt_publish_alert(confidence, inference_ms);
   }
   ```

### GPIO Configuration

**From hardware/README.md** (update after soldering):

| Signal | GPIO | Notes |
|--------|------|-------|
| HC-SR04 TRIG | TBD | 3.3 V output |
| HC-SR04 ECHO | TBD | Level-shift from 5 V if needed |
| Status LED | TBD | Active-high (optional) |
| Camera (OV2640) | Kit default | I2C + DVP pins |

Edit `ultrasonic.h` with actual GPIO after confirmation:
```cpp
#define HC_SR04_TRIG_GPIO 8   // Adjust
#define HC_SR04_ECHO_GPIO 9   // Adjust
```

### Monitoring & Debugging

**Serial output:**
```bash
idf.py monitor
# Expected log:
# I (XXX) main: Rescue Node starting up
# I (XXX) camera: OV2640 initialized
# I (XXX) mqtt: Connected to MQTT broker
```

**Check MQTT messages in AWS IoT console:**
- Go to AWS IoT Core → Test → MQTT Test Client
- Subscribe to `rescue/node/+/alert`
- Trigger detection on device → see alert JSON appear

**Reset device:**
```bash
# If stuck, reset via monitor
idf.py monitor   # then press Ctrl+]
idf.py erase-flash   # Erase NVS
idf.py flash     # Reflash
```

---

## Embedded AI Specialist (models/)

**Responsibilities:** Export YOLO11 to ONNX, quantize to INT8, deliver `.espdl` to firmware.

### Prerequisites

- Python 3.10+
- Virtual environment
- Calibration images (50–100 photos of people)

### First-Time Setup

```bash
cd models

# Create venv
python -m venv .venv
source .venv/bin/activate  # Windows: .venv\Scripts\activate

# Install dependencies
pip install -r requirements.txt
```

### Workflow

```
yolo11n.pt  (Ultralytics)
    ↓ export_yolo.py
yolo11n.onnx
    ↓ quantize_int8.py (with calibration images)
yolo11n_int8.onnx
    ↓ esp-dl tools (manual)
yolo11n.espdl  → hand to Firmware Engineer
```

### Step 1: Export YOLO11 to ONNX

**Script:** `export_yolo.py`  
**Input:** `yolo11n.pt` (Ultralytics YOLO11-Nano)  
**Output:** `exported/yolo11n.onnx`

```bash
python export_yolo.py \
    --weights yolo11n.pt \
    --output ./exported \
    --imgsz 224
```

**What it does:**
- Loads pretrained YOLO11-Nano
- Exports to ONNX format
- Optimizes graph (simplify=True)
- Sets input size to 224×224 (matches device inference size)

**Output:**
```
Exported ONNX model → ./exported/yolo11n.onnx
```

### Step 2: Calibrate & Quantize to INT8

**Script:** `quantize_int8.py`  
**Input:** `yolo11n.onnx` + calibration images  
**Output:** `yolo11n_int8.onnx`

**Prepare calibration images:**
```bash
mkdir calibration_images

# Collect 50–100 representative photos:
# - Different lighting (indoor, outdoor, shadows)
# - Various poses (standing, crouching, side views)
# - Different distances (1m, 3m, 5m)
# - Save as JPEGs (640×480 or larger)

# Copy into calibration_images/
cp /path/to/your/photos/*.jpg calibration_images/
```

**Run quantization:**
```bash
python quantize_int8.py \
    --model ./exported/yolo11n.onnx \
    --calibration ./calibration_images \
    --output ./exported \
    --imgsz 224
```

**What it does:**
1. Reads first 100 JPEGs from `calibration_images/`
2. Resizes to 224×224
3. Normalizes (0–1 range)
4. Calibrates quantization scales per-channel
5. Quantizes weights to INT8 (QDQ format)
6. Outputs `yolo11n_int8.onnx`

**Output:**
```
INT8 quantized model → ./exported/yolo11n_int8.onnx
```

### Step 3: Convert to ESP-DL (.espdl)

This is a manual step using Espressif's esp-dl tools:

**Follow:** [esp-dl GitHub](https://github.com/espressif/esp-dl)

```bash
# Install esp-dl (one-time)
git clone https://github.com/espressif/esp-dl.git
cd esp-dl
pip install -e .

# Convert ONNX to .espdl
espnet export \
    --input ./exported/yolo11n_int8.onnx \
    --output ./exported/yolo11n.espdl
```

**Result:** `yolo11n.espdl` (binary model file, ~2 MB)

**Hand to Firmware Engineer:**
- Copy `yolo11n.espdl` to `firmware/main/`
- They integrate it into main.cpp inference loop

### Memory Budget

**ESP32-S3 resources:**
- PSRAM: 8 MB
- Heap: ~3.5 MB (after Wi-Fi/BLE)

**Allocation targets:**
| Component | Size | Notes |
|-----------|------|-------|
| Model weights (INT8) | ~2 MB | Load once into PSRAM |
| Camera frame buffer ×2 | ~200 KB each | PSRAM; for double-buffering |
| Inference scratch | ~512 KB | Temporary activations during inference |
| Heap reserve | ~512 KB | For NVS, MQTT, FreeRTOS tasks |

**Document actual usage after first successful inference run** in `models/memory_report.md`.

### Performance Targets

| Metric | Target |
|--------|--------|
| Inference FPS | > 7 FPS @ 224×224 |
| Latency per frame | < 150 ms |
| Model size (INT8) | < 2.5 MB |
| Confidence threshold | 0.75 (tunable in firmware menuconfig) |
| False positive rate | < 5% on test set |

### Validation Checklist

Before handing to firmware:
- [ ] `yolo11n_int8.onnx` quantization loss < 5% (test on sample images)
- [ ] `.espdl` file loads without errors in esp-dl test
- [ ] Model input size confirmed as 224×224
- [ ] Model output: confidence scores per class (person class is index 0)
- [ ] Inference latency < 150 ms (on ESP32-S3 @ 240 MHz)

### References

- Ultralytics YOLO11: https://docs.ultralytics.com/models/yolo11/
- ONNX Runtime Quantization: https://onnxruntime.ai/docs/performance/quantization/
- Espressif ESP-DL: https://github.com/espressif/esp-dl

---

## Systems Lead / QA (hardware/ + integration)

**Responsibilities:** Hardware procurement, GPIO verification, integration testing, latency measurement.

### Hardware Setup

**Week 1: Order & Unbox**

1. **Order:**
   - ESP32-S3-WROOM-1-N16R8 (CAM kit): ~$20 from TuHu / Linh Kiện 3M
   - HC-SR04 ultrasonic sensor: ~1K VND
   - USB power bank (5V 2A): ~100K VND
   - Order 2 kits as spares (ESD risk)

2. **Unbox & confirm:**
   - ESP32-S3-CAM board (includes OV2640 camera)
   - USB-C cable
   - Documentation / GPIO map

3. **Update hardware/README.md** with actual GPIO assignments after hardware arrives.

### GPIO Configuration

**From hardware/README.md:**

| Signal | GPIO | Status |
|--------|------|--------|
| HC-SR04 TRIG | TBD | Confirm on board schematic |
| HC-SR04 ECHO | TBD | Level-shift from 5V if needed |
| Status LED | TBD | Active-high (optional) |

**After soldering:**
1. Test each pin with multimeter
2. Update hardware/README.md
3. Notify Firmware Engineer to update `ultrasonic.h`

### Integration Testing

**Week 3: Full system test**

**Prerequisites:**
- [ ] Infra deployed (Cloud Architect)
- [ ] Firmware built & flashed (Firmware Engineer)
- [ ] Web dashboard running (Web Dev)
- [ ] Models exported & integrated (ML Specialist)
- [ ] Device certs installed (Firmware Engineer)

**Test script** (create `docs/integration-test.md`):

```bash
#!/bin/bash
# Integration test script

echo "1. Checking device connectivity..."
idf.py monitor | grep "MQTT Connected"

echo "2. Triggering proximity (bring hand near ultrasonic)..."
# Watch logs for: "Proximity detected, arming camera"

echo "3. Observing dashboard alert..."
# Open dashboard in browser: http://localhost:5173
# Check for red "DETECTED" state + alert card

echo "4. Measuring latency..."
# Device publish timestamp: check serial
# Dashboard receive timestamp: check browser console
# Calculate delta: publish → detect → UI should be < 2s

echo "5. Repeating 10 times..."
for i in {1..10}; do
  echo "Test $i..."
  # Repeat triggers, measure latency
done
```

**Expected results:**
- Alert appears in dashboard within 2 seconds of device publish
- No crash logs in device serial output
- No MQTT disconnects
- Memory usage stable

### Latency Measurement

**Setup:**
1. Synchronize device + laptop clocks (via NTP)
2. Add timestamp to MQTT alert (already in contract)
3. Log dashboard receipt timestamp in browser console

**Script** (in `Dashboard.tsx`):
```typescript
ws.onmessage = (event) => {
  const rxTime = Date.now();
  const alert: Alert = JSON.parse(event.data);
  const txTime = new Date(alert.timestamp).getTime();
  const latency = rxTime - txTime;
  
  console.log(`Latency: ${latency} ms`);
  // Target: < 2000 ms
};
```

**Measure 20 alerts, calculate mean + std dev:**
```python
import statistics
latencies = [...]  # ms
print(f"Mean: {statistics.mean(latencies)} ms")
print(f"Std dev: {statistics.stdev(latencies)} ms")
print(f"Max: {max(latencies)} ms")
```

### Stress Testing

**Test with 100 alerts/minute:**
1. Script firmware to rapid-fire alerts (no debounce)
2. Monitor:
   - Dashboard doesn't crash or freeze
   - Lambda doesn't timeout
   - Kinesis write throughput
   - SQS queue doesn't back up
3. Document results in `docs/stress-test-report.md`

### Documentation

Create in `docs/`:
- `integration-test.md`: Test script + checklist
- `hardware-bringup.md`: GPIO soldering steps + multimeter test
- `latency-report.md`: Latency measurements (mean, std dev, max)
- `stress-test-report.md`: 100 alerts/min results

---

## Cross-Cutting: Documentation & Contracts

### MQTT Contract (mqtt-contract.md)

**Freeze by end of Week 2.** Once frozen, no changes without team approval.

**Current status:** v1 - Initial contract

**Topics:**
- `rescue/node/{deviceId}/alert` (QoS=1, on detection)
- `rescue/node/{deviceId}/status` (QoS=0, heartbeat)

**Alert payload v1:**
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

### CDK Outputs (cdk-outputs.md)

**Populated by Cloud Architect after `cdk deploy --all`.** Distributed to all team members.

Contains:
- Cognito pool IDs (for web + firmware config)
- IoT endpoint (for firmware MQTT)
- API URLs (for web + firmware)
- S3 bucket names

**Format:** Simple markdown table; easily copy-pasteable.

---

## Weekly Sync Checklist

| Week | Infra | Firmware | ML | Web | QA |
|------|-------|----------|----|----|-----|
| **1** | Deploy 6 stacks | Order HW | Download yolo11n | Setup Vite | Unbox + identify spare |
| **2** | Populate cdk-outputs | Menu config | Export → ONNX | Cognito form | GPIO soldering |
| **3** | Lambda stubs | Camera + MQTT | Quantize INT8 | WS + atoms | Integration test |
| **4** | DynamoDB (future) | Inference loop | Tune threshold | AlertDisplay | Latency measure |
| **5** | S3 snapshot URL | Full state machine | Optimize memory | Full dashboard | Stress test |

---

## Emergency Troubleshooting

### Device won't connect to MQTT

```bash
# Check credentials
idf.py menuconfig  # Verify Wi-Fi SSID/password/MQTT endpoint

# Check certs
ls firmware/certs/
# Should contain: .pem.crt, .private.key, .ca.pem

# Monitor device
idf.py monitor | grep -i mqtt
# Look for: "MQTT Connected" or error message
```

### Dashboard shows "No alerts yet" but device is publishing

```bash
# Check IoT Core rule
# AWS IoT Core → Act → Rules → rescue-node-alerts-*
# Verify rule status is "ACTIVE"

# Check CloudWatch logs for Lambda
# CloudWatch → Logs → /aws/lambda/rescue-node-alert-processor-*
# Look for errors in function invocation
```

### Web dashboard won't load

```bash
# Check env vars
cat web/.env.local
# Must have: VITE_USER_POOL_ID, VITE_API_URL, VITE_WS_URL

# Check Cognito pool exists
aws cognito-idp describe-user-pool --user-pool-id <POOL_ID>
```

### API returns 401 Unauthorized

```bash
# JWT token may have expired (1 hour)
# Login again in dashboard

# Or check token in browser
# Open DevTools → Network → Headers → Authorization: Bearer ...
```
