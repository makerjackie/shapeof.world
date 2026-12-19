// Licence texts served with the world (Qhull and BSD-3 ask for them to travel with the binaries).
// Emitted as files, never inlined, and only fetched when someone opens them.
import mujocoLicense from './licenses/MuJoCo-Apache-2.0.txt?url&no-inline'
import qhullCopying from './licenses/Qhull-COPYING.txt?url&no-inline'
import libccdLicense from './licenses/libccd-BSD-3-Clause.txt?url&no-inline'
import lodepngLicense from './licenses/lodepng-zlib.txt?url&no-inline'
import minizLicense from './licenses/miniz-MIT.txt?url&no-inline'
import threeLicense from './licenses/three.js-MIT.txt?url&no-inline'
import tinyobjLicense from './licenses/tinyobjloader-MIT.txt?url&no-inline'
import tinyxmlLicense from './licenses/tinyxml2-zlib.txt?url&no-inline'
import unitreeLicense from './licenses/unitree_rl_gym-BSD-3-Clause.txt?url&no-inline'

export const UNITREE_COPYRIGHT = 'Copyright (c) 2016-2023 HangZhou YuShu TECHNOLOGY CO.,LTD. ("Unitree Robotics")'

export const LICENSE_LINKS: ReadonlyArray<{ name: string; licence: string; url: string }> = [
  { name: 'unitree_rl_gym', licence: 'BSD-3-Clause', url: unitreeLicense },
  { name: 'MuJoCo', licence: 'Apache-2.0', url: mujocoLicense },
  { name: 'Qhull', licence: 'Qhull · www.qhull.org', url: qhullCopying },
  { name: 'tinyxml2', licence: 'zlib', url: tinyxmlLicense },
  { name: 'lodepng', licence: 'zlib', url: lodepngLicense },
  { name: 'tinyobjloader', licence: 'MIT', url: tinyobjLicense },
  { name: 'miniz', licence: 'MIT', url: minizLicense },
  { name: 'libccd', licence: 'BSD-3-Clause', url: libccdLicense },
  { name: 'three.js', licence: 'MIT', url: threeLicense },
]
