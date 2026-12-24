"""Apply the Android lifecycle fix in a private build directory, never in Cargo's registry."""
import hashlib
import json
import os
import shutil
import subprocess
import tempfile
from pathlib import Path

here = Path(__file__).resolve().parent
patch = here / 'winit-lifecycle.patch'
metadata = json.loads(subprocess.check_output([
    'cargo', 'metadata', '--locked', '--format-version', '1',
    '--filter-platform', 'aarch64-linux-android',
], cwd=here.parent))
crate, = [p for p in metadata['packages'] if p['name'] == 'winit']
if crate['version'] != '0.30.13':
    raise SystemExit('Review the Android lifecycle patch for the new winit version.')
source = Path(crate['manifest_path']).parent
target = Path(os.environ['CARGO_TARGET_DIR'])
suffix = hashlib.sha256(patch.read_bytes()).hexdigest()[:12]
destination = target / f'winit-{crate["version"]}-{suffix}'
if not destination.exists():
    with tempfile.TemporaryDirectory(dir=target) as temp:
        stage = Path(temp) / 'winit'
        shutil.copytree(source, stage)
        subprocess.run(['patch', '-s', '-p1', '--fuzz=0', '-i', str(patch)], cwd=stage, check=True, stdout=subprocess.DEVNULL)
        if not destination.exists():
            stage.rename(destination)
print('paths = [' + json.dumps(str(destination), ensure_ascii=False) + ']')
