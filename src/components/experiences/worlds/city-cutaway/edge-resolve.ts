import * as T from 'three'

/** Multisampling covers a triangle's perimeter, but not the highlights
 * inside a pixel. Find one-pixel ridges and steps after the MSAA resolve.
 * Exchange coverage only across high-contrast pixel boundaries. No
 * history, projection jitter or camera-speed dependent changes of focus. */
export function edgeResolve(renderer: T.WebGLRenderer) {
  const source = { value: new T.FramebufferTexture(1, 1) }
  const material = new T.ShaderMaterial({
    uniforms: { source },
    depthTest: false, depthWrite: false, toneMapped: false,
    vertexShader: 'void main(){ gl_Position = vec4(position, 1.); }',
    fragmentShader: `
      uniform sampler2D source;
      float luma(vec3 c) { return dot(c,vec3(.2126,.7152,.0722)); }
      // The same flux crosses a shared edge in both directions. An
      // isolated bright ridge redistributes coverage without losing light.
      vec3 exchange(vec3 delta) {
        return .158*smoothstep(.038,.194,abs(luma(delta)))*delta;
      }
      void main() {
        ivec2 p = ivec2(gl_FragCoord.xy), hi = textureSize(source,0)-1;
        vec3 c = texelFetch(source,p,0).rgb;
        vec3 w = texelFetch(source,max(p-ivec2(1,0),ivec2(0)),0).rgb;
        vec3 e = texelFetch(source,min(p+ivec2(1,0),hi),0).rgb;
        vec3 n = texelFetch(source,min(p+ivec2(0,1),hi),0).rgb;
        vec3 s = texelFetch(source,max(p-ivec2(0,1),ivec2(0)),0).rgb;
        gl_FragColor = vec4(c + exchange(w-c)+exchange(e-c)+exchange(n-c)+exchange(s-c),1.);
      }
    `,
  })
  const triangle = new T.BufferGeometry()
  triangle.setAttribute('position', new T.Float32BufferAttribute([-1,-1,0, 3,-1,0, -1,3,0], 3))
  const pass = new T.Mesh(triangle, material)
  pass.frustumCulled = false
  const camera = new T.Camera()
  return {
    draw() {
      const { width, height } = renderer.domElement
      if (source.value.image.width !== width || source.value.image.height !== height) {
        source.value.dispose()
        source.value = new T.FramebufferTexture(width, height)
      }
      renderer.copyFramebufferToTexture(source.value)
      const { autoReset } = renderer.info
      renderer.info.autoReset = false
      renderer.render(pass, camera)
      renderer.info.autoReset = autoReset
    },
    dispose() {
      source.value.dispose()
      triangle.dispose()
      material.dispose()
    },
  }
}
