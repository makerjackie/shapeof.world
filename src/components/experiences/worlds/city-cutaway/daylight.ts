import * as T from 'three'
import { overcast as cloud, twilight } from './light-cycle'
import { texture } from './workshop'

/** A fixed sun, a fixed shadow camera and a fixed PCF kernel. Rotating the
 * kernel by screen-pixel noise makes the edge crawl across a moving view
 * even if the shadow map itself is cached. Keep the rotation constant. */
export function anchorShadows(scene: T.Scene) {
  const chunk = T.ShaderChunk.shadowmap_pars_fragment
    .replaceAll('interleavedGradientNoise( gl_FragCoord.xy )', '0.146')
  const seen = new Set<T.Material>()
  scene.traverse(o => {
    if (!(o instanceof T.Mesh) || !o.receiveShadow || seen.has(o.material)) return
    const mat: T.Material = o.material
    seen.add(mat)
    const compile = mat.onBeforeCompile, key = mat.customProgramCacheKey()
    mat.customProgramCacheKey = () => key + '|sun'
    mat.onBeforeCompile = (program, renderer) => {
      compile.call(mat, program, renderer)
      program.fragmentShader = program.fragmentShader.replace('#include <shadowmap_pars_fragment>', chunk)
    }
  })
}

/** Mid-morning sun over the near-left corner of the block. The shadow map
 * holds everything that stands still and is drawn once. */
