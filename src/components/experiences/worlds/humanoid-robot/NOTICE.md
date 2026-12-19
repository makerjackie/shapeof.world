# Third-party notices · humanoid-robot

This world ships third-party code, a robot model and a trained network. Each keeps its own
licence; the project's code and content licences do not replace them. Full licence texts are in
`licenses/` and are served with the world (the "Licences" links in its credits line).

**Not endorsed by Unitree.** The robot model and the walking policy come from Unitree Robotics'
open-source `unitree_rl_gym` repository. This world is not a Unitree product, was not made or
reviewed by Unitree, and does not represent, imply or claim endorsement by Unitree. "Unitree G1"
is used only to name the robot the open model describes. The maker's word-mark mesh
(`logo_link`) is removed from the shipped meshes and never drawn; a test enforces this.

## Unitree G1 model and walking policy (unitree_rl_gym)

<https://github.com/unitreerobotics/unitree_rl_gym>, commit
`276801e46c5d433564f24658bac64f254b7d2d4b` (2025-07-25). Licence: BSD-3-Clause,
`licenses/unitree_rl_gym-BSD-3-Clause.txt`.

Files derived from it, all in `assets/`, rebuilt by `tools/export_g1_assets.py`:

| File | Derived from | Change |
| --- | --- | --- |
| `g1_12dof.physics.xml` | `resources/robots/g1_description/g1_12dof.xml` | Mesh geoms and mesh assets removed; six primitive colliders (`c_*`, group 3) added. Bodies, masses, inertias, joints, limits and actuators unchanged. |
| `scene.physics.xml` | `resources/robots/g1_description/scene.xml` | Reduced to the floor plane; textures, light and visual settings removed. |
| `g1-visual.bin` | the 26 visual STL meshes under `resources/robots/g1_description/meshes/` referenced by `g1_12dof.xml` | Decimated to 8% of the triangles (at least 1,000 per mesh), positions quantised to 16 bits, gzip. `logo_link` omitted. |
| `g1-policy.bin` | `deploy/pre_train/g1/motion.pt` (TorchScript, sha256 `cf668f75…1759d`) | The float32 weight tensors, concatenated unchanged. |
| `policy-reference.json`, `sim-reference.json` | `motion.pt`, `deploy/deploy_mujoco/deploy_mujoco.py`, `deploy/deploy_mujoco/configs/g1.yaml` | Outputs of the original module and of the deploy loop, for tests. |

`sim/g1-deploy.ts`, `sim/observation.ts`, `sim/control.ts` and `sim/simulation.ts` re-implement in
TypeScript the control loop of `deploy/deploy_mujoco/deploy_mujoco.py` and the constants of
`deploy/deploy_mujoco/configs/g1.yaml`, citing file and line.

```
BSD 3-Clause License
Copyright (c) 2016-2023 HangZhou YuShu TECHNOLOGY CO.,LTD. ("Unitree Robotics")
All rights reserved.
Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions are met:
1. Redistributions of source code must retain the above copyright notice, this
   list of conditions and the following disclaimer.
2. Redistributions in binary form must reproduce the above copyright notice,
   this list of conditions and the following disclaimer in the documentation
   and/or other materials provided with the distribution.
3. Neither the name of the copyright holder nor the names of its
   contributors may be used to endorse or promote products derived from
   this software without specific prior written permission.
THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS"
AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE
IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE
FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL
DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR
SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER
CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY,
OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
```

The upstream README also asks that modifications be made public. Everything above, including
the conversion script, is public in this repository.

## MuJoCo (npm `@mujoco/mujoco` 4.2.0)

<https://github.com/google-deepmind/mujoco>, official WebAssembly bindings
(<https://github.com/google-deepmind/mujoco/tree/4.2.0/wasm>), used unmodified as an npm
dependency: `mujoco.js` and the separate `mujoco.wasm`. Copyright 2021 DeepMind Technologies
Limited. Licence: Apache License 2.0, `licenses/MuJoCo-Apache-2.0.txt`. The MuJoCo repository has
no NOTICE file; the npm package carries no licence file, so the text is included here.

`mujoco.wasm` statically links the third-party libraries pinned in MuJoCo 4.2.0's
`cmake/MujocoDependencies.cmake` and `cmake/third_party_deps/lodepng.cmake`:

| Library | Version (git commit) | Licence | Text |
| --- | --- | --- | --- |
| Qhull, C.B. Barber and The Geometry Center | `d1c2fc0caa5f644f3a0f220290d4a868c68ed4f6` | Qhull licence | `licenses/Qhull-COPYING.txt` |
| tinyxml2, Lee Thomason | `e6caeae85799003f4ca74ff26ee16a789bc2af48` | zlib | `licenses/tinyxml2-zlib.txt` |
| lodepng, Lode Vandevenne | `7b2893e35891c0c85bee5595caafaf3c2044b409` | zlib | `licenses/lodepng-zlib.txt` |
| tinyobjloader, Syoyo Fujita and contributors | `2945a967c5303b2c8c14174117c45f3302591150` | MIT | `licenses/tinyobjloader-MIT.txt` |
| miniz, Rich Geldreich, RAD Game Tools and Valve Software | `77d0dce8627735138c51770d1799a1ef48f2117d` | MIT | `licenses/miniz-MIT.txt` |
| libccd, Daniel Fiser | `7931e764a19ef6b21b443376c699bbc9c6d4fba8` (v2.1) | BSD-3-Clause | `licenses/libccd-BSD-3-Clause.txt` |
| MarchingCubeCpp, Adrien Paris | `f03a1b3ec29b1d7d865691ca8aea4f1eb2c2873d` | public domain (repository description) | no text required |

**Qhull.** `mujoco.wasm` is a software product that includes Qhull. Qhull is free software and the
original source code may be obtained from www.qhull.org (also <https://github.com/qhull/qhull>).
Its COPYING.txt is distributed with this world as `licenses/Qhull-COPYING.txt`. The MuJoCo
authors build it with `cmake/qhull-support-emscripten.patch` (from qhull pull request 173), which
changes only Qhull's CMake build so that no shared libraries are built under Emscripten; Qhull's
source files are not changed. This world does not modify Qhull and, using primitive colliders
only, does not call it at run time, but the code is inside the shipped wasm.

The Emscripten runtime compiled into `mujoco.js` / `mujoco.wasm` is MIT / University of Illinois
NCSA licensed (<https://github.com/emscripten-core/emscripten/blob/main/LICENSE>).

## three.js

<https://github.com/mrdoob/three.js>, 0.183.0 (the site's existing dependency), with
`BufferGeometryUtils.toCreasedNormals` from its examples. Copyright © 2010-2026 three.js authors.
MIT, `licenses/three.js-MIT.txt`.
