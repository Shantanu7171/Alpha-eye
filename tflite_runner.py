"""
Real TFLite Model Execution Worker for Node.js Integration Testing.
Loads actual on-device .tflite files using TensorFlow Lite interpreter
and communicates over stdio with Node.js.
"""

import sys
import os
import json
import numpy as np

# Suppress TF C++ logs and warnings
os.environ["TF_CPP_MIN_LOG_LEVEL"] = "3"
os.environ["TF_ENABLE_ONEDNN_OPTS"] = "0"

try:
    import tensorflow as tf
except ImportError:
    sys.stderr.write("TensorFlow not installed in Python environment.\n")
    sys.exit(1)

def main():
    interpreters = {}

    for raw_line in sys.stdin:
        line = raw_line.strip()
        if not line:
            continue
        try:
            req = json.loads(line)
            action = req.get("action")

            if action == "load":
                model_path = req["modelPath"]
                norm_path = os.path.normpath(model_path)
                if not os.path.isfile(norm_path):
                    sys.stdout.write(json.dumps({
                        "status": "error",
                        "error": f"Model binary not found at path: {norm_path}"
                    }) + "\n")
                    sys.stdout.flush()
                    continue

                interp = tf.lite.Interpreter(model_path=norm_path)
                interp.allocate_tensors()
                interpreters[norm_path] = interp
                sys.stdout.write(json.dumps({
                    "status": "ok",
                    "modelPath": norm_path,
                    "inputShape": interp.get_input_details()[0]["shape"].tolist(),
                    "outputShape": interp.get_output_details()[0]["shape"].tolist()
                }) + "\n")
                sys.stdout.flush()

            elif action == "predict":
                model_path = os.path.normpath(req["modelPath"])
                if model_path not in interpreters:
                    sys.stdout.write(json.dumps({
                        "status": "error",
                        "error": f"Model not loaded: {model_path}"
                    }) + "\n")
                    sys.stdout.flush()
                    continue

                interp = interpreters[model_path]
                in_details = interp.get_input_details()
                out_details = interp.get_output_details()

                input_data = np.array(req["input"], dtype=np.float32).reshape(in_details[0]["shape"])
                interp.set_tensor(in_details[0]["index"], input_data)
                interp.invoke()

                output_tensor = interp.get_tensor(out_details[0]["index"])
                sys.stdout.write(json.dumps({
                    "status": "ok",
                    "output": output_tensor.tolist()
                }) + "\n")
                sys.stdout.flush()

            elif action == "unload":
                model_path = os.path.normpath(req.get("modelPath", ""))
                if model_path in interpreters:
                    del interpreters[model_path]
                sys.stdout.write(json.dumps({"status": "ok"}) + "\n")
                sys.stdout.flush()

            elif action == "exit":
                interpreters.clear()
                sys.stdout.write(json.dumps({"status": "ok"}) + "\n")
                sys.stdout.flush()
                break

        except Exception as e:
            sys.stdout.write(json.dumps({"status": "error", "error": str(e)}) + "\n")
            sys.stdout.flush()

if __name__ == "__main__":
    main()
