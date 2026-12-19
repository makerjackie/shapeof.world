"""Rebuild the humanoid-robot world's G1 assets from unitree_rl_gym.

Upstream: https://github.com/unitreerobotics/unitree_rl_gym, BSD-3-Clause,
Copyright (c) 2016-2023 HangZhou YuShu TECHNOLOGY CO.,LTD. ("Unitree Robotics").
Pinned commit: 276801e46c5d433564f24658bac64f254b7d2d4b (2025-07-25).

Everything here is a mechanical conversion. No weight, mass, inertia, joint,
gain or limit is changed. Outputs, written to --out:

  g1_12dof.physics.xml   resources/robots/g1_description/g1_12dof.xml with every
                         mesh geom and mesh asset removed, plus six primitive
                         colliders (group 3) so a fallen robot rests on the floor.
                         While walking only the eight 5 mm foot spheres touch it.
  scene.physics.xml      resources/robots/g1_description/scene.xml reduced to the
                         floor plane (textures, light and visual settings removed;
                         they do not affect the dynamics).
  g1-visual.bin          gzip of [u32 header length][header JSON][mesh blobs]: every
                         visual mesh (group 1) except logo_link, decimated, with
                         positions quantised to uint16 over the mesh bounds and
                         uint16 triangle indices. Geom frames are the ones written
                         in the XML (read with MjSpec), not the compiled ones.
  g1-policy.bin          float32 little-endian weights of deploy/pre_train/g1/motion.pt
                         in PyTorch order: W_ih[256,47] W_hh[256,64] b_ih[256] b_hh[256]
                         W0[32,64] b0[32] W2[12,32] b2[12]; LSTM gate order i, f, g, o.
  policy-reference.json  outputs of the original TorchScript module (before any
                         conversion) for fixed observation sequences.
  sim-reference.json     native MuJoCo run of the deploy_mujoco.py loop on the physics
                         XML with the TorchScript policy, for the browser to match.
  manifest.json          input and output hashes and sizes, tool versions, checks.

Usage (Python 3.12, see requirements.txt):
  python -I export_g1_assets.py --upstream <unitree_rl_gym checkout> --out <assets dir>
"""

import argparse
import gzip
import hashlib
import json
import math
import os
import re
import struct
import subprocess
import sys

import fast_simplification
import mujoco
import numpy as np
import torch
import trimesh
import yaml

PINNED_COMMIT = "276801e46c5d433564f24658bac64f254b7d2d4b"
ROBOT_DIR = "resources/robots/g1_description"
POLICY = "deploy/pre_train/g1/motion.pt"
DEPLOY_CFG = "deploy/deploy_mujoco/configs/g1.yaml"
GAIT_PERIOD = 0.8  # hard-coded in deploy/deploy_mujoco/deploy_mujoco.py:105
LOGO_MESH = "logo_link"  # the maker's word mark on the chest: never exported

# Primitive colliders, added under the bodies named by each anchor. Sizes follow the
# link meshes roughly; they only matter once the robot is on the floor.
COLLIDERS = {
    'name="pelvis" pos="0 0 0.793">': [
        '<geom name="c_torso" type="box" size="0.07 0.11 0.17" pos="0 0 0.2" rgba="1 0 0 0.3" group="3"/>',
        '<geom name="c_head" type="sphere" size="0.075" pos="0.01 0 0.45" rgba="1 0 0 0.3" group="3"/>',
    ],
    'name="left_hip_yaw_link" pos="0.025001 0 -0.12412">': [
        '<geom name="c_lthigh" type="capsule" size="0.045" fromto="-0.01 0 -0.03 -0.07 0 -0.16" group="3"/>',
    ],
    'name="right_hip_yaw_link" pos="0.025001 0 -0.12412">': [
        '<geom name="c_rthigh" type="capsule" size="0.045" fromto="-0.01 0 -0.03 -0.07 0 -0.16" group="3"/>',
    ],
    'name="left_knee_link" pos="-0.078273 0.0021489 -0.17734" quat="0.996179 0 0.0873386 0">': [
        '<geom name="c_lshin" type="capsule" size="0.04" fromto="0 0 -0.06 0 0 -0.25" group="3"/>',
    ],
    'name="right_knee_link" pos="-0.078273 -0.0021489 -0.17734" quat="0.996179 0 0.0873386 0">': [
        '<geom name="c_rshin" type="capsule" size="0.04" fromto="0 0 -0.06 0 0 -0.25" group="3"/>',
    ],
}

