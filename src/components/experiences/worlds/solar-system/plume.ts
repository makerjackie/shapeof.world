import * as T from 'three'

/** Four illustrative sources along the south polar fissures. Local space follows the ice, not the camera. */
export function iceJets() {
  let seed = 431
  const random = () => (seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296
  const count = 6800, vents = new Float32Array(count * 3), launch = new Float32Array(count * 4)
  for (let n = 0; n < count; n++) {
    const band = (n % 4 - 1.5) * .086
    const vent = (n % 5 - 2) * .061
    const x = (random() - .5) * .032 + vent + band * .36, z = band + (random() - .5) * .019
    vents.set([x, -Math.sqrt(1 - x * x - z * z), z], n * 3)
    launch.set([random(), random() * 6.283185, random() ** 2, random()], n * 4)
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.BufferAttribute(vents, 3))
  geometry.setAttribute('launch', new T.BufferAttribute(launch, 4))
  const material = new T.ShaderMaterial({
    transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uPower: { value: 1 }, uPixels: { value: 1 } },
    vertexShader: /* glsl */`
      #include <common>
      #include <logdepthbuf_pars_vertex>
      uniform float uTime, uPixels, uPower;
      attribute vec4 launch;
      varying vec4 vJet;
      void main() {
        float age = fract(launch.x + uTime * (.093 + .068 * launch.w));
        float t = age * (1.5 - .62 * age), speed = .35 + 1.03 * launch.w;
        vec2 spread = vec2(cos(launch.y), sin(launch.y)) * (.016 + .43 * launch.z);
        vec3 jet = position * vec3(1.96, 1., 1.96) + vec3(spread.x, -.13, spread.y);
        vec3 p = position + jet * speed * t;
        vec4 mv = modelViewMatrix * vec4(p, 1.);
        gl_Position = projectionMatrix * mv;
        vec3 dir = mat3(modelViewMatrix) * jet;
        vec2 tangent = dir.xy * mv.z - mv.xy * dir.z;
        float spreadness = .037 + age * .21 + .092 * launch.z;
        gl_PointSize = clamp(uPixels * spreadness, 1.5, 76.);
        float opacity = (.032 + .026 * launch.z) * smoothstep(0., .03, age) * (1. - smoothstep(.0, .85, age));
        vJet = vec4(tangent / max(length(tangent), 1e-10), opacity * uPower, launch.z);
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: /* glsl */`
      #include <common>
      #include <logdepthbuf_pars_fragment>
      varying vec4 vJet;
      void main() {
        #include <logdepthbuf_fragment>
        vec2 d = (gl_PointCoord * 2. - 1.) * vec2(1., -1.);
        float across = dot(vec2(-vJet.y, vJet.x), d);
        float falloff = dot(d, d) * 4.5 + across * across * mix(82., 3., vJet.w);
        gl_FragColor = vec4(.72, .84, .99, vJet.z * exp(-falloff));
      }`,
  })
  const points = new T.Points(geometry, material)
  points.frustumCulled = false
  points.renderOrder = 2
  return points
}
