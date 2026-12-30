/**
 * A drop of molten tin in front of the collector mirror, hit twice by a laser. Lengths are micrometres, times are
 * microseconds. The laser comes out of the mirror (towards +z) and the drops fly down (towards -y).
 */
import { AdditiveBlending, BufferAttribute, BufferGeometry, Group, IcosahedronGeometry, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial, Vector3, type PerspectiveCamera } from 'three'
import { chamber, createChamber, createGlow } from './chamber'
import { clamp, mix, seeded, smooth, zoom } from './math'
import { blastRadius, drop, kept, sheetRadius, spacing, yieldOf } from './model'
import { noise } from './noise'
import type { Place, Size } from './places'

export type TinMode = 'slow' | 'play' | 'fast'
export type Outcome = 'good' | 'early' | 'late' | 'askew' | 'round' | 'soon' | 'miss' | 'spent'
export type TinReport = { mode: TinMode; at: number; time: number; slow: number; phase: 'coming' | 'flat' | 'fire' | 'blast'; playing: boolean; yield: number; outcome: Outcome | null; wide: number; shots: number; rate: number }

/** The script for looking slowly: seconds on the screen against microseconds in the machine. */
const reel = { before: 3, coming: 3, flat: 5.4, after: 7.3 }
export const reelSeconds = reel.coming + reel.flat + reel.after
const burst = (s: number) => 0.02 * (Math.exp(s * 0.68) - 1)
export function reelTime(seconds: number) {
  if (seconds < reel.coming) return -reel.before * (1 - seconds / reel.coming)
  if (seconds < reel.coming + reel.flat) return (seconds - reel.coming) / reel.flat * drop.gap
  return drop.gap + burst(seconds - reel.coming - reel.flat)
}
const pace = (seconds: number) => (reelTime(seconds + 0.01) - reelTime(seconds)) / 0.01

