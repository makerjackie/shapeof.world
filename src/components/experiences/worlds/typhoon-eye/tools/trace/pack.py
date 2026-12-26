"""Pack light maps and the inverse-distance buffer for plates.ts, writing to ../plates/."""

import json
from pathlib import Path
import sys

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates


def distances(job, limit):
    """Resample inverse distance in log space. The panorama wraps, the section clamps."""
    w, h = int(job["w"]), int(job["h"])
    raw = np.memmap(job["out"], np.float32, "r", shape=(h, w, 4))[..., 3]
    factor = max(1, w // 1024)
    rows, cols = h // factor, w // factor
    blocks = raw[: rows * factor, : cols * factor].reshape(rows, factor, cols, factor)
    depth = np.maximum(blocks.mean((1, 3)), 1 / limit)
    pano = job.get("pano", False) and "win" not in job
    depth = np.exp(gaussian_filter(np.log(depth), 1.3, mode=("nearest", "wrap" if pano else "nearest")))
    gy = (np.arange(129) / 128 * rows - 0.5).clip(0, rows - 1)
    gx = np.arange(257) / 256 * cols - 0.5
    y, x = np.meshgrid(gy, gx % cols if pano else gx.clip(0, cols - 1), indexing="ij")
    return 1 / map_coordinates(depth, [y, x], order=1, mode="grid-wrap" if pano else "nearest")


def pack(job, name, limit):
    w, h = int(job["w"]), int(job["h"])
    directory = Path("../plates")
    directory.mkdir(exist_ok=True)
    preview = Path(job["jpg"])
    source = preview.with_suffix(".png")
    medium = min(4096, w // 2 if w > 4096 else w * 3 // 4)
    with Image.open(source if source.exists() else preview) as image:
        if image.size != (w, h):
            raise ValueError(f"{name}: image dimensions do not match the depth buffer")
        rgb = image.convert("RGB")
        rgb.save(directory / f"{name}.webp", quality=job.get("wq", 84), method=5)
        for tag, width, quality in [("m", medium, 80), ("s", min(1536, w), 66)]:
            resized = rgb.resize((width, width * h // w), Image.Resampling.LANCZOS)
            resized.save(directory / f"{name}-{tag}.webp", quality=quality, method=5)
    km = distances(job, limit)
    if not np.all(np.isfinite(km) & (km > 0)):
        raise ValueError(f"{name}: invalid depth")
    # The vertex grid in plates.ts uses a 16-bit log code from 0.1 to 6,500 km.
    q = np.log(km / 0.1) / np.log(65000.0) * 65535
    (q.clip(0, 65535) + 0.5).astype("<u2").tofile(directory / f"{name}.bin")
    sizes = {p.name: p.stat().st_size for p in sorted(directory.glob(name + "*"))}
    print(name, "km", km.min().round(2), np.median(km).round(2), km.max().round(2), sizes)


if __name__ == "__main__":
    conf = json.loads(Path(sys.argv[1]).read_text())
    pack(conf, sys.argv[2], float(sys.argv[3]) if len(sys.argv) > 3 else 30.0)
