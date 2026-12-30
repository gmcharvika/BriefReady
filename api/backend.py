"""Shared offline-by-default Vercel and Render entry point."""
import hashlib
import os
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))
for name in ("OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS", "MKL_NUM_THREADS"):
    os.environ[name] = "1"

from briefready.api.app import create_app

app = create_app(hosted=True)
with app.state.settings.model_path.open("rb") as model:
    if hashlib.file_digest(model, "sha256").hexdigest() != (
        "3fc6990b96be880e972489683e49212ca19c70abcf54045d79fa1a840b76f4fc"
    ):
        raise RuntimeError("Unexpected model checksum")
app.state.classifier.load()

if os.getenv("SERVE_FRONTEND") == "1":
    from fastapi.staticfiles import StaticFiles

    app.mount("/", StaticFiles(directory=ROOT / "frontend/dist", html=True))