PROVENANCE = (
    "<!-- Derived by Shape of the World from unitree_rl_gym commit {commit}, {src}.\n"
    "     BSD-3-Clause, Copyright (c) 2016-2023 HangZhou YuShu TECHNOLOGY CO.,LTD. (\"Unitree Robotics\").\n"
    "     {change}\n"
    "     Rebuilt by tools/export_g1_assets.py. Not an official Unitree file. -->\n"
)

torch.backends.mkldnn.enabled = False  # oneDNN fails on this LSTM on Apple silicon
jit_load = getattr(torch.jit, "load", None) or torch.jit._serialization.load


def sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def read(path: str) -> bytes:
    with open(path, "rb") as f:
        return f.read()


def write(path: str, data: bytes) -> dict:
    with open(path, "wb") as f:
        f.write(data)
    return {"file": os.path.basename(path), "bytes": len(data), "sha256": sha256(data)}


def f32(values) -> list:
    """Shortest decimal strings that round-trip through float32."""
    return [float(format(float(v), ".9g")) for v in np.asarray(values, np.float32).ravel()]


def physics_xml(src: str, commit: str) -> str:
    out = re.sub(r'\s*<geom[^>]*type="mesh"[^>]*/>', "", src)
    out = re.sub(r"\s*<mesh [^>]*/>", "", out)
    out = re.sub(r"\s*<asset>\s*</asset>", "", out)
    for anchor, geoms in COLLIDERS.items():
        assert out.count(anchor) == 1, anchor
        i = out.index(anchor) + len(anchor)
        prefix = out[: out.index(anchor)].rsplit("\n", 1)[1]
        indent = "\n" + " " * (len(prefix) - len(prefix.lstrip()) + 2)
        out = out[:i] + "".join(indent + g for g in geoms) + out[i:]
    head, rest = out.split("\n", 1)
    note = PROVENANCE.format(commit=commit, src=f"{ROBOT_DIR}/g1_12dof.xml",
                             change="Changes: mesh geoms and mesh assets removed; colliders c_* added (group 3).")
    return head + "\n" + note + rest


def physics_scene(commit: str) -> str:
    note = PROVENANCE.format(commit=commit, src=f"{ROBOT_DIR}/scene.xml",
                             change="Changes: reduced to the floor plane (textures, light and visual settings removed).")
    return (
        '<mujoco model="g1 scene">\n' + note +
        '  <include file="g1_12dof.physics.xml"/>\n'
        "  <worldbody>\n"
        '    <geom name="floor" size="0 0 0.05" type="plane"/>\n'
        "  </worldbody>\n"
        "</mujoco>\n"
    )


def gravity_orientation(q):
    qw, qx, qy, qz = q
    return np.array([2 * (-qz * qx + qw * qy), -2 * (qz * qy + qw * qx), 1 - 2 * (qw * qw + qz * qz)])


class DeployLoop:
    """deploy/deploy_mujoco/deploy_mujoco.py lines 64-122 without the viewer and the sleep."""

    def __init__(self, scene_path, cfg, policy_path):
        self.m = mujoco.MjModel.from_xml_path(scene_path)
        self.d = mujoco.MjData(self.m)
        self.m.opt.timestep = cfg["simulation_dt"]
        self.cfg = cfg
        self.net = jit_load(policy_path, map_location="cpu")
        self.net.hidden_state.zero_()
        self.net.cell_state.zero_()
        self.kps = np.array(cfg["kps"], np.float32)
        self.kds = np.array(cfg["kds"], np.float32)
        self.default = np.array(cfg["default_angles"], np.float32)
        self.action = np.zeros(cfg["num_actions"], np.float32)
        self.target = self.default.copy()
        self.obs = np.zeros(cfg["num_obs"], np.float32)
        self.cmd = np.array(cfg["cmd_init"], np.float32)
        self.counter = 0
        self.pelvis = mujoco.mj_name2id(self.m, mujoco.mjtObj.mjOBJ_BODY, "pelvis")
        self.push = None  # (start_step, n_steps, fx, fy)
        self.trace = []

    def step(self):
        c, d, na = self.cfg, self.d, self.cfg["num_actions"]
        d.xfrc_applied[self.pelvis, :] = 0
        if self.push and self.push[0] <= self.counter < self.push[0] + self.push[1]:
            d.xfrc_applied[self.pelvis, 0] = self.push[2]
            d.xfrc_applied[self.pelvis, 1] = self.push[3]
        d.ctrl[:] = (self.target - d.qpos[7:]) * self.kps + (0 - d.qvel[6:]) * self.kds
        mujoco.mj_step(self.m, d)
        self.counter += 1
        if self.counter % c["control_decimation"] == 0:
            qj = (d.qpos[7:] - self.default) * c["dof_pos_scale"]
            dqj = d.qvel[6:] * c["dof_vel_scale"]
            g = gravity_orientation(d.qpos[3:7])
            omega = d.qvel[3:6] * c["ang_vel_scale"]
            phase = self.counter * c["simulation_dt"] % GAIT_PERIOD / GAIT_PERIOD
            o = self.obs
            o[:3] = omega
            o[3:6] = g
            o[6:9] = self.cmd * np.array(c["cmd_scale"], np.float32)
            o[9:9 + na] = qj
            o[9 + na:9 + 2 * na] = dqj
            o[9 + 2 * na:9 + 3 * na] = self.action
            o[9 + 3 * na:9 + 3 * na + 2] = [math.sin(2 * math.pi * phase), math.cos(2 * math.pi * phase)]
            with torch.no_grad():
                self.action = self.net(torch.from_numpy(o.copy()).unsqueeze(0)).numpy().squeeze().astype(np.float32)
            self.trace.append((o.copy(), self.action.copy()))
            self.target = self.action * c["action_scale"] + self.default

    def run(self, seconds):
        for _ in range(int(round(seconds / self.cfg["simulation_dt"]))):
            self.step()

    def tilt_deg(self):
        return math.degrees(math.acos(max(-1.0, min(1.0, -gravity_orientation(self.d.qpos[3:7])[2]))))


