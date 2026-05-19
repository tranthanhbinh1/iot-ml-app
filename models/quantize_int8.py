"""
INT8 post-training quantization of an ONNX model using ONNX Runtime.

The quantized model is then ready for conversion to ESP-DL .espdl format
using Espressif's esp-dl tools (https://github.com/espressif/esp-dl).

Usage:
    python quantize_int8.py --model ./exported/yolo11n.onnx \
                            --calibration ./calibration_images \
                            --output ./exported
"""

import argparse
from pathlib import Path

import numpy as np
from onnxruntime.quantization import (
    CalibrationDataReader,
    QuantFormat,
    QuantType,
    quantize_static,
)
from PIL import Image


class ImageCalibrationReader(CalibrationDataReader):
    def __init__(self, image_dir: Path, input_name: str, imgsz: int, n_samples: int = 100):
        self._images = sorted(image_dir.glob("*.jpg"))[:n_samples]
        self._input_name = input_name
        self._imgsz = imgsz
        self._idx = 0

    def get_next(self):
        if self._idx >= len(self._images):
            return None
        img = Image.open(self._images[self._idx]).resize((self._imgsz, self._imgsz))
        arr = np.array(img, dtype=np.float32) / 255.0
        arr = arr.transpose(2, 0, 1)[np.newaxis]  # HWC → NCHW
        self._idx += 1
        return {self._input_name: arr}


def parse_args() -> argparse.Namespace:
    p = argparse.ArgumentParser(description="INT8 quantize ONNX model")
    p.add_argument("--model", required=True, help="Input ONNX model path")
    p.add_argument("--calibration", required=True, help="Directory of calibration JPEGs")
    p.add_argument("--output", default="./exported", help="Output directory")
    p.add_argument("--imgsz", type=int, default=224, help="Input image size")
    p.add_argument("--input-name", default="images", help="Model input tensor name")
    return p.parse_args()


def quantize(args: argparse.Namespace) -> Path:
    model_path = Path(args.model)
    output_dir = Path(args.output)
    output_dir.mkdir(parents=True, exist_ok=True)

    output_path = output_dir / model_path.stem.replace(".onnx", "_int8.onnx")

    calibration_reader = ImageCalibrationReader(
        image_dir=Path(args.calibration),
        input_name=args.input_name,
        imgsz=args.imgsz,
    )

    quantize_static(
        model_input=str(model_path),
        model_output=str(output_path),
        calibration_data_reader=calibration_reader,
        quant_format=QuantFormat.QDQ,
        per_channel=True,
        weight_type=QuantType.QInt8,
    )

    print(f"INT8 quantized model → {output_path}")
    return output_path


if __name__ == "__main__":
    quantize(parse_args())
