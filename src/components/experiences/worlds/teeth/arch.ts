import * as T from 'three'
import { crowns, gingiva, hinge, transverse, type ToothRange } from './archGeometry'
import { patinaTexture } from './surface'
import { studio } from './tissues'

const kinds = ['incisor', 'canine', 'premolar', 'molar', 'gum'] as const
type Kind = (typeof kinds)[number]
function kind(fdi: number): Kind {
  const rank = fdi % 10
  return rank < 3 ? 'incisor' : rank === 3 ? 'canine' : rank < 6 ? 'premolar' : 'molar'
}

// Both the single-tooth shot and the wide shot use the same light boxes,
// filtered grain and display-referred colour convention.
const varying = `
  varying vec3 vLocal, vNormal0, vView, vPigment;
  varying float vTooth;
  varying vec3 vContact;
`
const vertexShader =
  varying +
  `
  attribute vec3 contact;
  #ifndef GINGIVA
    attribute float toothType;
  #endif
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.);
    vLocal = position;
    vView = cameraPosition - world.xyz;
    vNormal0 = mat3(modelMatrix) * normal;
    vPigment = color;
    vContact = contact;
    #ifdef GINGIVA
      vTooth = 5.;
    #else
      vTooth = toothType;
    #endif
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`
const fragmentShader =
  varying +
  `
  uniform sampler2D grain;
  uniform float uHover, uReveal, uBite, uSpot;
  float sat(float x) { return clamp(x, 0., 1.); }
  ${studio}
  void main() {
    // The socket appears first. Only the travelling edge fades, leaving
    // every already seated crown opaque as the camera pulls back.
    float d = length(vLocal * vec3(1., .57, 1.));
    float alpha = smoothstep(-.10, .10, uReveal * 1.15 - .10 - d / 76.);
    if (alpha < .004) discard;
    vec3 p = vLocal, v = normalize(vView);
    vec3 broad = speckle(p, .014), fine = speckle(p, .109);
    vec3 pigment = vPigment;
    float polish, ao;
    vec3 n = normalize(vNormal0);
    #ifdef GINGIVA
      vec3 stipple = speckle(p + broad * .12, .037);
      float crease = fineLines((p.x - p.z) * 5. + .78 * p.y + 3.3 * broad.g);
      n = normalize(n + stipple * .047 + fine * .021 + broad * .024);
      float mucosa = smoothstep(.68, 5.1, vContact.z);
      vec3 vessels = speckle(p * vec3(.78,.34,.88) + .68 * broad, .0054);
      float branch = 1. - smoothstep(.012, .065 + fwidth(vessels.r), abs(vessels.r));
      pigment += vec3(.043, .061, .048) * broad.r + .016 * stipple.g + .005 * crease;
      pigment.gb *= 1. - .083 * mucosa * branch;
      polish = .65 + .09 * broad.b - .31 * mucosa;
      ao = .97 * vContact.x;
    #else
      float ridges = fineLines(48. * p.y + 2.7 * sin(p.z * 2.1 + p.x) + 1.2 * sin(p.x * 3.));
      n = normalize(n + broad * .021 + fine * .017 + vec3(.0, .012 * ridges, .0));
      pigment += .025 * broad.x + .012 * fine.g + .005 * ridges;
      pigment += vec3(-.02, .008, .029) * pow(1. - sat(dot(n,v)), 2.);
      float cervical = 1. - smoothstep(-.25, 1.35, vContact.y);
      pigment *= vec3(1., 1. - .066 * cervical, 1. - .104 * cervical);
      // Lit from the side of the visitor too, so a row of crowns stays ivory instead of slate.
      pigment = mix(pigment, vec3(.955, .925, .855), .35) * (1.1 + .2 * pow(sat(dot(n, v)), 1.4));
      polish = .858 - .29 * cervical;
      float facing = sat(abs(n.y) * 1.1);
      float contactShadow = exp(-.37 * max(0., vContact.z)) * (.154 + .193 * facing);
      ao = vContact.x * (1. - .415 * cervical) * (1. - uBite * contactShadow);
    #endif
    vec3 lit = highlight(lightbox(n, v, pigment, polish, ao), vTooth);
    // One lamp on the pair that is about to meet. The rest of the mouth falls back.
    float away = length((p - vec3(-.4, 7., 3.)) * vec3(1., .82, .55));
    lit *= mix(vec3(1.), vec3(.085, .105, .125), uSpot * smoothstep(6.8, 16.5, away));
    gl_FragColor = vec4(lit, alpha);
  }
`

