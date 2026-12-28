/**
 * How the picture is lit. A dark-field microscope lights the sample only from
 * the sides, so empty water stays dark and every edge that bends light glows.
 * The dark is the green of the pond, not black: that is our choice, so that nobody forgets where they are.
 * Here each thing adds light according to how steeply its surface turns away,
 * and blurs with its distance from the plane in focus.
 */
import { AddEquation, CustomBlending, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial, Vector2, type IUniform, type Side } from 'three'

/** Shared by every material; one change reaches them all. */
export type Optics = ReturnType<typeof createOptics>
export function createOptics() {
  return {
    /** Device pixels covered by one view unit, one view unit away. */
    uPixels: { value: 1000 },
    uViewport: { value: new Vector2(1, 1) },
    /** The view distance that is sharp, and how fast sharpness is lost around it. */
    uFocus: { value: 3 },
    uAperture: { value: 0.03 },
    /** View units per micrometre. */
    uScale: { value: 1 },
    /** Beats since the start, kept small so the graphics chip stays exact. */
    uBeat: { value: 0 },
    uSeconds: { value: 0 },
    /** 0 looking at the drop from outside, 1 under the microscope. */
    uInside: { value: 0 },
    /** 0 at the whole cell, 1 down among the cilia. */
    uClose: { value: 0 },
  }
}

export const optics = /* glsl */ `
  uniform float uPixels, uFocus, uAperture, uScale, uBeat, uSeconds, uInside, uClose;
  uniform vec2 uViewport;
  const float PI = 3.14159265;
  float sq(float x) { return x * x; } // pow() of a negative number is undefined
  float defocus(float depth) { return uAperture * uPixels * abs(depth - uFocus) / max(depth, .001); }
  float hash(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
  float noise(vec3 p) {
    vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
               mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
  }
  // Light comes in from all sides, warm on one and cool on the other, as in the photographs.
  vec3 sideLight(vec2 facing) {
    float warm = smoothstep(-.75, .95, dot(facing, normalize(vec2(-.62, .78))));
    return mix(vec3(.18, .56, .84), vec3(1., .86, .58), warm);
  }
`

/** Everything is glass and light: colour adds up, and alpha dims what lies behind. */
export function glow(shared: Optics, options: { /** Not in the drop seen from outside; it appears on the way in. */ late?: boolean;  vertexShader: string; fragmentShader: string; uniforms?: Record<string, IUniform>; side?: Side; depthWrite?: boolean; depthTest?: boolean }) {
  return new ShaderMaterial({
    vertexShader: `${optics}\n${options.vertexShader}`,
    fragmentShader: `${optics}\n${options.late ? `${options.fragmentShader.replace('void main()', 'void paint()')}\nvoid main() { paint(); gl_FragColor *= smoothstep(.1, .55, uInside); }` : options.fragmentShader}`,
    uniforms: { ...options.uniforms, ...shared },
    transparent: true,
    depthWrite: options.depthWrite ?? false,
    depthTest: options.depthTest ?? true,
    ...(options.side === undefined ? {} : { side: options.side }),
    blending: CustomBlending,
    blendEquation: AddEquation,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcAlphaFactor,
  })
}
