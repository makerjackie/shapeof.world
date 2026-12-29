import * as T from 'three'

export const skyRotation = () => new T.Quaternion().setFromEuler(new T.Euler(.48,-1.76,.66,'YXZ'))
  .multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0), -43 * Math.PI / 180))

/** Yale BSC5 and SAO. The same directions light the mirror and the
 * point sources in the background, independent of the camera's translation. */
export function sky(redraw: () => void) {
  const data = new Uint8Array(2048 * 1024)
  const starMap = new T.DataTexture(data, 2048, 1024, T.RedFormat)
  starMap.wrapS = T.RepeatWrapping
  starMap.generateMipmaps = true
  starMap.minFilter = T.LinearMipmapLinearFilter
  starMap.magFilter = T.LinearFilter
  starMap.needsUpdate = true
  const geometry = new T.BufferGeometry()
  const material = new T.ShaderMaterial({
    uniforms: { dpr: { value: 1 } },
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    vertexShader: `
      attribute vec2 light;
      uniform float dpr;
      varying vec3 tint;
      varying float radius;
      void main(){
        vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.);
        gl_Position = p.xyww;
        float t = light.x, w = light.y;
        tint = vec3(1. + .24*w, 1., 1. - .23*w) * (.193 + .795 * pow(t, 1.61));
        radius = (.701 + .77*t*t) * dpr;
        gl_PointSize = 2. + radius * 4.;
      }
    `,
    fragmentShader: `
      varying vec3 tint;
      varying float radius;
      void main(){
        vec2 d = (gl_PointCoord - .5) * (4. + 2. / radius);
        float r = dot(d,d);
        gl_FragColor = vec4(tint * (exp(-r * 1.6) + .104 * exp(-r * .32)), 1.);
      }
    `,
  })
  const stars = new T.Points(geometry, material)
  stars.name = 'Yale BSC5 and SAO star field'
  stars.frustumCulled = stars.visible = false
  stars.renderOrder = 9
  // Diffuse starlight, in the same frame as the point catalogue. Keep
  // translation out of both vertex programs, also when the camera pulls back.
  const band = new T.TextureLoader().load(new URL('./art/band.webp', import.meta.url).href, redraw)
  band.wrapS = T.RepeatWrapping
  const haze = new T.ShaderMaterial({
    uniforms: { light: {value:band} },
    depthWrite: false, side: T.BackSide,
    vertexShader: `
      varying vec3 ray;
      void main() {
        ray = position;
        vec4 p = projectionMatrix * vec4(mat3(viewMatrix)*mat3(modelMatrix)*position,1.);
        gl_Position = p.xyww;
      }
    `,
    fragmentShader: `
      uniform sampler2D light;
      varying vec3 ray;
      void main() {
        vec3 d = normalize(ray);
        vec2 at = vec2(.5-atan(d.x,d.z)/6.2831853, .5+asin(d.y)/3.14159265);
        vec3 field = texture2D(light,at).rgb;
        gl_FragColor = vec4(vec3(.011,.011,.018)+field*field*.136,1.);
      }
    `,
  })
  const veil = new T.Mesh(new T.SphereGeometry(1,32,20),haze)
  veil.frustumCulled = false
  veil.renderOrder = 8
  veil.quaternion.copy(skyRotation())
  const background = new T.Group()
  background.add(veil,stars)
  const controller = new AbortController()
  void fetch(new URL('./art/sky.bin', import.meta.url), { signal: controller.signal })
    .then(response => response.ok ? response.arrayBuffer() : null)
    .then(bytes => {
      if (controller.signal.aborted || !bytes) return
      const list = new Uint32Array(bytes)
      const position = new Float32Array(list.length * 3), light = new Float32Array(list.length * 2)
      for (const [i, bits] of list.entries()) {
        const x = bits & 4095, y = (bits >> 12) & 2047
        const a = Math.PI * ((x + .5) / 2048 - 1), b = Math.PI * ((y + .5) / 2048 - .5)
        const level = ((bits >> 23) & 63) / 63
        position[i * 3] = Math.cos(b) * Math.sin(a)
        position[i * 3 + 1] = Math.sin(b)
        position[i * 3 + 2] = Math.cos(b) * Math.cos(a)
        light[i * 2] = level
        light[i * 2 + 1] = ((bits >>> 29) - 3) / 4
        // Only the brightest stars survive the exposure on the gold.
        // The background still draws the entire catalogue.
        if (level < 47 / 63) continue
        const k = (y >> 1) * 2048 + (x >> 1)
        data[k] = Math.max(data[k], Math.floor(160 + level * 95))
      }
      geometry.setAttribute('position', new T.BufferAttribute(position, 3))
      geometry.setAttribute('light', new T.BufferAttribute(light, 2))
      starMap.needsUpdate = true
      stars.visible = true
      redraw()
    }).catch(() => { /* Still allow folding the telescope with no sky map. */ })
  return {
    background, starMap,
    resize(scale: number) { material.uniforms.dpr.value = scale },
    dispose() {
      controller.abort()
      for (const resource of [geometry, material, starMap, band, veil.geometry, haze]) resource.dispose()
    },
  }
}
