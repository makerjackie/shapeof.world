import { program, type GL } from './gl'
import { axes, lensGLSL, type Lens, type Pose } from './optics'
import { integrationStep, type Rules } from './model'
import { examples, SHAPES, type Shape } from './collection'
import { fieldsGLSL, transportGLSL } from './transport'

// Seeds are hashed independently of their array order. Use the same
// uniformly scattered sample for the lifetime of a plate.
export const INK_GRAINS = 3620

// A grain is eight floats. xyz is the actual state, w selects its release time.
// The second vector carries the remaining kick from the visitor's hand.
// A kick changes the initial conditions. There is no target shape or restoring force.
const advance = `
layout(location=0) in vec4 state;
layout(location=1) in vec4 momentum;
out vec4 nextState;
out vec4 nextMomentum;
uniform mat3 previousAxes;
uniform vec2 previousOrigin;
uniform float plane;
uniform bool clearVelocity;
uniform vec4 changeOfUnits;
uniform float h, dt, since, pulse;
uniform int count, release;
uniform vec4 sweep;
uniform vec2 touch;
${lensGLSL}
${transportGLSL}
${fieldsGLSL}

vec3 rk4(vec3 p, vec3 a) {
  vec3 b = field(p + (.5*h)*a);
  vec3 c = field(p + (.5*h)*b);
  vec3 d = field(p + h*c);
  return p + (h/6.) * (a + 2.*(b+c) + d);
}

// The four wings wind around the origin in the xy projection. Track
// extrema of half the squared radius there, and z for the other flows.
float ascent(vec3 p, vec3 d) {
  return family==4 ? dot(p.xy,d.xy) : d.z;
}

void main() {
  uint id = uint(gl_VertexID)*11u;
  vec3 p = state.xyz, v = momentum.xyz;
  if (clearVelocity) v = vec3(0.);
  float delay = state.w;
  float crest = momentum.w;
  if (release > 0) crest = 0.;
  if (release == 1) {
    vec3 seed = random3(id) - .5;
    vec3 start = seed * vec3(6.1, 3.8, 3.72);
    p = inverse(axes) * start + vec3(0., 0., origin.x);
    delay = random(id+4u) * .62;
    v = vec3(0.);
  }
  // A new dial setting releases a fresh pinch. In particular the exact origin
  // stays put forever even when it is unstable, so start just off that axis.
  if (release == 2) {
    p.xy *= changeOfUnits.x;
    p.z = (p.z - changeOfUnits.z)*changeOfUnits.y + origin.x;
    // Retain a small spread and release over a short interval. Otherwise a
    // whole cloud at a stable point leaves in a single, inseparable clump.
    p += (random3(id+5u)-.5)*vec3(1.,1.,1.35)*changeOfUnits.w;
    v = vec3(0.);
    delay = .24*random(id+4u);
  }
  // Starting conditions for the five drawers and personal copies. Using
  // the same distribution for a URL as for the knobs makes a shared basin
  // reproducible even in systems with multiple attracting sets.
  if (release >= 3) {
    vec3 before = previousAxes * (p - vec3(0.,0.,previousOrigin.x)) + vec3(0.,0.,previousOrigin.y);
    v = release == 3 ? drifting(before,v,flight,hatch) : vec3(0.);
    vec3 seed = random3(id)-.5;
    if (family == 0) p = seed * vec3(26.,23.,24.) + vec3(0.,0.,rule.y-3.);
    if (family == 1) p = seed * vec3(8.,5.,.08) + vec3(0.,-6.1,.09);
    if (family == 2) p = seed * vec3(.42,.093,.21) + vec3(.1,0.,0.);
    if (family == 3) p = seed * 6.4;
    if (family == 4) p = seed * vec3(2.1,1.9,1.4);
    delay = .34 * random(id+4u);
  }
  if (plane > 0.) v = vec3(0.);
  if (since >= delay) {
    // The derivative at a step's endpoint is also the first RK4 stage
    // of the next step. Reuse it for peaks and the crossing interpolant.
    vec3 velocity = field(p);
    float slope = ascent(p,velocity);
    bool record = plane > 0. && gl_VertexID < ${INK_GRAINS};
    for (int i=0;i<count;++i) {
      vec3 before = p, startVelocity = velocity;
      p = rk4(p,startVelocity);
      velocity = field(p);
      if (record && before.z < plane && p.z >= plane) {
        // One upward hit per particle per display frame. Refine the time
        // with the cubic Hermite interpolant of the two RK4 endpoints.
        vec3 a = h*startVelocity, b = h*velocity;
        vec3 c = 3.*(p-before)-2.*a-b, d = 2.*(before-p)+a+b;
        float u = (plane-before.z)/(p.z-before.z);
        for (int j=0;j<2;j++) {
          float w = before.z + u*(a.z+u*(c.z+u*d.z));
          u = clamp(u+(plane-w)/max(1.e-8,a.z+u*(2.*c.z+3.*u*d.z)),0.,1.);
        }
        v = vec3((before+u*(a+u*(c+u*d))).xy,1.);
      }
      float next = ascent(p,velocity);
      if (slope > 0. && next <= 0.) {
        float peak = h*next*next/(slope-next);
        crest = family==4 ? sqrt(dot(p.xy,p.xy)+peak) : p.z+.5*peak;
      }
      slope = next;
    }
  }
  if (touch.y > 0. || pulse > 0.) {
    vec3 loc = room(p);
    vec2 delta = sweep.zw-sweep.xy;
    vec2 d = screen(loc)-sweep.xy;
    d -= delta*clamp(dot(d,delta)/max(1.,dot(delta,delta)),0.,1.);
    float distance = length(d)/touch.x;
    float influence = (1.-smoothstep(.08,1.,distance))*touch.y;
    vec3 scatter = random3(id+7u)*2.-1.;
    vec2 normal = d / max(2., length(d));
    vec2 tangent = vec2(-normal.y,normal.x);
    vec2 along = delta / max(5., length(delta));
    vec2 wake = 4.4*along + 4.1*normal + 3.6*tangent + 5.2*scatter.xy;
    vec3 hand = vec3(wake.x,scatter.z*9.,-wake.y);
    vec3 gust = vec3(4.*loc.x+6.*scatter.x,10.*scatter.y,3.*(loc.z-origin.y)+7.*scatter.z);
    v += influence*hand + pulse*gust;
    v *= min(1., 16./max(length(v),.0001));
    if(influence+pulse>.001) delay = 0.;
  }
  if (plane <= 0. && flight >= 1. && release < 3) {
    if (dot(v,v) > 1.e-5) {
      float drag = exp(-6.*dt);
      p += inverse(axes) * (v*((1.-drag)/6.));
      v *= drag;
    } else v = vec3(0.);
  }
  nextState = vec4(p,delay);
  nextMomentum = vec4(v,crest);
  gl_Position = vec4(0.,0.,0.,1.);
}`