def visual_pack(robot_dir, ratio, min_tris):
    spec = mujoco.MjSpec.from_file(os.path.join(robot_dir, "g1_12dof.xml"))
    mesh_file = {me.name: me.file for me in spec.meshes}
    items, blobs, off, stats = [], [], 0, []
    for g in spec.geoms:
        if g.type != mujoco.mjtGeom.mjGEOM_MESH or g.group != 1:
            continue
        if g.meshname == LOGO_MESH:
            continue
        src = os.path.join(robot_dir, "meshes", mesh_file[g.meshname])
        tm = trimesh.load(src, force="mesh", process=True)  # merges duplicate STL vertices
        n0 = len(tm.faces)
        target = min(n0, max(min_tris, int(round(n0 * ratio))))
        if target < n0:
            v, f = fast_simplification.simplify(tm.vertices.astype(np.float32), tm.faces.astype(np.int32),
                                                target_reduction=1 - target / n0)
        else:
            v, f = tm.vertices, tm.faces
        v = np.asarray(v, np.float64)
        f = np.asarray(f, np.int64)
        assert len(v) < 65536 and f.max() < 65536
        lo, hi = v.min(0), v.max(0)
        q = np.round((v - lo) / np.maximum(hi - lo, 1e-9) * 65535).astype("<u2")
        pb, ib = q.tobytes(), f.astype("<u2").tobytes()
        items.append({
            "body": g.parent.name, "mesh": g.meshname,
            "pos": [float(x) for x in g.pos], "quat": [float(x) for x in g.quat],
            "rgba": [float(x) for x in g.rgba], "lo": lo.tolist(), "hi": hi.tolist(),
            "nv": int(len(v)), "nf": int(len(f)), "pOff": off, "iOff": off + len(pb),
        })
        stats.append({"mesh": g.meshname, "trisBefore": int(n0), "trisAfter": int(len(f))})
        blobs += [pb, ib]
        off += len(pb) + len(ib)
    header = json.dumps({"format": "sow-humanoid-visual/1", "items": items}, separators=(",", ":")).encode()
    raw = struct.pack("<I", len(header)) + header + b"".join(blobs)
    return gzip.compress(raw, 9, mtime=0), len(raw), stats


def policy_weights(jit):
    sd = jit.state_dict()
    order = ["memory.weight_ih_l0", "memory.weight_hh_l0", "memory.bias_ih_l0", "memory.bias_hh_l0",
             "actor.0.weight", "actor.0.bias", "actor.2.weight", "actor.2.bias"]
    blob = b"".join(sd[k].detach().numpy().astype("<f4").tobytes() for k in order)
    return blob, {k: list(sd[k].shape) for k in order}


