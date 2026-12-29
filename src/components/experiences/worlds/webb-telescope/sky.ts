import * as T from 'three'

/** NASA SVS Deep Star Maps. The same directions light the mirror and the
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
        tint = vec3(1. + .24*w, 1., 1. - .23*w) * (.135 + .96 * pow(t, 1.12));
        radius = (.55 + t * t * .87) * dpr;
        gl_PointSize = 2. + radius * 4.;
      }
    `,
    fragmentShader: `
      varying vec3 tint;
      varying float radius;
      void main(){
        vec2 d = (gl_PointCoord - .5) * (4. + 2. / radius);
        float r = dot(d,d);
        gl_FragColor = vec4(tint * (exp(-r * 1.74) + .125 * exp(-r * .62)), 1.);
      }
    `,
  })
  const stars = new T.Points(geometry, material)
  stars.name = 'Hipparcos and Tycho star field'
  stars.frustumCulled = stars.visible = false
  stars.renderOrder = 9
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
        const k = (y >> 1) * 2048 + (x >> 1)
        data[k] = Math.max(data[k], Math.floor(55 + level * 200))
      }
      geometry.setAttribute('position', new T.BufferAttribute(position, 3))
      geometry.setAttribute('light', new T.BufferAttribute(light, 2))
      starMap.needsUpdate = true
      stars.visible = true
      redraw()
    }).catch(() => { /* Still allow folding the telescope with no sky map. */ })
  return {
    stars, starMap,
    resize(scale: number) { material.uniforms.dpr.value = scale },
    dispose() { controller.abort(); geometry.dispose(); material.dispose(); starMap.dispose() },
  }
}
