# Models — Embedded AI Pipeline

Exports YOLO11 to ONNX, quantizes to INT8, and produces an `.espdl` model
for on-device inference via the ESP-DL library on ESP32-S3.

## Workflow

```
yolo11n.pt  →  export_yolo.py  →  yolo11n.onnx
                                        ↓
                              quantize_int8.py  →  yolo11n_int8.onnx
                                        ↓
                              esp-dl tools  →  yolo11n.espdl  (hand to firmware)
```

## Setup

```bash
python -m venv .venv
source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
```

## Export to ONNX

```bash
python export_yolo.py --weights yolo11n.pt --output ./exported --imgsz 224
```

## INT8 Quantization

Collect 50–100 representative calibration images (people in various positions/lighting):

```bash
mkdir calibration_images
# copy JPEGs into calibration_images/

python quantize_int8.py \
    --model ./exported/yolo11n.onnx \
    --calibration ./calibration_images \
    --output ./exported
```

## ESP-DL Conversion

Follow [Espressif esp-dl docs](https://github.com/espressif/esp-dl) to convert
`yolo11n_int8.onnx` to `.espdl`. Then copy the output into `firmware/main/`.

## Memory Budget

| Item | Estimated size |
|------|----------------|
| Model weights (INT8) | ~2 MB (PSRAM) |
| Camera frame buffer ×2 | ~200 KB each (PSRAM) |
| Heap reserve | ~512 KB |

Document actual usage in `memory_report.md` after first successful inference run.

## Target Metrics

| Metric | Target |
|--------|--------|
| Inference FPS | > 7 FPS |
| Confidence threshold | 0.75 (tunable) |
| False positive rate | < 5% on lab test set |
