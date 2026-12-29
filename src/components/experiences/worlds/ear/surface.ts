import {
  BufferAttribute,
  BufferGeometry,
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  RepeatWrapping,
  ShaderMaterial,
  type ShaderMaterialParameters,
  Vector3,
  type IUniform,
} from 'three'

export function random(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

/** Four independent tileable value fields. Mip filtering keeps the pores still as we move closer. */
export function grain() {
  const dice = random(138)
  const tex = new DataTexture(
    Uint8Array.from({ length: 256 * 256 * 4 }, () => dice() * 256),
    256,
    256,
  )
  tex.wrapS = tex.wrapT = RepeatWrapping
  tex.magFilter = LinearFilter
  tex.minFilter = LinearMipmapLinearFilter
  tex.generateMipmaps = tex.needsUpdate = true
  return tex
}

export type Uniforms = Record<string, IUniform>
export const noiseGLSL = /* glsl */ `
uniform sampler2D grain;
vec4 field(vec2 p){
  vec2 f = fract(p);
  return texture2D(grain,(floor(p)+f*f*(3.-2.*f)+.5)/256.);
}
float dots(vec2 p) { return texture2D(grain,p/256.).r; }
float sq(float x) { return x*x; }
float bell(float x) { return exp(-x*x); }
vec3 bump(vec3 p, vec3 n, float height) {
  vec3 s=dFdx(p), t=dFdy(p), b1=cross(t,n), b2=cross(n,s);
  float det=dot(s,b1);
  return normalize(max(abs(det),1e-9)*n - sign(det)*(dFdx(height)*b1+dFdy(height)*b2));
}
`

export function material(
  uniforms: Uniforms,
  vertexShader: string,
  fragmentShader: string,
  extra?: ShaderMaterialParameters,
) {
  return new ShaderMaterial({ uniforms, vertexShader, fragmentShader: noiseGLSL + fragmentShader, ...extra })
}

/** Rectangular surface, optionally joined at its last column. */
export function grid(rows: number, cols: number, at: (s: number, t: number) => Vector3, closed = false) {
  const g = new BufferGeometry(),
    xyz = [],
    uv = [],
    index = []
  const n = closed ? cols : cols + 1
  for (let i = 0; i <= rows; i++)
    for (let j = 0; j < n; j++) {
      const s = i / rows,
        t = j / cols,
        p = at(s, t)
      xyz.push(p.x, p.y, p.z)
      uv.push(s, t)
      if (i && j < cols) {
        const a = i * n + j,
          b = i * n + ((j + 1) % n)
        index.push(a - n, a, b, b, b - n, a - n)
      }
    }
  g.setAttribute('position', new BufferAttribute(new Float32Array(xyz), 3))
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

/** Camera-facing filaments, packed into one draw. Each strand tapers to a point. */
export class Fibres {
  private pos: number[] = []
  private delta: number[] = []
  private colour: number[] = []
  private faces: number[] = []

  add(points: Vector3[], radius: number, tint: [number, number, number], alpha: number) {
    for (let i = 0; i < points.length; i++) {
      const p = points[i],
        k = this.pos.length / 3,
        t = i / (points.length - 1)
      const d = (points[i + 1] ?? p)
        .clone()
        .sub(points[i - 1] ?? p)
        .normalize()
      for (const sign of [-1, 1]) {
        this.pos.push(p.x, p.y, p.z)
        this.delta.push(d.x, d.y, d.z, sign * radius * (1 - t * t))
        this.colour.push(...tint, alpha * (1 - t * t))
      }
      if (i) this.faces.push(k - 2, k - 1, k, k - 1, k, k + 1)
    }
  }

  geometry() {
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.pos), 3))
    g.setAttribute('tangentWidth', new BufferAttribute(new Float32Array(this.delta), 4))
    g.setAttribute('tint', new BufferAttribute(new Float32Array(this.colour), 4))
    g.setIndex(this.faces)
    return g
  }
}
