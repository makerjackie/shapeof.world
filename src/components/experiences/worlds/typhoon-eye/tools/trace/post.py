"""Filter a traced cloud radiance buffer and prepare it for sRGB WebP packing."""

import ctypes as C
import json
import os
from pathlib import Path
import sys

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter


OIDN = os.environ.get(
    "OIDN_LIB",
    "/Applications/Blender.app/Contents/Resources/lib/libOpenImageDenoise.dylib",
)
LUMA = np.array([0.2126, 0.7152, 0.0722], np.float32)


def denoise(image, normals=None):
    """Use normals where the field has a sharp rim. Keep Python arrays alive until release."""
    h, w = image.shape[:2]
    oidn = C.CDLL(OIDN)
    for key in ("oidnNewDevice", "oidnNewFilter", "oidnNewSharedBuffer"):
        getattr(oidn, key).restype = C.c_void_p
    device = C.c_void_p(oidn.oidnNewDevice(C.c_int(0)))
    oidn.oidnCommitDevice(device)
    result = np.zeros((h, w, 3), np.float32)

    def run(channels, output, hdr=False, clean=False):
        filt = C.c_void_p(oidn.oidnNewFilter(device, b"RT"))
        buffers = []
        try:
            for name, array in [*channels, (b"output", output)]:
                buf = C.c_void_p(oidn.oidnNewSharedBuffer(
                    device, array.ctypes.data_as(C.c_void_p), C.c_size_t(array.nbytes)
                ))
                buffers.append(buf)
                oidn.oidnSetFilterImage(
                    filt, name, buf, C.c_int(3), C.c_size_t(w), C.c_size_t(h),
                    C.c_size_t(0), C.c_size_t(0), C.c_size_t(0),
                )
            if hdr:
                oidn.oidnSetFilterBool(filt, b"hdr", C.c_bool(True))
            if clean:
                oidn.oidnSetFilterBool(filt, b"cleanAux", C.c_bool(True))
            oidn.oidnSetFilterInt(filt, b"maxMemoryMB", C.c_int(2000))
            oidn.oidnCommitFilter(filt)
            oidn.oidnExecuteFilter(filt)
            message = C.c_char_p()
            err = oidn.oidnGetDeviceError(device, C.byref(message))
            if err:
                raise RuntimeError(("oidn", err, message.value))
        finally:
            oidn.oidnReleaseFilter(filt)
            for buf in buffers:
                oidn.oidnReleaseBuffer(buf)

    try:
        rgb = np.ascontiguousarray(image[..., :3], np.float32)
        if normals is None:
            run([(b"color", rgb)], result, hdr=True)
        else:
            normals = np.ascontiguousarray(normals, np.float32)
            filtered = np.zeros_like(normals)
            run([(b"normal", normals)], filtered)
            albedo = np.ones_like(normals)
            albedo *= (0.25 + 0.75 * np.clip(np.linalg.norm(filtered, axis=-1), 0, 1))[..., None]
            run([(b"color", rgb), (b"albedo", albedo), (b"normal", filtered)], result, hdr=True, clean=True)
        return result
    finally:
        oidn.oidnReleaseDevice(device)


def tone(x, exposure, saturation):
    """Blend per-channel and luminance response to keep the colour of bright clouds."""
    def curve(v):
        return np.clip((v * (2.51 * v + 0.03)) / (v * (2.43 * v + 0.59) + 0.14), 0, 1)

    x = np.maximum(x * exposure, 0)
    luminance = x @ LUMA
    hue = x * (curve(luminance) / np.maximum(luminance, 1e-6))[..., None]
    c = 0.65 * curve(x) + 0.35 * np.clip(hue, 0, 1)
    grey = (c @ LUMA)[..., None]
    c = np.clip(grey + (c - grey) * saturation, 0, 1)
    return np.where(c < 0.0031308, 12.92 * c, 1.055 * np.power(np.maximum(c, 1e-9), 1 / 2.4) - 0.055)


def local(x, amount, base, scale):
    """A guided filter in log luminance separates broad shade from local detail."""
    y = np.log(np.maximum(x @ LUMA, 1e-3))
    mean = gaussian_filter(y, scale)
    variance = gaussian_filter(y * y, scale) - mean * mean
    a = variance / (variance + 0.06)
    b = mean * (1 - a)
    broad = gaussian_filter(a, scale) * y + gaussian_filter(b, scale)
    detail = y - broad
    fine = y - gaussian_filter(y, scale / 9)
    adjusted = broad * base + detail * amount + 0.45 * (amount - 1) * fine + (1 - base) * np.log(0.45)
    return x * np.exp(adjusted - y)[..., None]


def process(job):
    w, h = int(job["w"]), int(job["h"])
    source = Path(job["out"])
    # Extend both sides across the meridian so filtering preserves the panorama seam.
    pad = w // 32 if job.get("pano") and "win" not in job else 0

    def load(path, channels):
        src = np.fromfile(path, np.float32).reshape(h, w, channels)
        return np.concatenate([src[:, -pad:], src, src[:, :pad]], 1) if pad else src

    raw = load(source, 4)
    normal_file = source.with_suffix(".nrm")
    normals = load(normal_file, 3) if normal_file.exists() and job.get("aux", 1) else None
    light = denoise(raw, normals) if job.get("dn", 1) else raw[..., :3]
    del normals
    grain = job.get("grain", 0.18)
    light = light * (1 - grain) + np.minimum(raw[..., :3], light * 1.6 + 0.02) * grain
    gain = job.get("skyGain", 1)
    if gain != 1:
        light *= gain + (1 - gain) * np.clip(raw[..., 3:] * 11, 0, 1)
    del raw
    light *= np.array(job.get("wb", [0.93, 1.0, 1.10]), np.float32)
    light = local(light, job.get("loc", 1.6), job.get("base", 1.12), w / job.get("locs", 28))
    if pad:
        light = light[:, pad:-pad]
    rgb = tone(light, job.get("ev", 0.62), job.get("sat", 1.12))
    rgb += np.random.default_rng(1).normal(0, job.get("dither", 0.0035), rgb.shape).astype(np.float32)
    image = Image.fromarray((np.clip(rgb, 0, 1) * 255 + 0.5).astype(np.uint8))
    path = Path(job["jpg"])
    image.save(path, quality=job.get("q", 93))
    image.save(path.with_suffix(".png"), compress_level=1)
    print("cloud p5/p50/p95", np.percentile(light[..., 1], [5, 50, 95]))


if __name__ == "__main__":
    process(json.loads(Path(sys.argv[1]).read_text()))
