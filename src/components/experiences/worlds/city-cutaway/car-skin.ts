import * as T from 'three'
import { twilight, overcast } from './light-cycle'

export type P = [number, number, number]
export const PAINT = 1, WINDOW = 2, BRIGHT = 3, LAMP = 4, CAR = 5, VAN = 6, CAB = 7, BUS = 8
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
  constructor(private readonly coarse=false) {}
  private xyz: number[] = []
  private indices: number[] = []
  private coat: number[] = []
  private normalNotes: [number, P][] = []
  private tint = new T.Color()
  private spokes: [number, number, number, number][] = []

  /** Only the non-axisymmetric parts of a wheel need a per-instance spin. */
  wheel(x: number, radius: number, draw: () => void) {
    const first = this.xyz.length / 3
    draw()
    this.spokes.push([first, this.xyz.length / 3, x, radius])
  }

  /** Superellipsoid, taking full dimensions like box(). */
  pod(x: number, y: number, z: number, w: number, h: number, d: number,
    color: number, kind = 0, power = .6, n = 12) {
    const arch = (t: number) => Math.sign(t) * Math.abs(t) ** power
    this.skin(n, 6, color, kind, (u, v) => {
      const a = tau * u, phi = (v - .5) * Math.PI
      const r = arch(Math.cos(phi))
      return [x + .5*w*r*arch(Math.cos(a)), y + .5*h*arch(Math.sin(phi)), z + .5*d*r*arch(Math.sin(a))]
    })
  }

  skin(n: number, m: number, color: number, kind: number, at: (u: number, v: number) => P, intensity = 1, normal?: (p: P) => P) {
    // Shorter grids retain the boundary curves at traffic scale.
    if (this.coarse) {
      if (n >= 7) n = Math.ceil(n * .47)
      if (m >= 6) m = Math.ceil(m * .51)
    }
    this.grid(n,m,color,kind,at,intensity,normal)
  }

  private grid(n:number, m:number, color:number, kind:number, at:(u:number, v:number) => P,
    intensity = 1, normal?: (p:P) => P) {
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

  /** The two outer rows are feather room, not part of the line itself.
   * The trim pass integrates its true width over a screen pixel. */
  seam(n: number, width: number, tone: number, at: (t: number, offset: number) => P) {
    const first = this.coat.length
    this.grid(n,2,0,9,(t,v) => at(t,(v-.5)*.084))
    for (let j=0; j<3; j++) for (let i=0; i<=n; i++) {
      const k = first + 4*(j*(n+1)+i)
      this.coat[k]=(j-1)*.042
      this.coat[k+1]=width
      this.coat[k+2]=tone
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
    // Keep every ring of the cross-section, and sample the contact patch
    // exactly even on the lower resolution wheel.
    const turns = this.coarse ? 4 * Math.max(2, Math.round(steps / 8)) : steps
    this.grid(turns, profile.length-1, color, kind, (u, v) => {
      const [r, dz] = profile[Math.round(v*(profile.length-1))]
      return [x+r*Math.cos(u*tau), y+r*Math.sin(u*tau), z+side*dz]
    })
  }

  geometry(curvedEnds: boolean | ((x: number, y: number, z: number) => P) = false) {
    // Carry the grille, lenses and trim around the same bowed front and rear
    // sections. This removes square corners without flattening the bonnet.
    if (curvedEnds) for (let i = 0; i < this.xyz.length; i+=3) {
      const x = this.xyz[i], y = this.xyz[i+1], z = this.xyz[i+2]
      if (typeof curvedEnds === 'function') {
        const p = curvedEnds(x,y,z)
        this.xyz[i] = p[0]
        this.xyz[i+1] = p[1]
        this.xyz[i+2] = p[2]
      } else this.xyz[i] -= bow(x,y,z)
    }
    const mesh = new T.BufferGeometry()
    mesh.setAttribute('position', new T.Float32BufferAttribute(this.xyz, 3))
    mesh.setAttribute('finish', new T.Float32BufferAttribute(this.coat, 4))
    if (this.spokes.length) {
      const pivot = new T.BufferAttribute(new Float32Array(this.xyz.length/3*2), 2)
      for (const [start, end, x, r] of this.spokes) {
        for (let j = start; j < end; j++) pivot.setXY(j, x, r)
      }
      mesh.setAttribute('pivot', pivot)
    }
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
export function streetFinish(glazing = false, trim = false) {
  return new T.ShaderMaterial({
    side: T.DoubleSide,
    fog: true,
    transparent: glazing || trim,
    forceSinglePass: !glazing,
    depthWrite: !glazing,
    defines: glazing ? { GLASS_PANES: 1 } : trim ? { FINE_TRIM: 1 } : {},
    uniforms: { ...T.UniformsUtils.clone(T.UniformsLib.fog), dusk: twilight, cloud: overcast, sweep: { value: 0 }, wet: { value: 0 } },
    vertexShader: `
      attribute vec4 finish;
      #if defined(FINE_TRIM) && defined(USE_INSTANCING)
        attribute vec2 pivot;
        attribute vec3 roll;
        varying float detail;
      #endif
      varying vec4 vCoat;
      varying vec3 vN;
      varying vec3 vWorld;
      varying vec3 local, toEye;
      #include <fog_pars_vertex>
      void main() {
        vec4 p = vec4(position, 1.);
        vec3 n = normal;
        vCoat = finish;
        #if defined(FINE_TRIM) && defined(USE_INSTANCING)
          detail = roll.z;
          if (pivot.y > 0.) {
            mat2 spin = mat2(roll.x,roll.y,-roll.y,roll.x);
            p.xy = pivot + spin * (p.xy - pivot);
            n.xy = spin * n.xy;
          }
        #endif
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
        toEye = (cameraPosition - vWorld)*mat3(modelMatrix);
        #ifdef USE_INSTANCING
          toEye = toEye*mat3(instanceMatrix);
        #endif
        vec4 mvPosition = modelViewMatrix * p;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader: `
      varying vec4 vCoat;
      varying vec3 vN;
      varying vec3 vWorld;
      varying vec3 local, toEye;
      #include <fog_pars_fragment>
      float h(float v) {
        v = fract(v * .1031);
        v *= v + 33.33;
        return fract(v*(v+v));
      }
      uniform float sweep, wet, dusk, cloud;
      #if defined(FINE_TRIM) && defined(USE_INSTANCING)
        varying float detail;
      #endif
      float soft(float v) {
        float t = fract(v);
        return mix(h(floor(v)),h(floor(v)+1.),t*t*(3.-2.*t));
      }
      vec3 avenue(vec3 r) {
        // Open sky, pale façades along the horizon, warm road below.
        float x = r.x * 5.8 + r.z * 2.3 + vWorld.x * .17;
        float y = r.y + .008 * vWorld.z;
        float skyline = soft(x*1.42) * .32 + .12;
        vec3 sky = mix(vec3(.93,.95,.93), vec3(.36,.57,.76), smoothstep(.10, .92, y));
        sky = mix(sky, vec3(1.), .5*smoothstep(.55,.9,soft(2.1*x+3.*y))*smoothstep(.1,.5,y));
        vec3 building = mix(vec3(.42,.41,.38), vec3(.66,.63,.57), soft(3.*x));
        vec3 e = mix(building, sky, smoothstep(skyline-.10, skyline+.10, y));
        e = mix(vec3(.20,.19,.18), e, smoothstep(-.16,.04,y));
        e += vec3(1.9,1.75,1.5) * pow(max(0.,dot(r,vec3(-.40,.66,.63))),90.);
        vec3 twilight = mix(vec3(.116,.082,.183),vec3(.334,.309,.628),smoothstep(-.08,.61,y));
        float shop = smoothstep(.47,.64,soft(3.*x+.3))*(1.-smoothstep(.04,.17,abs(y-.047)));
        return mix(e * (1. - .30 * wet),twilight+vec3(.84,.384,.17)*shop,dusk);
      }
      float outline(float d, float width){
        return 1.-smoothstep(-width,width,d);
      }
      // Project a padded seat into the glass along the local viewing ray.
      // Its head restraint stays in the same place from every window.
      float seat(vec3 p, vec3 dir, float aa) {
        vec3 scale = vec3(9.,4.4,4.9);
        vec3 ray = dir*scale;
        float t = max(0.,dot(p*scale,ray)/dot(ray,ray));
        vec3 q = p-dir*t;
        float cushion = length(max(abs(q)-vec3(.025,.142,.137),0.))-.069;
        p -= vec3(-.033,.262,0.);
        q = p-dir*max(0.,dot(p,dir));
        float rest = length(max(abs(q)-vec3(.012,.042,.062),0.))-.049;
        return outline(min(cushion,rest),aa);
      }
      vec3 cabin(vec3 env, vec3 tint, float fresnel) {
        vec3 dir = normalize(toEye);
        bool tall = vCoat.a>5.5;
        bool truck = vCoat.a>6.5;
        float aa = min(.25,.016+.61*length(fwidth(local)));
        vec3 inside;
        if(vCoat.a>7.5) {
          vec3 p = local - dir*.51;
          bool end = abs(p.x)>4.65;
          float along = end ? p.z : p.x;
          float k = floor((along+.36)/.72);
          float r = h(k+9.91);
          float y = p.y-2.041;
          vec2 v = vec2(along-k*.72,r*.19+y-.063);
          float shoulder = length((v+vec2(0.,.301))*vec2(1.,.823))-.214;
          float head = length(v*vec2(1.,.87))-.105;
          float solid = outline(min(shoulder,head),aa)*smoothstep(.21,.35,r);
          inside = mix(vec3(.014,.032,.037),vec3(.188,.214,.201),smoothstep(-.36,.22,y));
          inside *= .86-.54*solid;
          inside += vec3(.26,.21,.14)*outline(abs(y-.416)-.015,aa);
          if(!end) inside += vec3(.137,.092,.034)*outline(abs(v.x+.299)-.012,aa);
        } else {
          vec3 centre = vec3(truck ? 1.09 : tall ? .377 : .055, tall ? 1.09 : .907,.39);
          vec3 q = local-centre;
          float chair = max(seat(q,dir,aa),seat(q+vec3(0.,0.,.78),dir,aa));
          if(!truck) {
            q.x += .93;
            chair = max(chair,max(seat(q,dir,aa),seat(q+vec3(0.,0.,.78),dir,aa)));
          }
          float sky = smoothstep(-.206,.031,local.y-centre.y-1.23*dir.y);
          inside = mix(vec3(.016,.027,.035),vec3(.143,.188,.185),sky);
          inside = mix(inside,vec3(.029,.045,.057),.83*chair);
        }
        return tint*.38 + inside*.64 + env*(.122+.39*fresnel);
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
        if (vWorld.x<-60. || vWorld.x>80.) discard;
        vec3 n = normalize(vN) * (gl_FrontFacing ? 1. : -1.);
        vec3 eye = normalize(cameraPosition - vWorld);
        float nv = clamp(dot(eye,n),0.,1.);
        float f = pow(1.-nv,4.);
        float warm = max(0.,dot(n,vec3(-.40,.66,.63)));
        float key = .5 + .5 * n.y;
        vec3 tint = vCoat.rgb;
        float opacity = 1.;
        #if defined(FINE_TRIM) && defined(USE_INSTANCING)
          opacity = detail;
        #endif
        vec3 rgb = tint * (vec3(.20,.21,.22) + vec3(1.02,.94,.82)*warm*(1.-.6*wet) + vec3(.40,.44,.47)*key);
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
          rgb = vec3(.03,.045,.05) + env*(.20+.55*f) + blade.b*.03;
          rgb += max(0.,water)*vec3(.4,.45,.48);
          rgb *= 1. + min(0.,water)*2.5;
          opacity = .484 + .117*back + .27*f + .31*abs(water);
          if (!gl_FrontFacing) {
            rgb *= .22;
            opacity = .64;
          }
          rgb = mix(rgb,vec3(.006,.011,.019),blade.x);
          opacity = mix(opacity,1.,blade.x);
        #else
          #ifdef FINE_TRIM
            if (vCoat.a > 8.5) {
              float pixel = max(.0001, fwidth(vCoat.x));
              float ink = clamp((.5*(pixel+vCoat.y)-abs(vCoat.x))/pixel,0.,min(1.,vCoat.y/pixel));
              if (ink < .002) discard;
              opacity *= ink;
              #ifdef USE_INSTANCING
                vec3 coat=vec3(.91,1.,1.04);
              #else
                vec3 coat=vec3(1.,.41,.131);
              #endif
              rgb = coat*vCoat.b*(.76+.44*warm);
            } else
          #endif
          if (vCoat.a > 4.5) {
            rgb = cabin(avenue(reflect(-eye,n)),tint,f);
          } else if (vCoat.a > 3.5) {
            rgb = min(tint, vec3(1.6)) * (.62+.67*cloud+1.28*dusk);
          } else if (vCoat.a > .5) {
            vec3 ray = reflect(-eye,n);
            vec3 env = avenue(ray);
            if (vCoat.a < 1.5) {
              float pool = sin(vWorld.x*.51 + vWorld.z*.65 + n.x);
              float rise = smoothstep(.22,1.,local.y);
              rgb *= (.80+.05*pool+.16*rise) * (1.-.4*f);
              float band = smoothstep(-.04,.066,ray.y)-smoothstep(.1,.21,ray.y);
              rgb += (.047+.44*f+.086*band)*env + .099*tint*env;
            } else if (vCoat.a < 2.5) {
              rgb = tint * (.48+.41*warm) + env * (.22+.5*f);
            } else {
              rgb = tint * (vec3(.34)+.80*env+.17*warm);
            }
          }
        #endif
        if (vWorld.y>9.3 && abs(vCoat.a-4.)>.1) {
          rgb *= vec3(1.) - dusk*vec3(.653,.59,.364) - cloud*vec3(.12,.047,.016);
          if (abs(vCoat.a-8.)<.1) rgb+=vec3(.64,.40,.185)*dusk*smoothstep(.012,.078,rgb.r);
        }
        // The cars below the street see light from the open side only.
        if(vWorld.y<9.3) rgb *= vec3(.745,.78,.813)*(.69+.31*smoothstep(3.2,9.4,vWorld.z));
        gl_FragColor = vec4(max(rgb,vec3(0.)),opacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }
    `,
  })
}