export function daylight(scene: T.Scene, renderer: T.WebGLRenderer, mobile: boolean) {
  const sky = new T.Mesh(new T.SphereGeometry(900, 24, 14), new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, toneMapped: false, uniforms: { cloud, twilight },
    vertexShader: `
      varying vec3 ray;
      void main() {
        ray = position;
        vec4 p = projectionMatrix * viewMatrix * vec4(position + cameraPosition, 1.);
        gl_Position = p.xyww;
      }
    `,
    fragmentShader: `
      varying vec3 ray;
      uniform float cloud, twilight;
      float dither(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))) - .5; }
      void main() {
        vec3 dir = normalize(ray);
        float y = dir.y;
        vec3 paper = vec3(.905,.876,.818), haze = vec3(.862,.89,.884), blue = vec3(.475,.683,.81);
        vec3 c = mix(paper, haze, smoothstep(-.42, -.03, y));
        c = mix(c, blue, smoothstep(-.06, .62, y));
        vec3 wet = mix(vec3(.63,.70,.755), vec3(.227,.337,.473), smoothstep(-.32, .47, y));
        // Last peach light at the horizon, blue-violet in the zenith.
        vec3 dusk = mix(vec3(.578,.549,.678), vec3(.246,.233,.464), smoothstep(-.51,-.12,y));
        float horizon = .018 + .035*dir.x;
        dusk += vec3(.365,.172,.081)*exp(-abs(y-horizon)*13.);
        dusk = mix(dusk,vec3(.078,.118,.362),smoothstep(-.027,.215,y));
        c = mix(mix(c,wet,cloud),dusk,twilight);
        gl_FragColor = vec4(c + dither(gl_FragCoord.xy) / 255., 1.);
        #include <colorspace_fragment>
      }
    `,
  }))
  sky.name = 'Morning sky'
  sky.frustumCulled = false
  // Its vertex shader puts it at the far plane. Test against the opaque
  // cut face first so a close-up doesn't shade a whole hidden sky.
  sky.renderOrder = 1000
  scene.add(sky)

  // Bright sky, a white horizon and two soft clouds, for paint and steel.
  const dome = texture(256, 128, c => {
    const g = c.createLinearGradient(0, 0, 0, 128)
    for (const [at, ink] of [[0,'#7fb0d6'],[.34,'#cfe3ee'],[.49,'#fbf8f0'],[.52,'#d9d2c4'],[.7,'#b9ad9b'],[1,'#9d9282']] as const) g.addColorStop(at, ink)
    c.fillStyle = g; c.fillRect(0, 0, 256, 128)
    c.filter = 'blur(5px)'
    c.fillStyle = '#ffffff'
    c.fillRect(24, 26, 62, 12); c.fillRect(150, 36, 74, 9)
    c.fillStyle = '#7d8a90'
    for (let i = 0; i < 14; i++) c.fillRect(i * 19, 56 - (i * 37 % 11), 11, 10)
  })
  dome.mapping = T.EquirectangularReflectionMapping
  const baker = new T.PMREMGenerator(renderer)
  const env = baker.fromEquirectangular(dome)
  scene.environment = env.texture
  scene.environmentIntensity = .62
  dome.dispose()
  baker.dispose()

  const fill = new T.HemisphereLight(0xdcecf5, 0xb59f84, 1.55)
  const sun = new T.DirectionalLight(0xfff0d8, 3.3)
  sun.position.set(-46, 88, 74)
  sun.target.position.set(10, -4, -14)
  sun.castShadow = true
  const s = sun.shadow
  s.mapSize.setScalar(mobile ? 2048 : 4096)
  Object.assign(s.camera, { left:-88, right:88, top:62, bottom:-62, near:10, far:260 })
  s.bias = -.0006
  s.normalBias = .07
  s.radius = 1.65
  // Snap the projected world origin to a texel centre once. A change of
  // lens, display density or screen orientation never moves this lattice.
  sun.updateMatrixWorld()
  sun.target.updateMatrixWorld()
  s.camera.updateProjectionMatrix()
  s.updateMatrices(sun)
  const origin = new T.Vector3().project(s.camera)
  const snap = (p: number, span: number) => {
    const px = (p * .5 + .5) * s.mapSize.x
    return (px - Math.floor(px) - .5) * span / s.mapSize.x
  }
  const dx = snap(origin.x, 176), dy = snap(origin.y, 124)
  s.camera.left += dx; s.camera.right += dx
  s.camera.top += dy; s.camera.bottom += dy
  s.camera.updateProjectionMatrix()
  scene.add(fill, sun, sun.target)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  renderer.shadowMap.autoUpdate = false

  // The block rests on a plain table the colour of the sky's foot.
  const rest = new T.Mesh(new T.PlaneGeometry(420, 260), new T.ShaderMaterial({
    transparent: true, depthWrite: false, toneMapped: false, uniforms: { cloud, twilight },
    vertexShader: 'varying vec2 p; void main(){ p = position.xy; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); gl_Position.z = .999999*gl_Position.w; }',
    fragmentShader: `
      varying vec2 p;
      uniform float cloud, twilight;
      void main() {
        vec2 d = max(vec2(0.), abs(p - vec2(3., 1.)) - vec2(68., 22.));
        float near = exp(-length(d) * .19), far = exp(-length(d - vec2(4., 0.)) * .045);
        gl_FragColor = vec4(vec3(.17,.135,.10), (near * .5 + far * .2) * (1. - .35 * cloud));
        #include <colorspace_fragment>
      }
    `,
  }))
  rest.rotation.x = -Math.PI / 2
  rest.position.set(10, -24.05, -14)
  rest.renderOrder = -900
  scene.add(rest)

  return {
    shade() { renderer.shadowMap.needsUpdate = true },
    update(weather: number, dusk: number) {
      // The low blue sky replaces the direct beam. Keep the direction
      // and shadow map fixed throughout the change in weather.
      sun.intensity = 3.3 - 1.91*weather - 2.47*dusk
      sun.color.setRGB(1.-.23*weather-.10*dusk,.87-.09*weather-.30*dusk,.69+.31*weather+.07*dusk)
      fill.intensity = 1.55 + .56*weather - .12*dusk
      fill.color.setRGB(.716-.121*weather-.35*dusk,.84-.072*weather-.39*dusk,.914+.086*weather+.053*dusk)
      fill.groundColor.setRGB(.462-.15*weather-.284*dusk,.347+.027*weather-.152*dusk,.231+.249*weather+.207*dusk)
      scene.environmentIntensity = .62 - .144*weather - .417*dusk
    },
    dispose() { env.dispose() },
  }
}
