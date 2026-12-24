/**
 * A night sky to find your own blind spot with. Everything is placed in pixels: what matters is the ratio of the moon's distance
 * from the star to your distance from the screen, and that is up to you.
 */
import { CanvasTexture, Group, LinearFilter, Mesh, PlaneGeometry, ShaderMaterial, SRGBColorSpace, TextureLoader, Vector2, Vector3 } from 'three'
import moonUrl from './art/moon.webp?url'
import { noise } from './glsl'
import { damp } from './math'
import { blind } from './optics'
import { sky, type Control, type Place } from './places'

const rad = Math.PI / 180
/** Size of the blind spot on the screen, as a share of the distance between the star and the spot. */
export const spotShare = { wide: (Math.tan((blind.out + blind.wide / 2) * rad) - Math.tan((blind.out - blind.wide / 2) * rad)) / Math.tan(blind.out * rad), high: 2 * Math.tan(blind.high / 2 * rad) / Math.cos(blind.out * rad) / Math.tan(blind.out * rad) }
/** Seconds the moon takes from one end of its way to the other. */
const drift = 13

export function createBlind(control: Control): Place {
  const group = new Group(), empty = new CanvasTexture(document.createElement('canvas')), sheet = new PlaneGeometry(2, 2)
  const paint = new ShaderMaterial({
    depthTest: false, depthWrite: false, uniforms: { uMoon: { value: empty }, uSize: { value: new Vector2(1, 1) }, uStar: { value: new Vector2() }, uAt: { value: new Vector3() }, uFound: { value: 0 }, uHole: { value: new Vector2(1, 1) }, uSeconds: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: /* glsl */ `
      ${noise} uniform sampler2D uMoon; uniform vec2 uSize, uStar, uHole; uniform vec3 uAt; uniform float uFound, uSeconds; varying vec2 vUv;
      vec4 moon(vec2 p, vec2 at, float r) { vec2 q = (p - at) / r; return dot(q, q) > 1.1 ? vec4(0.) : texture2D(uMoon, q / 1.02 * .5 + .5); }
      float hill(float x, float seed) { return cloud(vec3(x * 2.2, seed, 1.)) * .6 + cloud(vec3(x * 6., seed, 4.)) * .25 + cloud(vec3(x * 23., seed, 7.)) * .05; }
      void main() {
        vec2 p = vUv * uSize; float unit = max(uSize.x, uSize.y);
        vec3 c = mix(vec3(.030, .042, .085), vec3(.0055, .0085, .024), smoothstep(.12, .95, vUv.y)); c += vec3(.10, .055, .035) * exp(-vUv.y * 7.) * .7;
        float band = clouds(vec3(p / unit * vec2(3., 7.) + 3., 2.)); c += vec3(.010, .013, .024) * smoothstep(.42, .75, band);
        // Stars, each in its own cell.
        for (int k = 0; k < 2; k++) { float cell = k == 0 ? 26. : 64.; vec2 g = floor(p / cell), f = fract(p / cell) - .5, o = vec2(hash2(g + float(k) * 9.), hash2(g + 31. + float(k) * 5.)) - .5; float h = hash2(g + 77.), d = length(f - o * .8) * cell; c += mix(vec3(.75, .85, 1.), vec3(1., .86, .7), h) * exp(-d * d / (k == 0 ? .55 : 1.3)) * pow(h, 9.) * (k == 0 ? .8 : 2.2); }
        // The trail of an aeroplane runs across, behind the moon.
        vec2 way = normalize(vec2(1., .055)), rel = p - uAt.xy; float off = dot(rel, vec2(-way.y, way.x)), along = dot(rel, way), wide = 1.6 + 1.4 * cloud(vec3(along * .03, 2., 1.)); c += vec3(.62, .68, .80) * exp(-off * off / (wide * wide)) * (.62 + .3 * cloud(vec3(along * .02, 5., 1.)));
        c += vec3(.16, .18, .24) * exp(-length(rel) / uAt.z * 1.1) * (1. - uFound * .7);
        vec4 m = moon(p, uAt.xy, uAt.z); c = mix(c, m.rgb * m.rgb * 1.55, m.a * (1. - uFound));
        // Found: the hole at its true size next to the distance, with full moons lined up in it.
        float e = length(rel / uHole), edge = length(rel) * abs(e - 1.) / max(e, .01); c = mix(c, vec3(.0025), uFound * smoothstep(1.02, .97, e)); c += vec3(1., .62, .22) * uFound * exp(-edge * edge / 2.6) * 1.4;
        float little = uHole.x * 2. * ${(0.52 / blind.wide).toFixed(4)}, n = floor(${blind.wide} / .52), row = floor(rel.x / little + n * .5); if (row >= 0. && row < n) { vec4 q = moon(p, uAt.xy + vec2((row + .5 - n * .5) * little, 0.), little * .47); c = mix(c, q.rgb * q.rgb * 1.3, q.a * uFound); }
        // The star to look at.
        vec2 s = p - uStar; float d = length(s), pulse = 1. + .12 * sin(uSeconds * 2.2); c += vec3(1., .74, .36) * (exp(-d * d / 18.) * 5. + exp(-d / 9.) * .7 * pulse + (exp(-abs(s.x) * .16 - s.y * s.y * .7) + exp(-abs(s.y) * .16 - s.x * s.x * .7)) * 1.1 * pulse);
        // Roofs and hills along the bottom.
        float x = p.x / unit; float far = .10 + .10 * hill(x, 3.), near = .035 + .075 * hill(x * 1.6, 9.); c = mix(c, vec3(.0085, .0115, .022), smoothstep(.002, -.002, vUv.y - far)); c = mix(c, vec3(.0025, .0032, .006), smoothstep(.002, -.002, vUv.y - near));
        vec2 w = floor(vec2(p.x, p.y) / 9.); if (vUv.y < near - .012 && hash2(w) > .985) c += vec3(.9, .5, .18) * .5 * step(.25, fract(p.x / 9.)) * step(.3, fract(p.y / 9.));
        gl_FragColor = vec4(c, 1.);
      }`,
  }), mesh = new Mesh(sheet, paint); mesh.frustumCulled = false; group.add(mesh); let gone = false
  const picture = new TextureLoader().load(moonUrl, t => { if (gone) return t.dispose(); t.colorSpace = SRGBColorSpace; t.minFilter = LinearFilter; paint.uniforms.uMoon!.value = t })
  const state = { clock: 0, phase: 0 }
  return {
    group,
    shot: () => ({ at: new Vector3(), distance: 10, yaw: 0, pitch: 0, x: 0.5, y: 0.5, fov: 32, turn: [0, 0, 0], near: [0, 0] }),
    update(delta, _camera, size) {
      const s = control.set, u = paint.uniforms, place = sky(size, s.side); state.clock += delta
      if (!s.found && !s.hold) { const back = Math.acos(1 - 2 * Math.min(1, Math.max(0, s.moon))) / Math.PI; if (Math.abs((state.phase % 2 > 1 ? 2 - state.phase % 2 : state.phase % 2) - back) > 0.02) state.phase = back; state.phase += delta / drift; s.moon = 0.5 - 0.5 * Math.cos(state.phase * Math.PI) }
      const away = place.away(s.moon); (u.uSize!.value as Vector2).set(size.width, size.height); (u.uStar!.value as Vector2).set(place.star.x, size.height - place.star.y)
      ;(u.uAt!.value as Vector3).set(place.star.x + away, size.height - place.star.y - Math.abs(away) * Math.tan(blind.down * rad) / Math.tan(blind.out * rad) * 1, place.r); (u.uHole!.value as Vector2).set(Math.abs(away) * spotShare.wide / 2, Math.abs(away) * spotShare.high / 2)
      u.uFound!.value = damp(u.uFound!.value as number, s.found ? 1 : 0, 5, delta); u.uSeconds!.value = state.clock
    },
    mood: () => ({ gain: 1.25, glow: 0.55 }),
    dispose() { gone = true; picture.dispose(); empty.dispose(); sheet.dispose(); paint.dispose() },
  }
}