export type Stroke = { from: [number, number]; to: [number, number]; force: number; radius: number }
export type Update = {
  lens: Lens; pose: Pose; rules: Rules; steps: number; seconds: number; elapsed: number
  shape?: Shape; plane?: number; flight?: number; hatch?: [number, number]; clearVelocity?: boolean
  release: 0 | 1 | 2 | 3 | 4; stroke?: Stroke; previous?: Pose; gust: number
}

export function setLens(gl: GL, u: Record<string, WebGLUniformLocation>, lens: Lens, pose: Pose) {
  gl.uniform4fv(u.camera, lens.camera)
  gl.uniform2f(u.size, lens.width, lens.height)
  gl.uniformMatrix3fv(u.axes, false, axes(pose))
  gl.uniform2f(u.origin, pose.z0, pose.lift)
}

export function particles(gl: GL, capacity: number, initial?: Float32Array) {
  const integrate = program(gl, advance, 'out vec4 col; void main(){col=vec4(0.);}', ['nextState', 'nextMomentum'])
  const buffers = [0, 1].map(() => {
    const vao = gl.createVertexArray(), buffer = gl.createBuffer()
    gl.bindVertexArray(vao)
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.bufferData(gl.ARRAY_BUFFER, capacity * 32, gl.DYNAMIC_COPY)
    if (initial) gl.bufferSubData(gl.ARRAY_BUFFER, 0, initial)
    for (let i = 0; i < 2; i++) {
      gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, i * 16)
      gl.enableVertexAttribArray(i)
    }
    return { vao, buffer }
  })
  gl.bindVertexArray(null)
  gl.bindBuffer(gl.ARRAY_BUFFER, null)
  let source = 0
  const tf = gl.createTransformFeedback()
  return {
    step(n: number, { rules, seconds, elapsed, steps, release, stroke, gust, lens, pose, previous = pose,
      shape = 'lorenz', plane = 0, flight = 1, hatch = [-2, 0], clearVelocity = false }: Update) {
      const u = integrate.use()
      setLens(gl, u, lens, pose)
      gl.uniform1i(u.release, release)
      gl.uniform1i(u.family, SHAPES.indexOf(shape))
      gl.uniform1f(u.plane, plane)
      gl.uniform1f(u.flight, flight)
      gl.uniform2fv(u.hatch, hatch)
      gl.uniform1i(u.clearVelocity, +clearVelocity)
      if (release >= 3) {
        gl.uniformMatrix3fv(u.previousAxes, false, axes(previous))
        gl.uniform2f(u.previousOrigin, previous.z0, previous.lift)
      }
      const ratio = previous.scale / pose.scale
      const spread = rules.rho === 28 && previous.z0 < 25 ? 13 : rules.rho > 50 ? .6 : .34
      gl.uniform4f(u.changeOfUnits, ratio, ratio * previous.aspect / pose.aspect, previous.z0, spread)
      gl.uniform3f(u.rule, rules.sigma, rules.rho, rules.beta)
      gl.uniform1i(u.count, steps)
      gl.uniform1f(u.h, shape === 'lorenz' ? integrationStep(rules) : examples[shape].h)
      gl.uniform1f(u.dt, seconds)
      gl.uniform1f(u.since, elapsed)
      gl.uniform2f(u.touch, stroke?.radius ?? 1, stroke?.force ?? 0)
      gl.uniform1f(u.pulse, gust)
      if (stroke) gl.uniform4f(u.sweep, ...stroke.from, ...stroke.to)
      gl.bindVertexArray(buffers[source].vao)
      gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, tf)
      gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, buffers[1 - source].buffer)
      gl.enable(gl.RASTERIZER_DISCARD)
      gl.beginTransformFeedback(gl.POINTS)
      gl.drawArrays(gl.POINTS, 0, n)
      gl.endTransformFeedback()
      gl.disable(gl.RASTERIZER_DISCARD)
      gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, null)
      gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null)
      gl.bindVertexArray(null)
      source = 1 - source
    },
    draw(n: number) {
      gl.bindVertexArray(buffers[source].vao)
      gl.drawArrays(gl.POINTS, 0, n)
      gl.bindVertexArray(null)
    },
    // Read back a small reference batch for the GPU/CPU comparison, never during animation.
    read(samples: number) {
      const out = new Float32Array(samples * 8)
      gl.bindBuffer(gl.ARRAY_BUFFER, buffers[source].buffer)
      gl.getBufferSubData(gl.ARRAY_BUFFER, 0, out)
      gl.bindBuffer(gl.ARRAY_BUFFER, null)
      return out
    },
    dispose() {
      for (const { vao, buffer } of buffers) { gl.deleteVertexArray(vao); gl.deleteBuffer(buffer) }
      gl.deleteTransformFeedback(tf)
      integrate.dispose()
    },
  }
}
