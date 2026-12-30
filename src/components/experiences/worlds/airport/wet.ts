import * as T from 'three'
import { vec } from './craft'

/** Things drawn a second time, upside down, for the water on the ground. */
export const MIRRORED = 2

export function mirrored(...roots: T.Object3D[]) {
  for (const root of roots) root.traverse(node => node.layers.enable(MIRRORED))
}

const noise = `
float wetHash(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
float wetNoise(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(wetHash(i), wetHash(i + vec2(1.,0.)), f.x), mix(wetHash(i + vec2(0.,1.)), wetHash(i + vec2(1.,1.)), f.x), f.y);
}
float puddles(vec2 p){
  float n = wetNoise(p * .071) * .54 + wetNoise(p * .213 + 7.3) * .3 + wetNoise(p * .83 + 2.1) * .16;
  return smoothstep(.46, .68, n);
}`

/** A shower has just passed. The standing water lies in the plane y = 0, so one
 * extra view from below the apron, at a fraction of the size, serves every
 * puddle. It shares the screen's tone curve: the same shader programs draw both
 * views, and the result is blended in after tone mapping. */
export function wetGround(renderer: T.WebGLRenderer, scene: T.Scene) {
  const target = new T.WebGLRenderTarget(8, 8)
  target.texture.colorSpace = T.SRGBColorSpace
  Object.assign(target, { isXRRenderTarget: true })
  const eye = new T.PerspectiveCamera()
  eye.layers.set(MIRRORED)
  const uniforms = { mirrorMap: { value: target.texture }, mirrorMatrix: { value: new T.Matrix4() }, wetness: { value: 0 }, gloss: { value: 0 } }
  const plane = new T.Plane(), clip = new T.Vector4(), q = new T.Vector4()
  const look = vec(), bias = new T.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1)

  /** Ground that shows the mirror cannot be drawn into it as well. */
  const mirrors = new Set<T.Material>()
  let lit = false

  function soak(material: T.Material) {
    mirrors.add(material)
    material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, uniforms)
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec4 vMirror; varying vec3 vGround; uniform mat4 mirrorMatrix;')
        .replace('#include <fog_vertex>', '#include <fog_vertex>\nvec4 onGround = modelMatrix * vec4(transformed, 1.); vGround = onGround.xyz; vMirror = mirrorMatrix * onGround;')
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec4 vMirror; varying vec3 vGround; uniform sampler2D mirrorMap; uniform float wetness;' + noise)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
          float rain = wetness * (1. - smoothstep(24., 28., vGround.x) * (1. - smoothstep(99., 103., vGround.x)));
          float pool = rain * puddles(vGround.xz);
          roughnessFactor = mix(roughnessFactor * (1. - .3 * rain), .16, pool);
          diffuseColor.rgb *= 1. - .2 * rain - .16 * pool;`)
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(mix(normal, nonPerturbedNormal, pool));')
        .replace('#include <colorspace_fragment>', `
          if (wetness > .01) {
            float graze = 1. - clamp(normalize(cameraPosition - vGround).y, 0., 1.);
            // Water is dark from above and a mirror from the side. The film between
            // the puddles does the same with a rougher, dimmer image.
            float fresnel = graze * graze * graze;
            float shine = rain * mix(.03 + .5 * fresnel, .05 + .88 * fresnel, pool);
            vec2 at = vMirror.xy / vMirror.w;
            float blur = mix(.026, .0024, pool);
            at.x += (wetNoise(vGround.xz * 2.7) - .5) * blur;
            vec3 seen = vec3(0.);
            for (int i = -2; i <= 2; i++)
              seen += pow(texture2D(mirrorMap, clamp(at + vec2(0., float(i) * blur), .002, .998)).rgb, vec3(2.2));
            gl_FragColor.rgb = mix(gl_FragColor.rgb, seen * .2, shine);
          }
          #include <colorspace_fragment>`)
    }
    material.customProgramCacheKey = () => 'airport-wet'
  }

  /** The hall floor is dry, but it is swept and polished every night. */
  function polish(material: T.Material) {
    mirrors.add(material)
    material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, uniforms)
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec4 vMirror; varying vec3 vGround; uniform mat4 mirrorMatrix;')
        .replace('#include <fog_vertex>', '#include <fog_vertex>\nvec4 onGround = modelMatrix * vec4(transformed, 1.); vGround = onGround.xyz; vMirror = mirrorMatrix * onGround;')
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec4 vMirror; varying vec3 vGround; uniform sampler2D mirrorMap; uniform float gloss;')
        .replace('#include <colorspace_fragment>', `
          if (gloss > .01) {
            float graze = 1. - clamp(normalize(cameraPosition - vGround).y, 0., 1.);
            vec2 at = vMirror.xy / vMirror.w;
            vec3 seen = vec3(0.);
            for (int i = -2; i <= 2; i++)
              seen += pow(texture2D(mirrorMap, clamp(at + vec2(float(i) * .0011, float(i) * .0044), .002, .998)).rgb, vec3(2.2));
            gl_FragColor.rgb = mix(gl_FragColor.rgb, seen * .2, gloss * (.1 + .62 * graze * graze * graze));
          }
          #include <colorspace_fragment>`)
    }
    material.customProgramCacheKey = () => 'airport-polished'
  }

  return {
    soak, polish,
    ready() {
      scene.traverse(node => {
        if ((node as T.Light).isLight) node.layers.enable(MIRRORED)
        if (node instanceof T.Mesh && mirrors.has(node.material)) node.layers.disable(MIRRORED)
      })
    },
    render(camera: T.PerspectiveCamera, width: number, height: number, amount: number, indoors: number | null) {
      uniforms.wetness.value = amount
      uniforms.gloss.value = +(indoors !== null)
      if (amount < .01 && indoors === null) return
      const level = indoors ?? 0
      const w = Math.max(8, Math.round(width)), h = Math.max(8, Math.round(height))
      if (target.width !== w || target.height !== h) target.setSize(w, h)
      eye.position.copy(camera.position); eye.position.y = 2 * level - eye.position.y
      camera.getWorldDirection(look); look.y *= -1; look.add(eye.position)
      eye.up.set(0, 1, 0).applyQuaternion(camera.quaternion); eye.up.y *= -1
      eye.lookAt(look)
      eye.updateMatrixWorld()
      eye.projectionMatrix.copy(camera.projectionMatrix)
      eye.projectionMatrixInverse.copy(camera.projectionMatrixInverse)
      if (indoors !== null) {
        // Whatever hangs below the hall floor must not block the mirror. Tilt the
        // near plane onto the floor itself, as in Lengyel's oblique clipping.
        plane.set(look.set(0, 1, 0), -level).applyMatrix4(eye.matrixWorldInverse)
        clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant)
        const e = eye.projectionMatrix.elements
        q.set((Math.sign(clip.x) + e[8]) / e[0], (Math.sign(clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14])
        clip.multiplyScalar(2 / clip.dot(q))
        e[2] = clip.x; e[6] = clip.y; e[10] = clip.z + 1; e[14] = clip.w
      }
      uniforms.mirrorMatrix.value.copy(bias).multiply(eye.projectionMatrix).multiply(eye.matrixWorldInverse)
      const shadows = renderer.shadowMap.autoUpdate
      renderer.shadowMap.autoUpdate = false
      renderer.setRenderTarget(target)
      renderer.clear()
      // The sun's shadows are drawn with the first picture, just after this. Nothing can be lit before that.
      if (lit) renderer.render(scene, eye)
      lit = true
      renderer.setRenderTarget(null)
      renderer.shadowMap.autoUpdate = shadows
    },
    dispose() { target.dispose() },
  }
}