export function createTin(detail: number) {
  const group = new Group(), glow = createGlow(), back = createChamber(glow), random = seeded(7); group.add(back.mesh)
  const shared = {
    ...glow, uAt: { value: new Vector3() }, uA: { value: 13.5 }, uFlat: { value: 0 }, uRim: { value: 3.4 }, uSheet: { value: 0.9 }, uBowl: { value: 0 }, uTilt: { value: 0 }, uGrow: { value: 0 }, uWob: { value: 0 }, uSince: { value: 0 },
    uHeat: { value: 0 }, uBurn: { value: 0 }, uPush: { value: 1 },
  }
  const place = /* glsl */ `
    uniform vec3 uAt; uniform float uA, uFlat, uRim, uSheet, uBowl, uTilt, uGrow, uWob, uSince, uPush;
    vec3 lean(vec3 p) { float c = cos(uTilt), s = sin(uTilt); return vec3(p.x, c * p.y - s * p.z, s * p.y + c * p.z); }
    float ragged(float a) { vec3 q = vec3(cos(a), sin(a), 0.); return (cloud(q * 5. + 3.) - .5) * .9 + (cloud(q * 14. + 9.) - .5) * .7 + max(0., cloud(q * 26. + 17.) - .56) * 1.6; }
  `
  const tin = /* glsl */ `
    uniform float uHeat;
    vec3 metal(vec3 n, vec3 v, float shade) {
      vec3 r = reflect(-v, n); float edge = pow(clamp(1. - dot(n, v), 0., 1.), 4.);
      vec3 c = inside(r, 0.) * mix(vec3(.93, .92, .95), vec3(1.), edge);
      // Lamps close by: a long soft panel above and a small cool one below, so the metal reads as liquid.
      c += uLamps * vec3(1., .96, .92) * 1.5 * smoothstep(.72, .93, dot(r, normalize(vec3(-.25, .82, .52)))) + uLamps * vec3(.5, .56, 1.) * .8 * smoothstep(.86, .97, dot(r, normalize(vec3(.55, -.62, .58))));
      c += uLamps * vec3(.62, .66, .82) * (.5 * smoothstep(.80, 1., dot(r, normalize(vec3(-.66, .40, .60)))) + .30 * smoothstep(.93, .99, dot(r, normalize(vec3(-.93, -.10, .32)))) + .07 * smoothstep(-.4, .7, dot(r, vec3(-.7, .5, .5))));
      c *= shade; c += uFire * uFlash * .35 * clamp(-n.z * .6 + .5, 0., 1.);
      return c;
    }
  `
  // ---- the drop, and the sheet it becomes: one skin, from round to flat
  const around = detail < 1 ? 220 : 340, across = detail < 1 ? 64 : 96, points: number[] = [], index: number[] = []
  for (let j = 0; j <= across; j++) for (let i = 0; i <= around; i++) { const v = j / across; points.push(i / around * Math.PI * 2, v + Math.sin(v * Math.PI * 4) * 0.055, 0) }
  for (let j = 0; j < across; j++) for (let i = 0; i < around; i++) { const a = j * (around + 1) + i; index.push(a, a + around + 1, a + 1, a + 1, a + around + 1, a + around + 2) }
  const skin = new BufferGeometry(); skin.setAttribute('position', new BufferAttribute(new Float32Array(points), 3)); skin.setIndex(index)
  const skinPaint = new ShaderMaterial({
    uniforms: { ...shared, uR0: { value: drop.radius } }, side: 2,
    vertexShader: /* glsl */ `${noise}${place} uniform float uR0; varying vec3 vN, vP, vL;
      vec3 skin(float a, float v) {
        float s = sin(3.14159265 * v), side = v < .5 ? 1. : -1.; vec2 d = vec2(cos(a), sin(a));
        float far = uA * (1. + uGrow * .17 * ragged(a) * smoothstep(.5, 1., s));
        float ball = uR0 * sqrt(max(0., 1. - s * s));
        float wave = sin(s * 46. - uWob * 9.) * .5 * (1. - s) + (cloud(vec3(d * s * 3.2, uWob * .3)) - .5) * 5. * smoothstep(1., .7, s);
        float rim = uRim * exp(-pow((s - .965) / .05, 2.)) * (1. + .5 * uGrow * ragged(a + .3));
        float thin = (uSheet + rim) * sqrt(max(0., 1. - pow(s, 24.)));
        float wob = 1. + .05 * sin(uWob * 5.) * (1. - uFlat) * (side * sqrt(max(0., 1. - s * s)));
        float z = mix(side * ball * wob, side * thin + wave * uFlat * .8, uFlat) + uBowl * s * s * uA;
        return lean(vec3(d * far * s, z));
      }
      void main() {
        float a = position.x, v = clamp(position.y, .0005, .9995); vec3 p = skin(a, v), u = skin(a + .012, v) - p, w = skin(a, v + .006) - p;
        vec3 n = cross(w, u); n = length(n) > 1e-9 ? normalize(n) : vec3(0., 0., v < .5 ? 1. : -1.);
        if (v < .003) n = lean(vec3(0., 0., 1.)); if (v > .997) n = lean(vec3(0., 0., -1.));
        vN = n; vL = p; vP = p + uAt; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
      }`,
    fragmentShader: /* glsl */ `${noise}${chamber}${tin} uniform float uBurn, uA; varying vec3 vN, vP, vL;
      void main() {
        vec3 v = normalize(cameraPosition - vP), n = normalize(vN); if (dot(n, v) < 0.) n = -n;
        float r = length(vL.xy), eaten = uBurn * 1.25 - smoothstep(${(drop.mainSpot / 2).toFixed(1)}, ${(drop.mainSpot / 2 + 26).toFixed(1)}, r) * 2.; float grain = cloud(vL * .11) * .6 + cloud(vL * .34) * .4;
        if (grain < eaten) discard;
        vec3 c = metal(n, v, 1.); float hot = uHeat * (.35 + .65 * smoothstep(eaten + .25, eaten, grain)) * mix(mix(.16, 1., exp(-r * r / 5200.)), 1., smoothstep(.1, .5, uBurn));
        c += vec3(.55, .26, 1.) * hot * .55 + vec3(.5) * hot * hot * .12; gl_FragColor = vec4(c, 1.);
      }`,
  })
  const sheet = new Mesh(skin, skinPaint); sheet.frustumCulled = false; group.add(sheet)

  // ---- fingers on the rim, and the droplets that come off them
  const fingers = 46, tube: number[] = [], faces: number[] = [], rows = 16, ring = 10
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= ring; i++) tube.push(j / rows, i / ring * Math.PI * 2, 0)
  for (let j = 0; j < rows; j++) for (let i = 0; i < ring; i++) { const a = j * (ring + 1) + i; faces.push(a, a + 1, a + ring + 1, a + 1, a + ring + 2, a + ring + 1) }
  const finger = new InstancedBufferGeometry(); finger.setAttribute('position', new BufferAttribute(new Float32Array(tube), 3)); finger.setIndex(faces); finger.instanceCount = fingers
  const kind = new Float32Array(fingers * 4); for (let i = 0; i < fingers; i++) kind.set([(i + (random() - 0.5) * 0.7) / fingers * Math.PI * 2, 0.35 + random() * 0.95, 0.7 + random() * 0.7, random()], i * 4)
  finger.setAttribute('kind', new InstancedBufferAttribute(kind, 4))
  const loose = `${noise}${chamber}${tin} uniform float uBurn; varying vec3 vN, vP; varying float vFar, vSeed;
      void main() { if (uBurn > .15 + vSeed * .5 && vFar < ${(drop.mainSpot / 2 + 14).toFixed(1)}) discard; vec3 v = normalize(cameraPosition - vP); gl_FragColor = vec4(metal(normalize(vN), v, 1.) + vec3(.5, .26, 1.) * .6 * uHeat * smoothstep(320., 150., vFar), 1.); }`
  const fingerPaint = new ShaderMaterial({
    uniforms: shared, side: 2,
    vertexShader: /* glsl */ `${noise}${place} attribute vec4 kind; varying vec3 vN, vP; varying float vFar, vSeed;
      void main() {
        float t = position.x, b = position.y, a = kind.x, grown = uGrow * kind.y, reach = 34. * grown;
        float neck = 1. - .55 * sin(clamp(t * 1.15, 0., 1.) * 3.14159), tip = 1. + 1.1 * exp(-pow((t - .9) / .1, 2.));
        float w = 2.1 * kind.z * neck * tip * sqrt(max(0., 1. - pow(t, 14.))) * smoothstep(0., .25, grown);
        float base = uA * (1. + uGrow * .17 * ragged(a)) - 2.;
        vec3 d = vec3(cos(a), sin(a), 0.), e = vec3(-d.y, d.x, 0.), f = vec3(0., 0., 1.), n = e * cos(b) + f * sin(b);
        vec3 p = lean(d * (base + t * reach) + n * w + f * (uBowl * uA * (1. + t * .25)));
        vN = lean(n + d * (t > .9 ? (t - .9) * 9. : 0.)); vP = p + uAt; vFar = base + t * reach; vSeed = kind.w;
        gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
      }`, fragmentShader: loose,
  })
  const crown = new Mesh(finger, fingerPaint); crown.frustumCulled = false; group.add(crown)

  const beads = detail < 1 ? 150 : 320, bead = new InstancedBufferGeometry().copy(new IcosahedronGeometry(1, 2) as unknown as InstancedBufferGeometry); bead.instanceCount = beads
  const birth = new Float32Array(beads * 4), drift = new Float32Array(beads * 4)
  for (let i = 0; i < beads; i++) { birth.set([random() * Math.PI * 2, 0.9 + random() ** 0.8 * 6, 0.8 + random() ** 3 * 3.1, random()], i * 4); drift.set([(random() - 0.5) * 9, 1 + random() * 0.42, (random() - 0.5) * 14, random() * 6.28], i * 4) }
  bead.setAttribute('birth', new InstancedBufferAttribute(birth, 4)); bead.setAttribute('drift', new InstancedBufferAttribute(drift, 4))
  const beadPaint = new ShaderMaterial({
    uniforms: shared,
    vertexShader: /* glsl */ `${noise}${place} attribute vec4 birth, drift; varying vec3 vN, vP; varying float vFar, vSeed;
      float edge(float t) { float k = 1. - t / 16.; return 13.5 + uPush * 86. * t * k * k; }
      void main() {
        float born = birth.y, t = uSince - born, out_ = 86. * uPush * (1. - born / 16.) * max(.05, 1. - 3. * born / 16.) * drift.y + 9.;
        float far = edge(born) + max(0., t) * out_ + 14.; vec3 d = vec3(cos(birth.x), sin(birth.x), 0.), e = vec3(-d.y, d.x, 0.);
        float s = birth.z * smoothstep(0., .35, t) * step(.001, uGrow);
        vec3 c = lean(d * far + e * drift.x * max(0., t) + vec3(0., 0., uBowl * uA + drift.z * max(0., t)));
        vec3 q = position * s * (1. + .22 * sin(t * 9. + drift.w) * vec3(1., -1., .4));
        vN = normalize(position); vP = c + q + uAt; vFar = far; vSeed = birth.w; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
      }`, fragmentShader: loose,
  })
  const spray = new Mesh(bead, beadPaint); spray.frustumCulled = false; group.add(spray)

  // ---- everything that shines: laser beams, fireball, blast wave, and the far drops of the stream, along each line of sight
  const air = new BufferGeometry(); air.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))
  const fire = {
    uAt: shared.uAt, uClock: glow.uClock, uInverse: { value: null as unknown }, uWorld: { value: null as unknown }, uEye: { value: new Vector3() },
    uFirst: { value: 0 }, uMain: { value: 0 }, uGuide: { value: 0 }, uBeamAt: { value: new Vector3() }, uFireAt: { value: new Vector3() }, uSize: { value: 100 }, uHot: { value: 0 }, uEmber: { value: 0 }, uAge: { value: 0 },
    uBlast: { value: 0 }, uShell: { value: 0 }, uStream: { value: new Vector3(0, 0, 0) }, uPixel: { value: 1 }, uSteady: { value: 0 }, uFirstAt: { value: new Vector3() },
  }
  const firePaint = new ShaderMaterial({
    uniforms: fire, transparent: true, depthTest: false, depthWrite: false, blending: AdditiveBlending, defines: { STEPS: detail < 1 ? 20 : 38 },
    vertexShader: /* glsl */ `uniform mat4 uInverse, uWorld; varying vec3 vDir; void main() { vec4 p = uInverse * vec4(position.xy, 1., 1.); vDir = mat3(uWorld) * (p.xyz / p.w); gl_Position = vec4(position.xy, 0., 1.); }`,
    fragmentShader: /* glsl */ `${noise}
      uniform vec3 uEye, uAt, uBeamAt, uFireAt, uStream, uFirstAt; uniform float uClock, uFirst, uMain, uGuide, uSize, uHot, uEmber, uAge, uBlast, uShell, uPixel, uSteady; varying vec3 vDir;
      /* Light scattered out of a beam along z, seen along the ray; it stops at the target. */
      float beam(vec3 o, vec3 d, float wide, float stop) {
        float s2 = max(1e-4, dot(d.xy, d.xy)), t = -dot(o.xy, d.xy) / s2; if (t < 0.) return 0.;
        float miss = length(o.xy + d.xy * t), z = o.z + d.z * t;
        return exp(-pow(miss / wide, 2.)) * smoothstep(stop + wide * .5, stop - wide * .5, z) / max(.8, sqrt(s2)) * smoothstep(-9. * wide - 2600., -400., z);
      }
      void main() {
        vec3 d = normalize(vDir), c = vec3(0.);
        vec3 o = uEye - uBeamAt; float grain = .8 + .4 * cloud(vec3(gl_FragCoord.xy * .01, uClock * 3.));
        if (uGuide > 0.) c += vec3(1., .16, .1) * uGuide * grain * beam(uEye - uFirstAt, d, 34., 1e5) * .5;
        if (uFirst > 0.) { float b = beam(uEye - uFirstAt, d, 30., 6.); c += (vec3(1., .035, .012) * b * .34 + vec3(1., .12, .04) * pow(b, 5.) * .6) * uFirst * grain; }
        if (uMain > 0.) { float b = beam(o, d, 170., 20.); c += (vec3(1., .022, .012) * b * .22 + vec3(1., .07, .035) * pow(b, 6.) * .22) * uMain * grain; }
        // The stream of drops, too small to see from afar, drawn as points of light. y = where the next one is.
        if (uStream.z > 0.) {
          vec3 s = uEye; float s2 = max(1e-4, dot(d.xz, d.xz)), t = -dot(s.xz, d.xz) / s2, y = s.y + d.y * t, off = length(s.xz + d.xz * t);
          float k = (y - uStream.x) / ${spacing.toFixed(1)}, gap = abs(k - floor(k + .5)) * ${spacing.toFixed(1)}, dot_ = max(16., uPixel * t * 1.3);
          float far = length(vec2(off, gap)); float bead = exp(-pow(far / dot_, 2.)), line = exp(-pow(off / dot_, 2.)) * .5;
          c += vec3(.75, .78, 1.) * uStream.z * mix(bead * 1.7, line, uSteady) * step(0., t) * smoothstep(uStream.y - 200., uStream.y + 300., y);
        }
        vec3 e = uEye - uFireAt; float along = -dot(e, d), miss = length(e + d * along);
        // The blast: a thin glowing shell of hydrogen, brightest where one looks along it.
        if (uShell > 0.) {
          float r = uBlast, x = miss / r, ahead = step(0., along + sqrt(max(0., r * r - miss * miss))); vec3 w = normalize(e + d * (along + sqrt(max(0., r * r - miss * miss))));
          float web = cloud(w * 7. + uAge * .6) * .6 + cloud(w * 19. - uAge) * .4, edge = smoothstep(1., .975, x) * ahead;
          float skin = edge * (.05 + .5 * web * web * web + .85 * pow(clamp(x, 0., 1.), 9.) + 1.2 * pow(clamp(x, 0., 1.), 40.)) * (.55 + .8 * web);
          c += (vec3(1., .045, .06) * skin * .8 + vec3(1., .3, .26) * pow(clamp(skin, 0., 1.4), 3.) * .3) * uShell;
        }
        // The fireball.
        float R = uSize * 1.25;
        if (uHot + uEmber > .002 && miss < R && along > -R) {
          float h = sqrt(R * R - miss * miss), t0 = max(0., along - h), dt = (along + h - t0) / float(STEPS), t = t0 + dt * speck(gl_FragCoord.xy + fract(uClock) * 61.); float open = 1.; vec3 sum = vec3(0.);
          for (int i = 0; i < STEPS; i++) {
            vec3 p = (e + d * t) / uSize; p.z += .18; float r = length(p); vec3 w = p / max(r, 1e-3);
            float ray = cloud(w * 4.2 + 7.) * .55 + cloud(w * 11. + 3.) * .45, edge = .42 + .78 * ray * ray + .12 * -w.z;
            float body = smoothstep(edge, edge * .3, r); 
            if (body > .003) {
              float n = cloud(p * 5.2 - w * uAge * 7.) * .6 + cloud(p * 12. - w * uAge * 11.) * .4, dens = body * (.05 + 3.2 * n * n * n);
              vec3 q = p; q.z -= .13; float heat = clamp(uHot * exp(-dot(q, q) * 26.), 0., 1.5), cool = smoothstep(.1, .7, r);
              vec3 glow = mix(vec3(.26, .10, 1.), vec3(1., .05, .30), cool * (1. - .35 * uHot)) * (uHot * .62 + uEmber * .5) + vec3(1., .035, .08) * cool * uEmber * .34 + vec3(.52, .34, 1.) * heat * .9 + vec3(1.) * heat * heat * 1.1;
              float a = 1. - exp(-dens * dt / uSize * 5.5); sum += glow * a * open; open *= 1. - a * .62;
            }
            t += dt;
          }
          c += sum;
        }
        // The heart of it, too bright for any camera.
        float core = uSize * .075; vec3 k = e; k.z += .05 * uSize; along = -dot(k, d); miss = length(k + d * along); c += vec3(.80, .66, 1.) * uHot * (exp(-pow(miss / core, 2.)) * 2.4 + .22 / (1. + pow(miss / (core * 1.4), 2.))) * step(0., along);
        gl_FragColor = vec4(c, 1.);
      }`,
  })
  const shine = new Mesh(air, firePaint); shine.frustumCulled = false; shine.renderOrder = 10; group.add(shine)
  shine.onBeforeRender = (_gl, _scene, camera) => { fire.uInverse.value = camera.projectionMatrixInverse; fire.uWorld.value = camera.matrixWorld; fire.uEye.value.setFromMatrixPosition(camera.matrixWorld); firePaint.uniformsNeedUpdate = true }

  // ---- what happens when
  const state = {
    mode: 'slow' as TinMode, seconds: 1.9, playing: true,
    /** A round of shooting: the time now, when each shot was fired, and what came of it. */
    time: -2.6, first: null as number | null, main: null as number | null, outcome: null as Outcome | null, gain: 0, shots: 0, ended: 0,
    /** How many times slower than life the stream is shown, as a power of ten, and how many drops have passed. */
    power: 6, count: 0, phase: 0,
  }
  const center = new Vector3(), now = { tall: 215, off: 0, flash: 0 }
  /** Everything in the picture follows from the moment and the two shots. */
  function set(t: number, first: number | null, main: number | null) {
    const miss = first === null ? 0 : -drop.speed * first, hit = first !== null && Math.abs(miss) < drop.firstSpot / 2 + drop.radius, push = hit ? 1 - 0.55 * smooth(14, 60, Math.abs(miss)) : 0
    const since = hit && first !== null ? Math.max(0, t - first) : 0, after = main === null ? -1 : t - main, frozen = main === null ? since : Math.min(since, main - (hit ? first! : main)), a = hit ? sheetRadius(since, push) : drop.radius
    const flat = hit ? smooth(0.03, 0.62, since) : 0, tilt = hit ? clamp(miss / 48, -1, 1) * 0.85 * smooth(0, 0.9, since) : 0
    center.set(0, -drop.speed * t, hit ? 46 * since : 0)
    shared.uAt.value.copy(center); shared.uA.value = a; shared.uFlat.value = flat; shared.uTilt.value = tilt; shared.uGrow.value = hit ? smooth(0.35, 3.4, since) : 0; shared.uSince.value = since; shared.uPush.value = push || 1
    shared.uBowl.value = hit ? 0.16 * smooth(0.1, 1.4, since) - 0.05 * smooth(2, 5, since) : 0; shared.uSheet.value = mix(2.6, 0.5, smooth(0.4, 3.2, since)); shared.uRim.value = mix(5, 3.1, smooth(0.4, 3.6, since)); shared.uWob.value = t
    crown.visible = spray.visible = hit && since > 0.3
    // Light
    const kick = first !== null && t >= first ? Math.exp(-(t - first) / 0.05) * smooth(0, 0.004, t - first) : 0, puff = hit && first !== null && t >= first ? smooth(0, 0.03, t - first) * Math.exp(-(t - first) / 0.22) : 0
    const caught = main !== null, target = { radius: hit ? sheetRadius(frozen, push) : drop.radius, tilt: hit ? tilt : 0, flattened: hit && frozen > 0.25 }
    const share = caught ? yieldOf(target) * (target.flattened ? kept(frozen) : 1) : 0, power = caught ? clamp(share / 0.06) : 0, hot = after > 0 ? smooth(0, 0.012, after) * Math.exp(-Math.max(0, after - 0.075) / 0.075) : 0, ember = after > 0 ? smooth(0.01, 0.08, after) * Math.exp(-after / 0.6) : 0
    const bright = Math.sqrt(power)
    fire.uFirst.value = kick * 1.3; fire.uMain.value = after > 0 ? smooth(0, 0.006, after) * smooth(0.14, 0.07, after) : 0; fire.uFirstAt.value.set(0, 0, 0); fire.uBeamAt.value.copy(center)
    if (after > 0) { fire.uFireAt.value.set(center.x, center.y, center.z); fire.uSize.value = (170 + 780 * (1 - Math.exp(-after / 0.035)) + 1500 * after) * mix(0.55, 1, bright); fire.uHot.value = hot * mix(0.35, 1, bright); fire.uEmber.value = ember * mix(0.5, 1, bright); fire.uAge.value = Math.min(1.5, after * 1.6) }
    else { fire.uFireAt.value.set(0, center.y, center.z - a * 0.2 - 8); fire.uSize.value = 46 + 90 * smooth(0, 0.3, since); fire.uHot.value = puff * 0.5; fire.uEmber.value = puff * 0.7; fire.uAge.value = since }
    shared.uHeat.value = after > 0 ? smooth(0, 0.01, after) * 2.2 : puff * 0.35 * (1 - flat); shared.uBurn.value = after > 0 ? smooth(0.004, 0.06, after) : 0
    const gone = after > 0.07; sheet.visible = !(gone && a < drop.mainSpot / 2 + 6) && !(after > 0.1); if (after > 0.1) crown.visible = spray.visible = false
    fire.uBlast.value = after > 0 ? blastRadius(after, 0.1 * mix(0.5, 1, bright)) * 1000 : 0; fire.uShell.value = after > 0 ? smooth(0.04, 0.3, after) * Math.exp(-after / 1.5) * mix(0.5, 1, bright) * 1.15 : 0
    glow.uFlash.value = hot * 0.46 * mix(0.3, 1, bright) + ember * 0.1 + kick * 0.12 + puff * 0.05; glow.uRed.value = 0.22 + kick * 1.4 + fire.uMain.value * 2.4
    now.flash = hot
    // Framing: close to the drop, back a little as it spreads, back again for the fireball, then far enough to see the blast.
    const wide = Math.max(215, a * 3.3); now.tall = after > 0 ? zoom(zoom(wide, 2100, smooth(0, 0.09, after)), 56000, smooth(-1.05, 0.3, Math.log10(Math.max(1e-3, after)))) : wide
    return { hit, miss, share, target, after, a, tilt }
  }

  const report = { yield: 0, wide: 27, slow: 1 }
  function judge(t: number) {
    const { first, main } = state
    if (main !== null) {
      const { hit, target, share, tilt } = set(main + 1e-6, first, main); state.gain = share
      state.outcome = !target.flattened || !hit ? 'round' : Math.abs(tilt) > 0.42 ? 'askew' : target.radius < 150 ? 'early' : target.radius > 214 || main - first! > 5 ? 'late' : 'good'
    } else if (first !== null && Math.abs(-drop.speed * first) >= drop.firstSpot / 2 + drop.radius) state.outcome = first < 0 ? 'soon' : 'miss'
    else if (first !== null && t - first > 9) state.outcome = 'spent'
    else if (first === null && t > 2.6) state.outcome = 'miss'
  }

  const api = {
    group, near: 4, far: 400_000, state,
    onPress: undefined as (() => void) | undefined,
    /** Fires the next shot; `big` skips the first one. */
    fire(big = false) {
      if (state.mode !== 'play' || state.outcome || state.main !== null) return
      const before = state.shots
      if (state.first === null && !big) { state.first = state.time; state.shots++; judge(state.time) }
      else if (big && state.first === null) { if (Math.abs(drop.speed * state.time) < drop.mainSpot / 2) { state.main = state.time; state.shots++; judge(state.time) } }
      else { state.main = state.time; state.shots++; judge(state.time) }
      if (state.shots > before) api.onPress?.()
    },
    enterMode(mode: TinMode) { state.mode = mode; if (mode === 'slow') Object.assign(state, { seconds: 0, playing: true }); else if (mode === 'play') api.again(); else Object.assign(state, { power: 5, count: 0, phase: 0 }) },
    again() { Object.assign(state, { time: -2.6, first: null, main: null, outcome: null, gain: 0, ended: 0 }) },
    seek(seconds: number) { state.seconds = clamp(seconds, 0, reelSeconds - 0.01); state.playing = false },
    tap() { if (state.mode === 'play') { if (state.outcome) { if (state.ended > 1.2) api.again() } else api.fire() } },
    shot(size: Size) {
      const far = smooth(6000, 40000, now.tall), fast = state.mode === 'fast'
      // The slow-motion readout wraps to two rows in English. On short
      // screens see the spreading sheet more face-on in the remaining gap.
      const hand = state.mode === 'play'
      const compact = size.upright && !hand ? 1 - smooth(625, 830, size.height) : 0
      const tall = mix(1.55 + 0.72 * compact, 1.25 + 0.26 * compact, far)
      const sideways = size.low && !hand && !size.upright
      const y = hand ? (size.height < 720 ? 0.63 : 0.56) : 0.51
      return {
        at: center, tall: now.tall * (size.upright ? tall : sideways ? 1.28 : 1),
        yaw: mix(sideways ? 0.8 : 1 - 0.29 * compact, 0.92, far), pitch: mix(0.16, 0.07, far),
        x: size.upright ? 0.5 : size.low ? 0.64 : mix(0.655, 0.62, far), y: size.upright ? y : sideways ? 0.445 : 0.46, fov: 40, pace: fast ? 2.4 : 9,
        turn: [1.1, 0.5, 0.6] as const, near: [-0.5, 0.8] as const,
      }
    },
    update(delta: number, camera: PerspectiveCamera, size: Size) {
      glow.uClock.value = (glow.uClock.value + delta) % 512; fire.uGuide.value = state.mode === 'play' && state.first === null && !state.outcome ? 0.32 : 0
      fire.uPixel.value = 2 * Math.tan(camera.fov * Math.PI / 360) / size.height
      if (state.mode === 'fast') {
        // One loop a second and a half at most; faster than that the eye gets the mean brightness, never a flicker.
        const slow = 10 ** state.power, real = 1e6 / slow, hz = drop.perSecond / slow, steady = smooth(0.35, 0.8, hz)
        state.count += delta * hz; state.phase = (state.phase + delta * real) % (1e6 / drop.perSecond)
        const t = state.phase - 6; set(t + drop.gap, 0, drop.gap); sheet.visible = crown.visible = spray.visible = false
        const lone = 1 - steady, mean = 0.62; center.set(0, -drop.speed * drop.gap, 0); now.tall = 56000
        fire.uFireAt.value.copy(center); fire.uFirst.value *= lone; fire.uMain.value = mix(fire.uMain.value, 0.5, steady); fire.uHot.value = mix(fire.uHot.value, mean, steady); fire.uEmber.value = mix(fire.uEmber.value, 0.5, steady); fire.uSize.value = mix(fire.uSize.value, 1500, steady); fire.uAge.value = steady ? glow.uClock.value * 0.35 : fire.uAge.value
        fire.uShell.value = mix(fire.uShell.value, 0.3, steady); fire.uBlast.value = mix(fire.uBlast.value, 15000, steady); glow.uFlash.value = mix(glow.uFlash.value, 0.48, steady); glow.uRed.value = mix(glow.uRed.value, 2, steady)
        fire.uStream.value.set(-drop.speed * state.phase, center.y, 1); fire.uSteady.value = steady; report.slow = slow; return
      }
      fire.uSteady.value = 0
      if (state.mode === 'slow') {
        if (state.playing) state.seconds = (state.seconds + delta) % reelSeconds
        const t = reelTime(state.seconds), seen = set(t, 0, t >= drop.gap ? drop.gap : null); report.yield = seen.share; report.wide = seen.a * 2; report.slow = 1 / (pace(state.seconds) * 1e-6)
        fire.uStream.value.set(-drop.speed * t, -1e9, smooth(1800, 9000, now.tall)); return
      }
      const { main, first } = state, burning = main !== null ? state.time - main : -1
      const speed = burning >= 0 ? burning < 1.9 ? 0.0136 + burning * 0.68 : 0 : first !== null && !state.outcome ? 0.66 : state.outcome === 'miss' || state.outcome === 'soon' ? 1.6 : 0.72
      state.time += delta * speed; report.slow = speed ? 1 / (speed * 1e-6) : 0
      if (!state.outcome) judge(state.time); else state.ended += delta
      if (state.time > 5.2 && main === null && (state.outcome === 'miss' || state.outcome === 'soon')) state.time = 5.2
      const seen = set(state.time, first, main); report.yield = state.gain; report.wide = seen.a * 2
      if (!seen.hit) { const y = center.y; center.y = clamp(y, -60, 60); if (main === null) now.tall = 420 }
      fire.uStream.value.set(-drop.speed * state.time, -1e9, smooth(1800, 9000, now.tall))
    },
    read(): TinReport {
      const t = state.mode === 'slow' ? reelTime(state.seconds) : state.time, slowed = state.mode === 'slow'
      const main = slowed ? t >= drop.gap ? drop.gap : null : state.main, first = slowed ? t >= 0 ? 0 : null : state.first
      return { mode: state.mode, at: state.seconds, time: t, slow: report.slow, phase: main !== null ? t - main < 0.2 ? 'fire' : 'blast' : first !== null && t >= first ? 'flat' : 'coming', playing: state.playing, yield: report.yield, outcome: state.outcome, wide: report.wide, shots: state.shots, rate: state.count }
    },
    dispose() { back.dispose(); for (const one of [skin, finger, bead, air]) one.dispose(); for (const one of [skinPaint, fingerPaint, beadPaint, firePaint]) one.dispose() },
  }
  return api satisfies Place & Record<string, unknown>
}
export type Tin = ReturnType<typeof createTin>
