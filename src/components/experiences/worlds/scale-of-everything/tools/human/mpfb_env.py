"""Shared helpers for the human-lane Blender scripts (run on the M4 with MPFB 2.0.18).

Environment: BLENDER_USER_RESOURCES points at an isolated Blender user folder in which the
MPFB extension and the MakeHuman CC0 asset packs are installed (see tools/human/README.md).
"""
import os
import sys

import bpy

MPFB = "bl_ext.user_default.mpfb"


def services():
    mod = __import__(MPFB + ".services", fromlist=["*"])
    return mod


def data_dir():
    s = services()
    return s.LocationService.get_user_data()


def asset(*parts):
    p = os.path.join(data_dir(), *parts)
    if not os.path.exists(p):
        raise FileNotFoundError(p)
    return p


def args():
    """Arguments after `--` on the Blender command line, as a dict of key=value."""
    out = {}
    if "--" in sys.argv:
        for a in sys.argv[sys.argv.index("--") + 1:]:
            k, _, v = a.partition("=")
            out[k] = v
    return out


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
