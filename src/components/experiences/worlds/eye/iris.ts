/** The iris: a photograph (`SOURCE.md` says whose), pulled out from the edge of the pupil so that the pupil can open and close. */
import { SRGBColorSpace, TextureLoader } from 'three'
import largeUrl from './art/iris.webp?url'
import smallUrl from './art/iris-small.webp?url'

export function createIris(detail: number) {
  const made = { map: new TextureLoader().load(detail < 1 ? smallUrl : largeUrl, () => { made.ready = true }), ready: false, dispose() { made.map.dispose() } }
  made.map.colorSpace = SRGBColorSpace; made.map.anisotropy = 4
  return made
}

/** `irisAt` gives the colour at a point of the iris, in millimetres from its middle; `t` runs from the pupil (0) to the white (1). */
export const irisGlsl = /* glsl */ `
  uniform sampler2D uIris; uniform float uPupil;
  const float RIM = 5.9;
  vec3 irisAt(vec2 q, vec2 aside, out float t) {
    // The pupil sits a little towards the nose, so the middle moves as we go in.
    q -= aside * (1. - clamp((length(q) - uPupil) / (RIM - uPupil), 0., 1.));
    float r = length(q); t = (r - uPupil) / (RIM - uPupil);
    return texture2D(uIris, .5 + q / max(r, 1e-4) * (t > 0. ? mix(.1534, .4829, min(t, 1.)) : .1534 * r / uPupil)).rgb;
  }
`
