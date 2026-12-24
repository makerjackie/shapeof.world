/** A flu virus for scale: a fatty ball with some five hundred spikes. One unit is its outer radius. */
import { Color, IcosahedronGeometry, InstancedMesh, LatheGeometry, Group, Matrix4, Mesh, Quaternion, ShaderMaterial, Vector2, Vector3 } from 'three'
import { seeded } from './math'
import { noise } from './noise'

export function createVirus(detail: number) {
  const group = new Group(), random = seeded(3), count = detail < 1 ? 260 : 460, body = 0.8
  const paint = (color: string, high: string) => new ShaderMaterial({
    uniforms: { uColor: { value: new Color(color) }, uHigh: { value: new Color(high) }, uViolet: { value: 0 }, uShade: { value: 1 } },
    vertexShader: /* glsl */ `varying vec3 vN, vP, vL; varying float vUp;
      void main() { mat4 m = modelMatrix;
        #ifdef USE_INSTANCING
        m = modelMatrix * instanceMatrix;
        #endif
        vec4 p = m * vec4(position, 1.); vP = p.xyz; vN = normalize(mat3(m) * normal); vL = (inverse(modelMatrix) * p).xyz; vUp = length(vL); gl_Position = projectionMatrix * viewMatrix * p; }`,
    fragmentShader: /* glsl */ `${noise} uniform vec3 uColor, uHigh; uniform float uViolet, uShade; varying vec3 vN, vP, vL; varying float vUp;
      void main() {
        vec3 n = normalize(vN), v = normalize(cameraPosition - vP); float deep = smoothstep(.74, 1., vUp); vec3 w = normalize(vL);
        n = normalize(n + (vec3(cloud(vL * 34.), cloud(vL * 34. + 9.), cloud(vL * 34. + 21.)) - .5) * .7);
        float key = clamp(dot(n, normalize(vec3(.55, .75, .5))) * .7 + .3, 0., 1.), low = .5 - .5 * w.y, rim = pow(clamp(1. - dot(n, v), 0., 1.), 3.);
        vec3 c = mix(uColor, uHigh, smoothstep(.86, 1., vUp)) * (.10 + 1.05 * key * key) * mix(.28, 1., deep) * mix(1., .35, low * uShade);
        c += vec3(.9, .8, .7) * pow(clamp(dot(reflect(-v, n), normalize(vec3(.4, .8, .5))), 0., 1.), 26.) * .22 + uHigh * rim * .28 + vec3(.3, .16, 1.) * uViolet * clamp(n.y * .5 + .5, 0., 1.) * .5;
        gl_FragColor = vec4(c, 1.); }`,
  })
  const skin = new IcosahedronGeometry(body, detail < 1 ? 14 : 24), inside = paint('#3c6e54', '#5fae7a'), outside = paint('#4f9f68', '#b8f08a'), other = paint('#a04a5c', '#ffa0a0')
  group.add(new Mesh(skin, inside))
  const line = (points: [number, number][]) => new LatheGeometry(points.map(([x, y]) => new Vector2(x, y)), detail < 1 ? 8 : 16), tall = line([[0.012, 0], [0.014, 0.08], [0.03, 0.115], [0.036, 0.16], [0.026, 0.195], [0, 0.205]]), stub = line([[0.008, 0], [0.009, 0.11], [0.044, 0.128], [0.046, 0.158], [0.02, 0.176], [0, 0.178]])
  const m = new Matrix4(), q = new Quaternion(), up = new Vector3(0, 1, 0), d = new Vector3(), one = new Vector3(1, 1, 1), put: Matrix4[][] = [[], []]
  for (let i = 0; i < count; i++) { const y = 1 - (i + 0.5) / count * 2, a = i * 2.39996 + random() * 0.12, r = Math.sqrt(1 - y * y); d.set(Math.cos(a) * r, y + (random() - 0.5) * 0.02, Math.sin(a) * r).normalize(); q.setFromUnitVectors(up, d); put[random() < 0.17 ? 1 : 0]!.push(m.compose(d.clone().multiplyScalar(body - 0.005), q, one).clone()) }
  put.forEach((spots, k) => { const mesh = new InstancedMesh(k ? stub : tall, k ? other : outside, spots.length); spots.forEach((s, i) => mesh.setMatrixAt(i, s)); mesh.frustumCulled = false; group.add(mesh) })
  const paints = [inside, outside, other]
  return { group, set violet(value: number) { for (const one of paints) one.uniforms.uViolet!.value = value }, dispose() { skin.dispose(); tall.dispose(); stub.dispose(); for (const one of paints) one.dispose() } }
}
