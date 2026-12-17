"""Local TFLite Inference Server for EyeCare / Eye-Disease-Prediction.

Loads the unmodified TensorFlow Lite models from:
  <repo>/src/models/assets/
and runs the preprocessing and two-stage classification pipeline from Eye-disease-prediction:
  1. EXIF orientation, RGB quality check, center-square crop & sequential bilinear resize (64x64 -> 224x224, Float32 [0, 255])
  2. Binary disease classifier (threshold = 0.60 -> Healthy vs Diseased)
  3. Multiclass disease classifier (Cataract, Conjunctivitis, Uveitis, Eyelid Tumor)
"""

import base64
import email.parser
import email.policy
import io
import json
import os
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any, Dict, Optional, Tuple

import numpy as np
from PIL import Image, ImageOps

try:
    from ai_edge_litert.interpreter import Interpreter
except ImportError:
    import tensorflow as tf  # type: ignore

    Interpreter = tf.lite.Interpreter


REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
DEFAULT_MODEL_DIR = os.environ.get(
    "EYE_MODEL_DIR",
    os.path.join(REPO_ROOT, "src", "models", "assets"),
)
BINARY_MODEL_PATH = os.path.join(DEFAULT_MODEL_DIR, "disease_binary_classifier.tflite")
MULTICLASS_MODEL_PATH = os.path.join(DEFAULT_MODEL_DIR, "disease_multiclass_classifier.tflite")

BINARY_THRESHOLD = 0.60
MIN_IMAGE_DIMENSION = 32
MIN_IMAGE_VARIANCE = 0.5
DISEASE_CLASSES = ("Cataract", "Conjunctivitis", "Uveitis", "Eyelid Tumor")


class EyeModelRunner:
    """Thread-safe wrapper around the unmodified binary and multiclass TFLite models."""

    def __init__(self, binary_path: str, multiclass_path: str) -> None:
        if not os.path.isfile(binary_path):
            raise FileNotFoundError(f"Binary model not found: {binary_path}")
        if not os.path.isfile(multiclass_path):
            raise FileNotFoundError(f"Multiclass model not found: {multiclass_path}")

        self._lock = threading.Lock()
        self._binary_interp = Interpreter(model_path=binary_path)
        self._binary_interp.allocate_tensors()
        self._binary_in = self._binary_interp.get_input_details()[0]["index"]
        self._binary_out = self._binary_interp.get_output_details()[0]["index"]

        self._multi_interp = Interpreter(model_path=multiclass_path)
        self._multi_interp.allocate_tensors()
        self._multi_in = self._multi_interp.get_input_details()[0]["index"]
        self._multi_out = self._multi_interp.get_output_details()[0]["index"]

    def _decode_and_validate(self, raw_bytes: bytes) -> Image.Image:
        """Decodes image bytes, applies EXIF orientation, and runs quality checks."""
        try:
            opened = Image.open(io.BytesIO(raw_bytes))
            img = ImageOps.exif_transpose(opened).convert("RGB")
        except Exception as exc:
            raise ValueError(f"Unable to decode image: {exc}") from exc

        width, height = img.size
        if width < MIN_IMAGE_DIMENSION or height < MIN_IMAGE_DIMENSION:
            raise ValueError(
                f"Image resolution too low ({width}x{height}). Minimum required is {MIN_IMAGE_DIMENSION}x{MIN_IMAGE_DIMENSION}px."
            )

        rgb_arr = np.asarray(img, dtype=np.float32)
        pixel_range = float(rgb_arr.max() - rgb_arr.min())
        if pixel_range == 0.0:
            raise ValueError("Unusable image: completely blank or solid color.")

        variance = float(np.var(rgb_arr))
        if variance < MIN_IMAGE_VARIANCE:
            raise ValueError("Insufficient contrast or detail to perform analysis.")

        return img

    def _preprocess(self, img: Image.Image) -> np.ndarray:
        """Matches Eye-disease-prediction/src/preprocessing (center-square, 64x64 -> 224x224 bilinear, Float32 [0, 255])."""
        width, height = img.size
        if width != height:
            side = min(width, height)
            left = (width - side) // 2
            top = (height - side) // 2
            img = img.crop((left, top, left + side, top + side))

        img_64 = img.resize((64, 64), Image.BILINEAR)
        img_224 = img_64.resize((224, 224), Image.BILINEAR)
        return np.asarray(img_224, dtype=np.float32)[None, ...]

    def _invoke_binary(self, tensor: np.ndarray) -> float:
        self._binary_interp.set_tensor(self._binary_in, tensor)
        self._binary_interp.invoke()
        return float(self._binary_interp.get_tensor(self._binary_out)[0][0])

    def _invoke_multiclass(self, tensor: np.ndarray) -> np.ndarray:
        self._multi_interp.set_tensor(self._multi_in, tensor)
        self._multi_interp.invoke()
        return np.asarray(
            self._multi_interp.get_tensor(self._multi_out)[0],
            dtype=np.float64,
        )

    def predict(self, raw_bytes: bytes) -> Dict[str, Any]:
        """Runs the exact two-stage TFLite classification pipeline from Eye-disease-prediction."""
        img = self._decode_and_validate(raw_bytes)
        tensor = self._preprocess(img)

        with self._lock:
            raw_binary = self._invoke_binary(tensor)
            disease_prob = max(0.0, min(1.0, raw_binary))
            has_disease = disease_prob >= BINARY_THRESHOLD
            binary_conf = disease_prob if has_disease else (1.0 - disease_prob)

            if not has_disease:
                print(
                    f"[ModelServer] Predict {img.size[0]}x{img.size[1]} -> Healthy "
                    f"(diseaseProb={disease_prob:.4f}, conf={binary_conf:.4f})",
                    flush=True,
                )
                return {
                    "status": "COMPLETED_NO_DISEASE",
                    "hasDisease": False,
                    "predictedClass": "Healthy",
                    "confidence": round(binary_conf, 4),
                    "binaryConfidence": round(binary_conf, 4),
                    "diseaseProbability": round(disease_prob, 4),
                    "multiConfidence": None,
                    "probabilities": None,
                    "classes": ["Healthy", *DISEASE_CLASSES],
                }

            raw_probs = self._invoke_multiclass(tensor).tolist()

        probabilities = {
            label: round(float(prob), 4)
            for label, prob in zip(DISEASE_CLASSES, raw_probs)
        }
        best_idx = int(np.argmax(raw_probs))
        predicted_class = DISEASE_CLASSES[best_idx]
        multi_conf = float(raw_probs[best_idx])

        print(
            f"[ModelServer] Predict {img.size[0]}x{img.size[1]} -> {predicted_class} "
            f"(diseaseProb={disease_prob:.4f}, multiConf={multi_conf:.4f})",
            flush=True,
        )

        return {
            "status": "COMPLETED_DISEASE_DETECTED",
            "hasDisease": True,
            "predictedClass": predicted_class,
            "confidence": round(multi_conf, 4),
            "binaryConfidence": round(binary_conf, 4),
            "diseaseProbability": round(disease_prob, 4),
            "multiConfidence": round(multi_conf, 4),
            "probabilities": probabilities,
            "classes": ["Healthy", *DISEASE_CLASSES],
        }


