import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
POLICY = ROOT / "policy.yaml"
sys.path.insert(0, str(ROOT))
os.environ.setdefault("KAVACH_OFFLINE", "1")   # tests never call a model
