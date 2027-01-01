import * as T from 'three'
import { seat } from './placement.ts'
import type { Piece } from '~/lib/cabinet'

// The glass sits on its own upright, in front of the specimen pin.
// The same frame is used to turn the brass bezel and to trace the rays.
export function loupe(id: Piece, dim: number[], eye: number[]) {
  const { x, y, z } = seat(id, dim)
  const sample = new T.Vector3(x, y, z)
  const axis = new T.Vector3().fromArray(eye).sub(sample).normalize()
  const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 0, 1), axis)
  const [r, dx, dy, gap] =
    id === 'teeth' ? [38, 13.5, 21, 61] : id === 'bee-swarm' ? [42.5, 1.25, 19.83, 53] : [57, 13, 29, 62]
  const centre = sample.clone().add(new T.Vector3(dx, dy, gap).applyQuaternion(q))
  return { centre, axis, q, r, gap }
}

// A circular biconvex lens. Intersect the near sphere, refract at the
// air/glass boundary, do the reverse at the far sphere and project the
// ray's intercept in the specimen plane into the high resolution still.
export const refraction = /* glsl */ `
uniform vec4 uLens[2],uAxis[2];
uniform mat4 uProject,uInverse;
uniform vec3 uEye;
vec3 magnified(vec2 uv,vec3 col) {
  if (uLift>.27) return col;
  for(int i=0;i<2;i++){
    if(uLens[i].w<=0.) continue;
    vec3 middle=uLens[i].xyz;
    float r=uLens[i].w;
    vec3 axis=uAxis[i].xyz;
    vec3 origin=uEye-middle;
    vec4 p=uInverse*vec4(uv*2.-1.,0.,1.);
    vec3 v=normalize(p.xyz/p.w-uEye);
    float plane=-dot(origin,axis)/dot(v,axis);
    float d=length(origin+plane*v);
    if(d>r+.23)continue;
    const float n=1.517;
    float R=181.;
    vec3 offset=axis*(sqrt(R*R-r*r)-1.71);
    vec3 a=origin+offset;
    float b=dot(a,v);
    vec3 first=origin+v*(-b-sqrt(max(0.,b*b-dot(a,a)+R*R)));
    vec3 normal=normalize(first+offset);
    vec3 inner=refract(v,normal,1./n);
    vec3 s=first-offset;
    float h=dot(s,inner);
    vec3 last=first+inner*(-h+sqrt(max(0.,h*h-dot(s,s)+R*R)));
    vec3 outRay=refract(inner,normalize(offset-last),n);
    vec3 hit=middle+last-outRay*((uAxis[i].w+dot(axis,last))/dot(axis,outRay));
    vec4 projected=uProject*vec4(hit,1.);
    vec2 lookup=projected.xy/projected.w*.5+.5;
    vec3 through=textureLod(uImage,lookup,0.).rgb;
    vec2 dx=1.42/vec2(textureSize(uImage,0));
    vec3 soft=.25*(textureLod(uImage,lookup+dx,0.).rgb+textureLod(uImage,lookup-dx,0.).rgb+
      textureLod(uImage,lookup+vec2(dx.x,-dx.y),0.).rgb+textureLod(uImage,lookup+vec2(-dx.x,dx.y),0.).rgb);
    through=clamp(1.51*through-.51*soft,0.,1.);
    vec3 flash=reflect(v,normal);
    vec2 q=flash.xy/max(.014,flash.z);
    float frame=abs(q.x+.47)+abs(q.y-.49)*.026;
    float shine=exp(-pow(frame/.129,2.))*smoothstep(.056,.13,abs(q.y-.45));
    float edge=exp(-abs(d-r)*.714);
    vec3 glass=through*vec3(.98,.997,.983)+vec3(.028,.047,.046)+vec3(.183,.214,.248)*shine;
    glass+=vec3(.51,.701,.787)*(.13+.31*max(0.,flash.y))*edge;
    return mix(col,glass,(1.-smoothstep(.0,.26,uLift))*(1.-smoothstep(r-.81,r+.17,d)));
  }
  return col;
}
`