def numpy_lstm(blob, sequence):
    """Float64 re-implementation, the same math as policy.ts, as an export-time cross-check."""
    w = np.frombuffer(blob, "<f4").astype(np.float64)
    I, H, M, A = 47, 64, 32, 12
    o = 0

    def take(n, shape):
        nonlocal o
        v = w[o:o + n].reshape(shape)
        o += n
        return v

    Wih, Whh = take(4 * H * I, (4 * H, I)), take(4 * H * H, (4 * H, H))
    bih, bhh = take(4 * H, (4 * H,)), take(4 * H, (4 * H,))
    W0, b0, W2, b2 = take(M * H, (M, H)), take(M, (M,)), take(A * M, (A, M)), take(A, (A,))
    assert o == len(w)
    h, c, out = np.zeros(H), np.zeros(H), []
    sig = lambda x: 1 / (1 + np.exp(-x))
    for obs in sequence:
        z = Wih @ np.asarray(obs, np.float64) + Whh @ h + bih + bhh
        i, f, g, oo = sig(z[:H]), sig(z[H:2 * H]), np.tanh(z[2 * H:3 * H]), sig(z[3 * H:])
        c = f * c + i * g
        h = oo * np.tanh(c)
        hid = W0 @ h + b0
        hid = np.where(hid > 0, hid, np.expm1(hid))
        out.append(W2 @ hid + b2)
    return np.array(out)