/**
 * The lower jaw is the reference frame, so the main tooth never changes
 * coordinates. The maxilla follows the inverse of a simplified opening
 * rotation. This exhibits interdigitation, not the full motion of the TMJ.
 */
export function createArch(texture?: T.Texture) {
  const group = new T.Group()
  const upper = new T.Group()
  group.name = 'dentition'
  upper.name = 'maxilla'
  group.add(upper)
  const shared = {
    grain: { value: texture ?? patinaTexture() },
    uBite: { value: 0 },
    uHover: { value: 0 },
    uReveal: { value: 1 },
    uSpot: { value: 0 },
  }
  const material = (gum: boolean) =>
    new T.ShaderMaterial({
      uniforms: shared,
      vertexShader,
      fragmentShader,
      vertexColors: true,
      defines: gum ? { GINGIVA: 1 } : {},
      toneMapped: false,
    })
  const enamel = material(false),
    tissue = material(true)
  const meshes: T.Mesh[] = []
  const ranges = new Map<T.Object3D, ToothRange[]>()
  for (const above of [false, true]) {
    const { geometry, teeth } = crowns(above)
    const crown = new T.Mesh(geometry, enamel)
    const gum = new T.Mesh(gingiva(above), tissue)
    crown.name = above ? 'maxillary teeth' : 'mandibular teeth'
    gum.name = above ? 'maxillary gingiva' : 'mandibular gingiva'
    gum.userData.part = 'gum'
    ranges.set(crown, teeth)
    meshes.push(crown, gum)
    const base = above ? upper : group
    base.add(crown, gum)
  }

  const center = new T.Vector3()
  function update(close: number) {
    const opening = 1 - T.MathUtils.clamp(close, 0, 1)
    upper.quaternion.setFromAxisAngle(transverse, -0.29 * opening)
    upper.position.copy(hinge).applyQuaternion(upper.quaternion).negate().add(hinge)
    shared.uBite.value = (1 - opening) ** 3
    center.set(-10.7 - 1.5 * opening, 7.7 + 8.35 * opening, -22.9)
  }
  update(0)

  function toothAt(hit: T.Intersection) {
    const i = hit.faceIndex
    if (i == null) return
    return ranges.get(hit.object)?.find((t) => i >= t.firstFace && i < t.endFace)?.fdi
  }

  return {
    group,
    update,
    center,
    toothAt,
    partAt(hit: T.Intersection): Kind | undefined {
      const id = toothAt(hit)
      if (id !== undefined) return kind(id)
      if (meshes.includes(hit.object as T.Mesh)) return 'gum'
    },
    anchor(fdi: number) {
      if (fdi === 36) return group.localToWorld(new T.Vector3(0, 4.1, 5.08))
      for (const [mesh, teeth] of ranges) {
        const t = teeth.find((t) => t.fdi === fdi)
        if (t) return mesh.localToWorld(t.anchor.clone())
      }
    },
    focus(part: string | null) {
      shared.uHover.value = kinds.findIndex((k) => k === part) + 1
    },
    spotlight(amount: number) {
      shared.uSpot.value = amount
    },
    reveal(t: number) {
      shared.uReveal.value = T.MathUtils.clamp(t, 0, 1)
      for (const mesh of meshes) mesh.visible = t > 0
      for (const mat of [enamel, tissue]) {
        if (mat.transparent !== t < 1) {
          mat.transparent = t < 1
          mat.needsUpdate = true
        }
      }
    },
    dispose() {
      for (const mesh of meshes) mesh.geometry.dispose()
      if (!texture) shared.grain.value.dispose()
      enamel.dispose()
      tissue.dispose()
    },
  }
}
