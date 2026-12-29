/**
 * A sky at dusk to find your own blind spot with, over the roofs of the same street as before. Everything is placed in pixels: what matters is the ratio of the moon's distance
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
      void main() {
        vec2 p = vUv * uSize; float unit = max(uSize.x, uSize.y);
        // Dusk over the same old street, after the rain: blue above, the last rose light along the roofs.
        float v = vUv.y, x = p.x / unit; vec3 c = mix(vec3(.170, .088, .078), vec3(.052, .050, .088), smoothstep(.10, .42, v)); c = mix(c, vec3(.0085, .017, .046), smoothstep(.34, 1., v));
        float band = clouds(vec3(p / unit * vec2(2.4, 11.) + 3., 2.)); c += vec3(.075, .034, .030) * smoothstep(.46, .78, band) * smoothstep(.62, .14, v); c += vec3(.008, .012, .024) * smoothstep(.44, .75, band) * smoothstep(.3, .8, v);
        // The first stars, high up.
        { float cell = 58.; vec2 g = floor(p / cell), f = fract(p / cell) - .5, o = vec2(hash2(g + 9.), hash2(g + 36.)) - .5; float h = hash2(g + 77.), d = length(f - o * .8) * cell; c += vec3(.95, .92, .85) * exp(-d * d / 1.2) * pow(h, 7.) * 1.7 * smoothstep(.45, .9, v); }
        // The trail of an aeroplane runs across, behind the moon, still in the sun.
        vec2 way = normalize(vec2(1., .055)), rel = p - uAt.xy; float off = dot(rel, vec2(-way.y, way.x)), along = dot(rel, way), wide = 1.6 + 1.6 * cloud(vec3(along * .03, 2., 1.)); c += vec3(.86, .50, .40) * exp(-off * off / (wide * wide)) * (.62 + .3 * cloud(vec3(along * .02, 5., 1.)));
        c += vec3(.27, .22, .17) * exp(-length(rel) / uAt.z * 1.05) * (1. - uFound * .7);
        vec4 m = moon(p, uAt.xy, uAt.z); c = mix(c, m.rgb * m.rgb * 1.55, m.a * (1. - uFound));
        // Found: the hole at its true size next to the distance, with full moons lined up in it.
        float e = length(rel / uHole), edge = length(rel) * abs(e - 1.) / max(e, .01); c = mix(c, vec3(.0025), uFound * smoothstep(1.02, .97, e)); c += vec3(1., .62, .22) * uFound * exp(-edge * edge / 2.6) * 1.4;
        float little = uHole.x * 2. * ${(0.52 / blind.wide).toFixed(4)}, n = floor(${blind.wide} / .52), row = floor(rel.x / little + n * .5); if (row >= 0. && row < n) { vec4 q = moon(p, uAt.xy + vec2((row + .5 - n * .5) * little, 0.), little * .47); c = mix(c, q.rgb * q.rgb * 1.3, q.a * uFound); }
        // Far towers with their lights on, then the old roofs, and a string of bulbs between them.
        { float n = x * 30., k = floor(n), f = n - k, tall = .105 + .115 * hash2(vec2(k, 3.)) * step(.3, hash2(vec2(k, 8.))); float in_ = step(v, tall) * step(.05, f) * step(f, .95); vec2 w = vec2(f * 6., v * uSize.y / unit * 170.), g = floor(w), q = w - g; c = mix(c, vec3(.034, .034, .060), in_ * .88); c += vec3(1., .70, .36) * .30 * in_ * step(.66, hash2(g + k * 7.)) * step(.22, q.x) * step(q.x, .78) * step(.25, q.y) * step(q.y, .75); }
        for (int i = 0; i < 2; i++) {
          float n = i == 0 ? 6.3 : 3.6, s0 = i == 0 ? 2.3 : 5.6, at = x * n + s0, k = floor(at), f = at - k, u = abs(f - .5) * 2., tall = hash2(vec2(k, s0)), foot = (i == 0 ? .070 : .034) + .022 * tall, top = foot + (i == 0 ? .050 : .074) * pow(1. - u, 1.5) + .010 * smoothstep(.70, 1., u);
          float in_ = smoothstep(.0016, -.0016, v - top); vec3 dark = i == 0 ? vec3(.0125, .0115, .0180) : vec3(.0048, .0044, .0070); dark += vec3(.10, .045, .036) * smoothstep(.0055, .0, top - v) * (i == 0 ? .8 : .5);
          // Paper windows under the eaves.
          vec2 w = vec2(f * (i == 0 ? 9. : 15.), (foot - v) / (i == 0 ? .021 : .026)), g = floor(w), q = w - g; float lit = step(.55, hash2(vec2(k * 3. + g.x, g.y + s0))) * step(0.35, w.y) * step(.13, q.x) * step(q.x, .87) * step(.12, q.y) * step(q.y, .88) * step(.10, f) * step(f, .90); dark += vec3(1., .56, .22) * lit * (i == 0 ? .30 : .42) * (.7 + .5 * hash2(g + k));
          c = mix(c, dark, in_);
          if (i == 0) { float t = x * 2.3 + .35, r = fract(t) * 2. - 1., line = (.118 + .046 * r * r) * uSize.y; float bulb = t * 11.; vec2 b = vec2((fract(bulb) - .5) * unit / 25.3, p.y - line); float d = length(b); c = mix(c, vec3(.006, .006, .010), smoothstep(1.3, .4, abs(p.y - line - 3.)) * .7); c += vec3(1., .72, .38) * (exp(-d * d / 7.) * 2.6 + exp(-d / 6.) * .34); }
        }
        // The paper lantern to look at. Its flame is the spot.
        { vec2 s = p - uStar; float R = uAt.z * .50, sway = sin(uSeconds * .9) * .05; vec2 q = s / R - vec2(0., .62); q.x -= sway * (q.y + .6); float w = mix(.56, .84, smoothstep(-1., .35, q.y)); w *= sqrt(max(0., 1. - pow(max(0., (q.y - .35) / .75), 2.4)));
          float in_ = smoothstep(.05, -.05, abs(q.x) - w) * smoothstep(-1.06, -.98, q.y) * smoothstep(1.12, 1.04, q.y), heat = exp(-dot(q + vec2(0., .62), q + vec2(0., .62)) * .85), fold = .84 + .16 * abs(cos(q.x / max(w, .05) * 4.7)); vec3 paper = mix(vec3(.62, .135, .030), vec3(1.7, .86, .32), heat) * fold; float pulse = 1. + .05 * sin(uSeconds * 2.2);
          c = mix(c, paper * pulse, in_ * .97); float d = length(s); c += vec3(1., .56, .20) * (exp(-d / (R * 1.5)) * .24 + exp(-d * d / (R * R * .030)) * 3.4) * pulse; }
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
