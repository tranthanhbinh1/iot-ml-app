"""
Export YOLO11 model to ONNX for downstream ESP-DL quantization.

Usage:
    python export_yolo.py --weights yolo11n.pt --output ./exported --imgsz 224
"""

import argparse
from pathlib import Path

from ultralytics import YOLO


def parse_args() -> argparse.Namespace:
    p = argparse.ArgumentParser(description="Export YOLO11 to ONNX")
    p.add_argument("--weights", default="yolo11n.pt", help="YOLO11 .pt weights file")
    p.add_argument("--output", default="./exported", help="Output directory")
    p.add_argument("--imgsz", type=int, default=224, help="Input image size (square)")
    p.add_argument("--opset", type=int, default=11, help="ONNX opset version")
    return p.parse_args()


def export(args: argparse.Namespace) -> Path:
    output_dir = Path(args.output)
    output_dir.mkdir(parents=True, exist_ok=True)

    model = YOLO(args.weights)
    export_path = model.export(
        format="onnx",
        imgsz=args.imgsz,
        opset=args.opset,
        simplify=True,
        dynamic=False,
    )

    onnx_file = Path(export_path)
    dest = output_dir / onnx_file.name
    onnx_file.rename(dest)
    print(f"Exported ONNX model → {dest}")
    return dest


if __name__ == "__main__":
    export(parse_args())
