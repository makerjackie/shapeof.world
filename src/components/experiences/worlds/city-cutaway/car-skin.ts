import * as T from 'three'

export type P = [number, number, number]
export const PAINT = 1, WINDOW = 2, BRIGHT = 3, LAMP = 4
export const tau = Math.PI * 2
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export const limit = (x: number) => Math.max(0, Math.min(1, x))

/** Cubic Hermite interpolation with zero tangents at local extrema, so trim
 * and arches built from the same stations don't overshoot each other. */
export function profile(keys: [number, number][]) {
  const slopes = keys.slice(1).map(([x, y], i) => (y - keys[i][1]) / (x - keys[i][0]))
  const tangents = keys.map((_, i) => {
    const l = slopes[i - 1] ?? slopes[0], r = slopes[i] ?? slopes[i - 1]
    return l * r <= 0 ? 0 : 2 * l * r / (l + r)
  })
  return (x: number) => {
    let i = 0
    while (i < keys.length - 2 && keys[i + 1][0] < x) i++
    const [x0, y0] = keys[i], [x1, y1] = keys[i + 1]
    const t = limit((x - x0) / (x1 - x0))
    return mix(y0, y1, t*t*(3 - 2*t)) + t*(1-t)*(x1-x0)*mix(tangents[i], -tangents[i+1], t)
  }
}

export function points(n: number, at: (u: number) => P) {
  return Array.from({ length: n + 1 }, (_, i) => at(i / n))
}

/** Each part has its own normals and finish but shares one draw. */
export class Bodywork {
  private xyz: number[] = []
  private indices: number[] = []
  private coat: number[] = []
  private normalNotes: [number, P][] = []
  private tint = new T.Color()

  skin(n: number, m: number, color: number, kind: number, at: (u: number, v: number) => P, intensity = 1, normal?: (p: P) => P) {
    const base = this.xyz.length / 3
    const { r, g, b } = this.tint.setHex(color).multiplyScalar(intensity)
    for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) {
      const p = at(i / n, j / m)
      if (normal) this.normalNotes.push([this.xyz.length / 3, normal(p)])
      this.xyz.push(...p)
      this.coat.push(r, g, b, kind)
      if (!i || !j) continue
      const k = base + j * (n + 1) + i
      this.indices.push(k - n - 2, k - n - 1, k, k - n - 2, k, k - 1)
    }
  }

  box(x: number, y: number, z: number, w: number, h: number, d: number, color: number, kind = 0, intensity = 1) {
    for (const s of [-.5, .5]) {
      this.skin(1, 1, color, kind, (u, v) => [x + s*w, y + (v-.5)*h, z + (u-.5)*d], intensity)
      this.skin(1, 1, color, kind, (u, v) => [x + (u-.5)*w, y + s*h, z + (v-.5)*d], intensity)
      this.skin(1, 1, color, kind, (u, v) => [x + (u-.5)*w, y + (v-.5)*h, z + s*d], intensity)
    }
  }

  bead(path: P[], radius: number, color: number, kind = 0, sides = 5, intensity = 1) {
    const axis = new T.Vector3()
    const arm = new T.Vector3(0, 0, 1)
    const binormal = new T.Vector3()
    const across = path.map((p, i) => {
      const a = path[Math.max(i - 1, 0)], b = path[Math.min(i + 1, path.length - 1)]
      axis.set(b[0]-a[0], b[1]-a[1], b[2]-a[2]).normalize()
      if (Math.abs(arm.dot(axis)) > .98) arm.set(0, 1, 0)
      binormal.crossVectors(axis, arm).normalize()
      arm.crossVectors(binormal, axis).normalize()
      return points(sides, (u) => {
        const c = radius * Math.cos(tau * u), s = radius * Math.sin(tau * u)
        return [p[0] + c*arm.x + s*binormal.x, p[1] + c*arm.y + s*binormal.y, p[2] + c*arm.z + s*binormal.z]
      })
    })
    this.skin(sides, path.length - 1, color, kind,
      (u, v) => across[Math.round(v*(path.length-1))][Math.round(u*sides)], intensity)
  }

  lathe(x: number, y: number, z: number, side: number, profile: [number, number][],
    color: number, kind: number, steps: number) {
    this.skin(steps, profile.length-1, color, kind, (u, v) => {
      const [r, dz] = profile[Math.round(v*(profile.length-1))]
      return [x+r*Math.cos(u*tau), y+r*Math.sin(u*tau), z+side*dz]
    })
  }

  geometry(curvedEnds = false) {
    // Carry the grille, lenses and trim around the same bowed front and rear
    // sections. This removes square corners without flattening the bonnet.
    if (curvedEnds) for (let i = 0; i < this.xyz.length; i+=3) {
      const x = this.xyz[i], y = this.xyz[i+1], z = this.xyz[i+2]
      this.xyz[i] -= bow(x,y,z)
    }
    const mesh = new T.BufferGeometry()
    mesh.setAttribute('position', new T.Float32BufferAttribute(this.xyz, 3))
    mesh.setAttribute('finish', new T.Float32BufferAttribute(this.coat, 4))
    mesh.setIndex(this.indices)
    mesh.computeVertexNormals()
    for (const [index,n] of this.normalNotes) mesh.attributes.normal.setXYZ(index,...n)
    return mesh
  }
}