def torchscript_sequence(jit, sequence):
    jit.hidden_state.zero_()
    jit.cell_state.zero_()
    actions = []
    with torch.no_grad():
        for obs in sequence:
            actions.append(jit(torch.from_numpy(np.asarray(obs, np.float32)).unsqueeze(0)).numpy().squeeze())
    h = jit.hidden_state.detach().numpy().ravel().copy()
    cc = jit.cell_state.detach().numpy().ravel().copy()
    return np.array(actions, np.float32), h, cc


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--upstream", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--ratio", type=float, default=0.08, help="kept fraction of each mesh's triangles")
    ap.add_argument("--min-tris", type=int, default=1000)
    args = ap.parse_args()
    up, out = args.upstream, args.out
    os.makedirs(out, exist_ok=True)
    robot_dir = os.path.join(up, ROBOT_DIR)
    try:
        commit = subprocess.run(["git", "-C", up, "rev-parse", "HEAD"], check=True, capture_output=True,
                                text=True).stdout.strip()
    except (OSError, subprocess.CalledProcessError):
        commit = "unknown"
    if commit != PINNED_COMMIT:
        print(f"warning: upstream is at {commit}, assets were pinned to {PINNED_COMMIT}", file=sys.stderr)
    cfg = yaml.safe_load(read(os.path.join(up, DEPLOY_CFG)))
    inputs = {name: sha256(read(os.path.join(up, name))) for name in
              [f"{ROBOT_DIR}/g1_12dof.xml", f"{ROBOT_DIR}/scene.xml", POLICY, DEPLOY_CFG, "LICENSE",
               "deploy/deploy_mujoco/deploy_mujoco.py"]}
    outputs = []

    # 1. physics model
    robot_xml = physics_xml(read(os.path.join(robot_dir, "g1_12dof.xml")).decode(), commit)
    outputs.append(write(os.path.join(out, "g1_12dof.physics.xml"), robot_xml.encode()))
    outputs.append(write(os.path.join(out, "scene.physics.xml"), physics_scene(commit).encode()))
    phys_scene = os.path.join(out, "scene.physics.xml")
    m_phys = mujoco.MjModel.from_xml_path(phys_scene)
    m_orig = mujoco.MjModel.from_xml_path(os.path.join(robot_dir, "scene.xml"))
    checks = {
        "massOriginalKg": float(m_orig.body_subtreemass[0]), "massPhysicsKg": float(m_phys.body_subtreemass[0]),
        "nbody": int(m_phys.nbody), "ngeomPhysics": int(m_phys.ngeom), "nmeshPhysics": int(m_phys.nmesh),
    }
    assert abs(checks["massOriginalKg"] - checks["massPhysicsKg"]) < 1e-9

    # 2. visual pack
    vis, vis_raw, vis_stats = visual_pack(robot_dir, args.ratio, args.min_tris)
    outputs.append(write(os.path.join(out, "g1-visual.bin"), vis))

    # 3. policy weights + reference outputs of the original TorchScript module
    jit = jit_load(os.path.join(up, POLICY), map_location="cpu")
    blob, shapes = policy_weights(jit)
    outputs.append(write(os.path.join(out, "g1-policy.bin"), blob))

    loop = DeployLoop(phys_scene, cfg, os.path.join(up, POLICY))
    loop.run(0.8)  # 40 policy steps from reset at 0.5 m/s: real observations, in sequence
    trace_obs = [o for o, _ in loop.trace]
    rng = np.random.default_rng(7)
    random_obs = list(rng.uniform(-1, 1, (16, 47)).astype(np.float32))
    sequences = []
    max_np_vs_ts = 0.0
    for name, seq in (("deploy-trace", trace_obs), ("uniform-random", random_obs)):
        acts, h, c = torchscript_sequence(jit, seq)
        max_np_vs_ts = max(max_np_vs_ts, float(np.abs(numpy_lstm(blob, seq) - acts).max()))
        sequences.append({"name": name, "obs": [f32(o) for o in seq], "actions": [f32(a) for a in acts],
                          "hFinal": f32(h), "cFinal": f32(c)})
    policy_ref = {
        "source": POLICY, "sourceSha256": inputs[POLICY], "torch": torch.__version__,
        "note": "TorchScript module outputs, stateful, from zero LSTM state at the start of each sequence. "
                "deploy-trace: the first 40 policy observations of the deploy_mujoco.py loop on the physics "
                "XML at cmd (0.5, 0, 0). uniform-random: numpy default_rng(7) uniform(-1, 1).",
        "sequences": sequences,
    }
    outputs.append(write(os.path.join(out, "policy-reference.json"),
                         json.dumps(policy_ref, separators=(",", ":")).encode()))
    checks["numpyLstmVsTorchscriptMaxAbs"] = max_np_vs_ts

    # 4. native simulation reference on the physics XML
    walk = DeployLoop(phys_scene, cfg, os.path.join(up, POLICY))
    checkpoints = []
    for k in range(1, 5):
        walk.run(1.0)
        checkpoints.append({"t": k * 1.0, "steps": walk.counter, "qpos": [float(x) for x in walk.d.qpos]})
    push = DeployLoop(phys_scene, cfg, os.path.join(up, POLICY))
    push.push = (1000, 100, 0.0, 100.0)  # +y (to the robot's left), 100 N for 0.2 s from t = 2.0 s
    push.run(5.0)
    stand = DeployLoop(phys_scene, cfg, os.path.join(up, POLICY))
    stand.cmd[:] = 0
    stand.run(3.0)
    sim_ref = {
        "mujoco": mujoco.__version__, "torch": torch.__version__, "scene": "scene.physics.xml",
        "note": "deploy_mujoco.py loop (PD every 2 ms step, policy every 10th step), TorchScript policy.",
        "walk": {"cmd": [0.5, 0.0, 0.0], "checkpoints": checkpoints},
        "push": {"cmd": [0.5, 0.0, 0.0], "startStep": 1000, "steps": 100, "forceN": [0.0, 100.0],
                 "endSteps": push.counter, "qposEnd": [float(x) for x in push.d.qpos], "tiltEndDeg": push.tilt_deg()},
        "stand": {"cmd": [0.0, 0.0, 0.0], "endSteps": stand.counter, "qposEnd": [float(x) for x in stand.d.qpos]},
    }
    outputs.append(write(os.path.join(out, "sim-reference.json"), json.dumps(sim_ref, indent=1).encode()))

    # 5. the physics XML against the original (all meshes, original scene): 10 s of walking
    a = DeployLoop(os.path.join(robot_dir, "scene.xml"), cfg, os.path.join(up, POLICY))
    b = DeployLoop(phys_scene, cfg, os.path.join(up, POLICY))
    a.run(10.0)
    b.run(10.0)
    checks["walk10sOriginalPelvis"] = [float(x) for x in a.d.qpos[:3]]
    checks["walk10sPhysicsPelvis"] = [float(x) for x in b.d.qpos[:3]]
    checks["walk10sMaxPelvisDiffM"] = float(np.abs(a.d.qpos[:3] - b.d.qpos[:3]).max())

    manifest = {
        "upstream": {"repository": "https://github.com/unitreerobotics/unitree_rl_gym", "commit": commit,
                     "license": "BSD-3-Clause", "inputs": inputs},
        "tools": {"python": sys.version.split()[0], "mujoco": mujoco.__version__, "torch": torch.__version__,
                  "numpy": np.__version__, "trimesh": trimesh.__version__,
                  "fast_simplification": getattr(fast_simplification, "__version__", "unknown")},
        "visual": {"ratio": args.ratio, "minTris": args.min_tris, "rawBytes": vis_raw,
                   "trisBefore": sum(s["trisBefore"] for s in vis_stats),
                   "trisAfter": sum(s["trisAfter"] for s in vis_stats), "skipped": [LOGO_MESH], "meshes": vis_stats},
        "policy": {"shapes": shapes, "gateOrder": "i,f,g,o", "activation": "elu(alpha=1)"},
        "checks": checks,
        "outputs": outputs,
    }
    with open(os.path.join(out, "manifest.json"), "w") as f:
        json.dump(manifest, f, indent=1)
        f.write("\n")
    print(json.dumps({"checks": checks, "outputs": outputs}, indent=1))


if __name__ == "__main__":
    main()
