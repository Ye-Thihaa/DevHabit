"""Regenerate the repository QR locally: python scripts/generate_repo_qr.py.

Requires the Python 'qrcode' package. No image service or network request is used.
The URL is read from the landing page's editable copy.ts.
"""

from pathlib import Path
import re

import qrcode
from qrcode.image.svg import SvgPathFillImage

root = Path(__file__).resolve().parents[1]
copy = (root / "src/components/landing/copy.ts").read_text(encoding="utf-8")
match = re.search(r'repoUrl:\s*"([^"]+)"', copy)
if match is None:
    raise ValueError("No repoUrl found in copy.ts")
qr = qrcode.QRCode(error_correction=qrcode.constants.ERROR_CORRECT_M, box_size=10, border=4)
qr.add_data(match.group(1))
qr.make(fit=True)
output = root / "public/devhabit-repo-qr.svg"
qr.make_image(image_factory=SvgPathFillImage).save(output)
print(f"Generated {output.name} for {match.group(1)}")