export function bow(x: number, y: number, z: number) {
  const t = limit((Math.abs(x)-1.82)/.56)
  const round = Math.pow(z,2) * .142 + Math.pow(z,6)*.17 + .177*(y-.467)**2
  return (x < 0 ? -.56 : 1)*t*t*round
}

/** One analytic, view-dependent reflection field for all the rolling stock.
 * Highlights cross the body panels as a function of world position. */
export function streetFinish(glazing = false) {
  return new T.ShaderMaterial({
    side: T.DoubleSide,
    fog: true,
    transparent: glazing,
    forceSinglePass: !glazing,
    depthWrite: !glazing,
    defines: glazing ? { GLASS_PANES: 1 } : {},
    uniforms: { ...T.UniformsUtils.clone(T.UniformsLib.fog), sweep: { value: 0 }, wet: { value: 1 } },
    vertexShader: `
      attribute vec4 finish;
      varying vec4 vCoat;
      varying vec3 vN;
      varying vec3 vWorld;
      varying vec3 local;
      #include <fog_pars_vertex>
      void main() {
        vec4 p = vec4(position, 1.);
        vec3 n = normal;
        vCoat = finish;
        #ifdef USE_INSTANCING
          p = instanceMatrix * p;
          n = mat3(instanceMatrix) * n;
          #ifdef USE_INSTANCING_COLOR
            if (finish.a == 1.) vCoat.rgb *= instanceColor;
          #endif
        #endif
        vN = mat3(modelMatrix) * n;
        vWorld = (modelMatrix * p).xyz;
        local = position;
        vec4 mvPosition = modelViewMatrix * p;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader: `
      varying vec4 vCoat;
      varying vec3 vN;
      varying vec3 vWorld;
      varying vec3 local;
      #include <fog_pars_fragment>
      float h(float v) {
        v = fract(v * .1031);
        v *= v + 33.33;
        return fract(v*(v+v));
      }
      uniform float sweep, wet;
      float soft(float v) {
        float t = fract(v);
        return mix(h(floor(v)),h(floor(v)+1.),t*t*(3.-2.*t));
      }
      vec3 avenue(vec3 r) {
        // The soft shapes are nearby awnings, lit shop fronts and the sky
        // reflected above them. Do not make sharp cuts at building edges.
        float x = r.x * 5.8 + r.z * 2.3 + vWorld.x * .17;
        float y = r.y + .008 * vWorld.z;
        float skyline = soft(x*1.42) * .45 + .24;
        vec3 sky = mix(vec3(.57,.85,1.1), vec3(.128,.212,.37), smoothstep(.14, .99, y));
        vec3 building = vec3(.019,.041,.069) * (.45+1.35*soft(3.*x));
        vec2 pane = vec2(x * 2.3, y * 12.7);
        vec2 dist = abs(fract(pane)-.5);
        float glow = (1. - smoothstep(.13,.49,dist.x)) * (1. - smoothstep(.04,.39,dist.y))
                   * (1. - smoothstep(.21,.94,length(fwidth(pane))));
        float lit = smoothstep(.42,.91,h(floor(pane.x)+17.*floor(pane.y)));
        building += mix(vec3(.47,.84,1.04),vec3(1.63,.87,.34), h(floor(pane.y))) * lit * glow;
        vec3 e = mix(building, sky, smoothstep(skyline-.14, skyline+.14, y));
        e += vec3(.14,.36,.63) * (1.-smoothstep(.0,.078,abs(y-.106)));
        e += vec3(1.55,.83,.21) * (1.-smoothstep(.0,.065,abs(y-.258))) * smoothstep(.18,.76,soft(1.19*x));
        e += vec3(.31,.42,.58) * smoothstep(.14,.99,soft(3.1*x)) * smoothstep(.18,.59,y);
        e *= .065 + .935 * smoothstep(-.33,.05,y);
        e += vec3(2.92,1.37,.43) * pow(max(0.,dot(r,vec3(.358,.724,.589))),58.);
        e += vec3(.68,1.63,2.4) * pow(max(0.,dot(r,vec3(-.829,.489,-.261))),48.);
        return e;
      }
      #ifdef GLASS_PANES
      // Subpixel drops in glass space. Thin out the droplets and highlights
      // along the arcs traced by the two blades.
      float drops(vec2 uv) {
        vec2 cell = floor(uv);
        float k = cell.x + 37.*cell.y;
        vec2 p = fract(uv)-.5 + .54*vec2(h(k)-.5,h(k+3.)-.5);
        p.y *= .72 + h(k+12.)*.33;
        float radius = .042 + .103*h(k+15.);
        float d = length(p);
        float aa = clamp(.63*length(fwidth(uv)),.014,.3);
        float edge = 1.-smoothstep(radius-aa,radius+aa,d);
        float bead = .78*smoothstep(-.014,.072,p.y) - .16;
        return edge*bead*smoothstep(.31,.79,h(k+2.15))*(1.-smoothstep(.132,.28,aa));
      }
      vec3 wiper(vec2 p) {
        float d = length(p);
        vec2 blade = vec2(cos(sweep),sin(sweep));
        float r = dot(p,blade);
        float e = abs(dot(p,vec2(-blade.y,blade.x)));
        float aa = clamp(length(fwidth(p))*.53,.001,.032);
        float reach = .759;
        float arm = step(.0,r)*(1.-smoothstep(reach-aa,reach+aa,r));
        float stroke = arm*(1.-smoothstep(.006-aa,.006+aa,e));
        float swept = smoothstep(-.06,.04,p.x)*(1.-smoothstep(reach-.035,reach+.005,d));
        float rim = 1.-smoothstep(0.,.009+aa,abs(d-reach));
        return vec3(stroke,swept,rim*smoothstep(-.06,.03,p.x));
      }
      #endif
      void main() {
        if (abs(vWorld.x)>60.) discard;
        vec3 n = normalize(vN) * (gl_FrontFacing ? 1. : -1.);
        vec3 eye = normalize(cameraPosition - vWorld);
        float nv = clamp(dot(eye,n),0.,1.);
        float f = pow(1.-nv,4.);
        float warm = max(0.,dot(n,vec3(.354,.572,.738)));
        float key = max(0.,dot(n,vec3(-.757,.621,-.202)));
        vec3 tint = vCoat.rgb;
        float opacity = 1.;
        vec3 rgb = tint * (vec3(.212,.289,.37) + vec3(.87,.68,.52)*warm + vec3(.54,.66,.84)*key);
        #ifdef GLASS_PANES
          bool side = vCoat.a < 2.5;
          vec2 uv = side ? local.xy : vec2(local.z, (1.021-local.x)*1.14);
          vec3 blade = vec3(0.);
          if (!side && local.x>.17) {
            blade = max(wiper(uv+vec2(.663,.025)), wiper(uv+vec2(.068,.025)));
          }
          vec3 ray = reflect(-eye,n);
          vec3 env = avenue(ray);
          float water = drops(uv*35.) + .7*drops(uv*56.+2.2);
          float back = 1.-smoothstep(-.45,-.27,local.x);
          float distanceFade = 1.-smoothstep(6.,19.,length(cameraPosition-vWorld));
          water *= (1.-.85*blade.g)*distanceFade*wet;
          rgb = vec3(.008,.023,.039) + env*(.245+.47*f) + blade.b*.023;
          rgb += max(0.,water)*vec3(.43,.58,.73);
          rgb *= 1. + min(0.,water)*2.5;
          opacity = .484 + .117*back + .27*f + .31*abs(water);
          if (!gl_FrontFacing) {
            rgb *= .22;
            opacity = .64;
          }
          rgb = mix(rgb,vec3(.006,.011,.019),blade.x);
          opacity = mix(opacity,1.,blade.x);
        #else
          if (vCoat.a > 3.5) {
            rgb = tint;
          } else if (vCoat.a > .5) {
            vec3 ray = reflect(-eye,n);
            vec3 env = avenue(ray);
            if (vCoat.a < 1.5) {
              float pool = sin(vWorld.x*.51 + vWorld.z*.65 + n.x);
              float rise = smoothstep(.22,1.,local.y);
              rgb *= (.38+.18*pool+.72*rise) * (1.-.47*f);
              rgb += (.091+.65*f)*env + .45*tint*env;
              rgb += vec3(.33,.19,.054) * pow(max(0.,dot(ray,vec3(-.51,.777,.361))),41.);
            } else if (vCoat.a < 2.5) {
              rgb = tint * (.48+.41*warm) + env * (.128+.59*f);
              if (local.y>1.58 && abs(local.z)>1.) {
                float seat = fract((local.x-eye.x*.17)*1.82);
                float shape = length(vec2((seat-.5)*.46, local.y-2.077));
                float head = (1.-smoothstep(.116,.145,shape))*step(.24,h(floor(local.x*1.82)));
                float back = smoothstep(1.89,2.53,local.y);
                rgb += vec3(.138,.116,.089) * back * (.41+.57*soft(local.x*4.)) * (1.-head);
              }
            } else {
              rgb = tint * (vec3(.41)+1.24*env+.17*warm);
            }
          }
        #endif
        gl_FragColor = vec4(max(rgb,vec3(0.)),opacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }
    `,
  })
}
