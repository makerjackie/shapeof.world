import { randomGLSL } from './gl'

// The launch coordinates are in the old room, before reinterpreting a state
// with a new law. A third of the grains rise from the drawer. The others
// travel from their old positions. This is a camera-space transition only.
export const transportGLSL = randomGLSL + `
uniform float flight;
uniform vec2 hatch;
vec3 drifting(vec3 p, vec3 source, float t, vec2 door) {
  if (t >= 1.) return p;
  uint k = uint(gl_VertexID) * 5u;
  vec3 r = random3(k);
  if (door.x < 0.) {
    // The dials redistribute the dust in place. No return to the drawers.
    float f = smoothstep(.44*r.x,.51+.49*r.x,t);
    return mix(source,p,f);
  }
  if (r.z < .31) {
    vec2 slot = (door - camera.xy + (r.xy-.5)*vec2(.023,.011)*size) * 5.25 / camera.z;
    vec3 handle = vec3(slot.x,-.95,camera.w-slot.y);
    float f = smoothstep(.105+.418*r.x,.73+.27*r.x,t);
    vec3 a = mix(source,handle,smoothstep(0.,.095,t));
    vec3 lift = vec3(.02,.03,1.3+.42*r.y);
    vec3 centre = vec3(0.,0.,origin.y);
    vec3 target = mix(centre,p,smoothstep(.27,.96,f));
    return mix(a,target,f)+4.*f*(1.-f)*lift;
  }
  float f = smoothstep(.23+.34*r.x,.77+.23*r.x,t);
  vec3 arc = vec3(.57*(r.x-.5),r.y-.5,.06+.49*r.x);
  return mix(source,p,f) + 4.*f*(1.-f)*arc;
}
`

export const fieldsGLSL = `
uniform int family;
uniform vec3 rule;
vec3 field(vec3 p) {
  float x=p.x,y=p.y,z=p.z;
  if (family == 0) return vec3(rule.x*(y-x), x*(rule.y-z)-y, x*y-rule.z*z);
  if (family == 1) return vec3(-y-z, x+rule.x*y, rule.z+z*(x-rule.y));
  if (family == 2) {
    float g = -5./7.*x+.5*(rule.z+5./7.)*(abs(x+1.)-abs(x-1.));
    return vec3(rule.x*(y-x-g),x-y+z,-rule.y*y);
  }
  if (family == 3) return sin(p.yzx)-rule*p;
  return vec3(rule.x*x+y*z,rule.y*x-.4*y-x*z,-rule.z*z-x*y);
}
`
