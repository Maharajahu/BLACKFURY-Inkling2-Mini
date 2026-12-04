from pathlib import Path
import json
from huggingface_hub import snapshot_download
from serve import model_directory

root = Path(__file__).resolve().parent
p = json.loads((root / 'profile.json').read_bytes())
target = model_directory(p)
snapshot_download(p['checkpoint'], revision=p['revision'], local_dir=target)
snapshot_download(p['drafter_repo'], revision=p['drafter_revision'], local_dir=root / p['drafter'],
                  allow_patterns=['config.json','model.safetensors','README.md'])