MODEL_RUNNER: Optional[EyeModelRunner] = None


def _extract_image_bytes(content_type: str, body: bytes) -> Tuple[Optional[bytes], Optional[str]]:
    if "application/json" in content_type:
        try:
            payload = json.loads(body.decode("utf-8"))
        except Exception as exc:
            return None, f"Invalid JSON payload: {exc}"
        b64 = payload.get("imageBase64") or payload.get("image_base64") or ""
        if not isinstance(b64, str) or not b64.strip():
            return None, "Missing imageBase64 field."
        if "," in b64 and b64.strip().startswith("data:"):
            b64 = b64.split(",", 1)[1]
        try:
            return base64.b64decode(b64), None
        except Exception as exc:
            return None, f"Invalid base64 image data: {exc}"

    if "multipart/form-data" in content_type:
        raw_msg = b"Content-Type: " + content_type.encode("utf-8") + b"\r\n\r\n" + body
        msg = email.parser.BytesParser(policy=email.policy.default).parsebytes(raw_msg)
        if msg.is_multipart():
            for part in msg.iter_parts():
                name = part.get_param("name", header="content-disposition")
                if name in ("image", "file"):
                    data = part.get_payload(decode=True)
                    if data:
                        return data, None
        return None, "No image file found in multipart form-data."

    return None, f"Unsupported Content-Type: {content_type}"


class PredictRequestHandler(BaseHTTPRequestHandler):
    def _send_cors_headers(self) -> None:
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization")

    def _send_json(self, status_code: int, payload: Dict[str, Any]) -> None:
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status_code)
        self._send_cors_headers()
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self) -> None:
        self.send_response(204)
        self._send_cors_headers()
        self.end_headers()

    def do_GET(self) -> None:
        if self.path in ("/", "/health", "/api/health"):
            self._send_json(
                200,
                {
                    "status": "ok",
                    "binaryModel": "disease_binary_classifier.tflite",
                    "multiclassModel": "disease_multiclass_classifier.tflite",
                    "binaryThreshold": BINARY_THRESHOLD,
                    "classes": ["Healthy", *DISEASE_CLASSES],
                },
            )
            return
        self._send_json(404, {"error": "Not found"})

    def do_POST(self) -> None:
        if self.path not in ("/predict", "/api/predict"):
            self._send_json(404, {"error": "Not found"})
            return

        content_length = int(self.headers.get("Content-Length", "0"))
        if content_length <= 0:
            self._send_json(400, {"error": "Empty request body."})
            return

        body = self.rfile.read(content_length)
        content_type = self.headers.get("Content-Type", "")
        image_bytes, err = _extract_image_bytes(content_type, body)
        if err or image_bytes is None:
            self._send_json(400, {"error": err or "Invalid image payload."})
            return

        try:
            assert MODEL_RUNNER is not None
            result = MODEL_RUNNER.predict(image_bytes)
            self._send_json(200, result)
        except ValueError as exc:
            self._send_json(400, {"error": str(exc)})
        except Exception as exc:
            self._send_json(500, {"error": f"Model inference failed: {exc}"})

    def log_message(self, format: str, *args: Any) -> None:
        print(f"[ModelServer] {self.address_string()} - {format % args}", flush=True)


def main() -> None:
    global MODEL_RUNNER
    MODEL_RUNNER = EyeModelRunner(BINARY_MODEL_PATH, MULTICLASS_MODEL_PATH)
    host = os.environ.get("EYE_SERVER_HOST", "0.0.0.0")
    port = int(os.environ.get("EYE_SERVER_PORT", "8001"))
    server = ThreadingHTTPServer((host, port), PredictRequestHandler)
    print(f"[ModelServer] Loaded TFLite models from {DEFAULT_MODEL_DIR}", flush=True)
    print(f"[ModelServer] Listening on http://{host}:{port}", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
