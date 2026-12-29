import { useAnimations, useGLTF } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, type MutableRefObject } from 'react'
import * as T from 'three'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import apatosaurus from './assets/apatosaurus.glb?url'
import hadrosaur from './assets/hadrosaur.glb?url'
import { COMMON } from './glsl'
import { arrivals, bearingToCrater, cooling, lightForPlants, PLACES, smooth, sunAt, weather, type PlaceId, type V3 } from './model'
import { fbm, noise, noiseVolume, random } from './noise'
import { broadleaf, conifer, fern, leafAtlas, palm } from './plants'
import { isUpright, Rig, type Pose } from './Rig'
import { SHADOW, SKY } from './sky'
import { Triceratops, type Stand } from './Triceratops'

/** Metres. The visitor stands at the origin and looks along -z; `face` is the compass bearing of that view in degrees. */
type Plant = 'conifer' | 'palm' | 'broadleaf'
type Beast = { url: string; long: number; color: string; at: [number, number]; walk: number; turn?: number }
type Land = { face: number; eye: number; sea: number | null; height: (x: number, d: number) => number; soil: [string, string]; plants: [Plant, number, (x: number, d: number) => boolean, number, number][]; ferns: number; beasts: Beast[]; haze: number; lava?: boolean
  /** River mist, how close the eye stays to rising water, the one animal standing close by, and ground kept free of plants for it. */
  mist?: number; over?: number; close?: { wide: Stand; tall: Stand }; bare?: (x: number, d: number) => boolean }
const bump = (x: number, d: number, f: number, o: number) => fbm(x * f, 3.7, d * f, o)
/** The two banks of the river at Tanis: how far ahead the water begins and ends. */
const nearBank = (x: number) => 14 + x * .16 + 2.4 * Math.sin(x / 17 + 1), farBank = (x: number) => 92 + x * .25 + 8 * Math.sin(x / 39)
const LANDS: Record<PlaceId, Land> = {
  gulf: {
    face: 176, eye: 4.4, sea: 0, soil: ['#b99d74', '#5d5136'], haze: .00075,
    height: (x, d) => { const shore = 46 + 14 * Math.sin(x / 90) + x * x / 5200 * -1; const s = shore - d; return (s > 0 ? 2.7 * (1 - Math.exp(-s / 26)) + bump(x, d, .035, 4) * 1.5 * smooth(0, 30, s) : s * .055) + smooth(70, 260, Math.abs(x)) * smooth(-60, 120, s) * 7 },
    plants: [['palm', 70, (x, d) => Math.abs(x) > 26 && d < 60, 7, 14], ['conifer', 90, (x, d) => Math.abs(x) > 74 && d < 40, 14, 26]], ferns: 70,
    beasts: [{ url: apatosaurus, long: 27, color: '#5a5148', at: [-62, 74], walk: 1.1 }, { url: apatosaurus, long: 21, color: '#4d463f', at: [-100, 84], walk: 1.1 }],
  },
  tanis: {
    face: 195, eye: 1.5, over: 1.35, mist: .024, sea: 0, soil: ['#574c3d', '#3c4326'], haze: .0062,
    height: (x, d) => {
      const near = nearBank(x) - d, far = d - farBank(x)
      if (near > 0) return .95 * (1 - Math.exp(-near / 3.4)) + bump(x, d, .11, 4) * .5 * smooth(1.5, 7, near) * smooth(4.5, 11, Math.hypot(x - 1.5, d - 6)) + smooth(26, 80, Math.abs(x)) * smooth(0, 18, near) * 3
      if (far > 0) return 3 * (1 - Math.exp(-far / 9)) + bump(x, d, .022, 4) * 2.4 * smooth(0, 30, far) + smooth(120, 900, d) * 30 * (.6 + bump(x, d, .0035, 3))
      return -2.6 * smooth(0, 7, Math.min(-near, -far))
    },
    plants: [['conifer', 460, (x, d) => d > farBank(x) + 5 || Math.abs(x) > 52 && d < nearBank(x) - 8, 12, 27], ['broadleaf', 170, (x, d) => d > farBank(x) + 1 && d < farBank(x) + 60 || Math.abs(x) > 40 && d < nearBank(x) - 5, 4, 9]], ferns: 520,
    beasts: [], close: { wide: { x: 1.4, d: 5.2, turn: -50 }, tall: { x: -.25, d: 5.2, turn: -34 } }, bare: (x, d) => x > -1.9 && x < 7 && d < 10 || Math.abs(x) < .5 + d * .34 && d < 5 || bump(x, d, .21, 2) < .02,
  },
  europe: {
    face: 262, eye: 6.2, sea: 0, soil: ['#857a66', '#4a4c2b'], haze: .0008,
    height: (x, d) => { const shore = 42 + 26 * noise(x * .012, 1, 4) - x * .16, s = shore - d, isle = 34 * Math.max(0, 1 - Math.hypot((x - 210) / 210, (d - 620) / 90)) ** .7 + 22 * Math.max(0, 1 - Math.hypot((x + 330) / 190, (d - 880) / 90)) ** .7; return (s > 0 ? 3.6 * (1 - Math.exp(-s / 11)) + bump(x, d, .05, 5) * 2.4 * smooth(0, 18, s) : Math.max(-9, s * .16)) + isle * (1 + bump(x, d, .02, 3)) * (isle > 0 ? 1 : 0) + smooth(30, 200, -x) * smooth(0, 90, s) * 13 },
    plants: [['conifer', 130, (x, d) => (x < -26 || x > 40) && d < 90 || d > 500, 9, 17], ['palm', 60, (x, d) => Math.abs(x) > 17 && d < 60, 3, 6]], ferns: 170,
    beasts: [{ url: hadrosaur, long: 8, color: '#4f4a40', at: [13, 30], walk: .5 }, { url: hadrosaur, long: 6.6, color: '#474338', at: [4, 34], walk: .5 }],
  },
  india: {
    face: 20, eye: 5, sea: null, soil: ['#4b4038', '#3d3a26'], haze: .0007, lava: true,
    height: (x, d) => 1.2 + bump(x, d, .014, 5) * 3 + smooth(260, 900, d) * 46 * (1 + .7 * bump(x, d, .003, 3)) + smooth(900, 1500, d) * 70 * Math.max(0, 1 + 1.3 * bump(x, d, .0016, 2)),
    plants: [['conifer', 110, (x, d) => (Math.abs(x) > 24 || d > 80) && d < 330, 10, 21], ['palm', 60, (x, d) => Math.abs(x) > 12 && d < 200, 5, 9]], ferns: 130,
    beasts: [{ url: apatosaurus, long: 18, color: '#4a423b', at: [17, 66], walk: .9 }, { url: apatosaurus, long: 14, color: '#433c36', at: [-9, 78], walk: .9 }],
  },
}

const DOME_F = SKY + /* glsl */`
varying vec3 vD;uniform float uMinutes;
void main(){
  vec3 d=normalize(vD);vec3 c=skyBase(d);float y=max(d.y,0.),mu=dot(d,uSun);
  if(uMist>0.){float k=uMist*2.4/max(d.y,.006);c=mix(c,mistColor(d),1.-exp(-k));}
  if(uStars>0.){vec3 g=d*150.,id=floor(g);float s=hash13(id);c+=uStars*step(.9925,s)*smoothstep(.27,.0,length(fract(g)-.5))*(.10+1.7*pow(hash13(id+7.),5.))*vec3(.85,.92,1.)*smoothstep(0.,.12,y);
    c+=uStars*vec3(.10,.115,.16)*pow(sat(fbmv(d*1.4+.3)*1.2-abs(dot(d,normalize(vec3(.75,.35,.5))))*1.15),2.)*.55;}
  vec2 q=d.xz/(d.y+.11);
  float n=vol(vec3(q*.055+uTime*.0004,.3)).r*.8+vol(vec3(q*.15+uTime*.0007,.6)).g*.42+vol(vec3(q*.46,.1)).b*.22;
  float cl=smoothstep(.84,1.14,n+uCloudy)*smoothstep(.015,.14,d.y);
  float up=vol(vec3((q+uSun.xz*.9)*.055+uTime*.0004,.3)).r*.8+vol(vec3((q+uSun.xz*.9)*.15,.6)).g*.42;
  vec3 lit=uSunCol*(.10+.24*sat((n-up)*2.4+.35)+.65*pow(sat(mu),7.))+uHor*.42+uZen*.4+vec3(1.,.4,.15)*uGlow*.30*sat(dot(d,uTo)*.5+.5)+vec3(1.,.21,.05)*uHeat*.65;
  c=mix(c,lit*(1.-.75*uDark),cl*.86);
  c+=uSunCol*smoothstep(.99988,.99995,mu)*24.*(1.-cl)*(1.-uDark);
  if(uGlow>0.){ // the fire and thrown rock standing over the horizon
    vec3 f=normalize(vec3(d.x,0.,d.z));float az=acos(clamp(dot(f,uTo),-1.,1.))*sign(cross(f,uTo).y),el=asin(d.y);
    float h=.02+uRise*.60,w=.06+uRise*.56;
    vec2 e=vec2(az/w,el/h);float b=vol(vec3(e*.30,uTime*.003)).b*.85+vol(vec3(e*.75,uTime*.005)).b*.42+vol(vec3(e*1.9,.4)).b*.18;
    float r=length(e*vec2(1.,.94))+(b-.85)*.40;float m=smoothstep(1.02,.66,r)*smoothstep(-.002,.008,el);
    float core=sat(1.12-r*.72+(b-.9)*.75);float side=sat(.5+.5*az/w*-sign(uSun.x*uTo.z-uSun.z*uTo.x));
    vec3 pl=heatColor(sat(core*(.10+.80*uGlow)*(1.12-.62*sat(e.y))))*(.35+2.1*uGlow)+vec3(.30,.20,.145)*(.22+.55*b*side)*(uSunCol*.34+uHor*.5);
    c=mix(c,pl,m*(1.-.55*uDark));}
  if(uHeat>0.){float k=vol(vec3(q*.33,uTime*.006)).b*.7+vol(vec3(q*1.4,uTime*.013)).b*.4;c+=heatColor(sat(.25+.5*uHeat*k))*uHeat*pow(k,2.6)*1.7*smoothstep(0.,.22,y);}
  gl_FragColor=vec4(c,1.);
}`
const LAND_V = `varying vec3 vW,vN;void main(){vW=position;vN=normal;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`
const LAND_F = SKY + SHADOW + /* glsl */`
varying vec3 vW,vN;uniform vec3 uSoil,uMoss;uniform vec4 uBelly;uniform float uSlick;uniform float uWet,uSnow,uBurn,uGreen;
void main(){
  float far=smoothstep(10.,160.,length(vW-cameraPosition));
  vec3 n=normalize(vN+((vol(vW*.21).rgb-.5)*.7+(vol(vW*.9).rgb-.5)*.45)*(1.-far*.7));
  float a=vol(vec3(vW.xz*.021,.2)).r,b=vol(vec3(vW.xz*.13,.5)).b,g=vol(vec3(vW.xz*.93,.5)).b;
  float grow=smoothstep(.42,.62,a+(b-.6)*.5)*smoothstep(uWet+.6,uWet+2.6,vW.y);
  vec3 c=mix(uSoil,uMoss,grow*uGreen)*(.52+.5*b+.42*g);c=mix(c,c*vec3(.30,.27,.26),uBurn);
  c*=mix(.42,1.,smoothstep(uWet-.1,uWet+.9,vW.y));
  float sn=uSnow*smoothstep(.35,.72,n.y+(b-.6)*.5)*smoothstep(uWet,uWet+.4,vW.y);c=mix(c,vec3(.66,.72,.80),sn*.94);
  vec3 L=uAmb*(.55+.45*n.y)+uSunCol*max(0.,dot(n,uSun))*(1.-uDark)*.85*shadow(vW)+vec3(1.,.42,.16)*uGlow*max(0.,dot(n,normalize(uTo+vec3(0.,.35,0.))))*.8+vec3(1.,.22,.06)*uHeat*(.4+.4*n.y);
  if(uCast>.5){vec2 q=vW.xz-uBelly.xy;q-=uBelly.zw*clamp(dot(q,uBelly.zw)/dot(uBelly.zw,uBelly.zw),0.,1.);L*=1.-.62*exp(-dot(q,q)/1.1);}
  c*=L;
  if(uSlick>0.){vec3 V=normalize(cameraPosition-vW);float pool=smoothstep(.50,.60,vol(vec3(vW.xz*.085,.9)).r+(g-.5)*.10-smoothstep(.7,1.5,vW.y)*.10),edge=smoothstep(.75,.1,vW.y),shine=max(pool,edge)*(1.-far)*(1.-uSnow);
    vec3 m=normalize(mix(n,vec3(0.,1.,0.),.55+.42*pool)),q=reflect(-V,m);q.y=abs(q.y)+.02;float f=.03+.97*pow(1.-max(dot(V,m),0.),5.);
    c=mix(c,c*.42,shine*.8)+(skyBase(normalize(q))*f*mix(.35,1.,shadow(vW)))*shine;}
  if(uLava>0.){float d=-vW.z;float v=abs(vol(vec3(vW.x*.0021+a*.05,d*.0011,.3)).r-.5)+.35*abs(vol(vec3(vW.xz*.011,.7)).g-.5);float river=smoothstep(.030,.004,v)*smoothstep(240.,420.,d);c+=heatColor(.40+.42*river*(.6+.6*g))*river*uLava*2.1;c+=vec3(1.,.2,.03)*uLava*smoothstep(.10,.0,v)*smoothstep(240.,420.,d)*.09;}
  gl_FragColor=vec4(haze(c,vW,cameraPosition),1.);
}`
const WATER_V = COMMON + /* glsl */`
varying vec3 vW,vN;varying float vSteep;uniform float uTime,uLevel,uFront,uWall,uRough;
uniform float uSwell;
float up(vec2 p){float d=-p.y+(vol(vec3(p.x*.0022,.3,uTime*.01)).r-.5)*110.;float k=smoothstep(uFront,uFront+70.+uWall*.9,d);float lip=exp(-pow((d-uFront-60.-uWall*.7)/(24.+uWall*.4),2.));
  return uLevel+uWall*(k+lip*.16)+(vol(vec3(p*.012,uTime*.05)).r-.5)*(.5*uSwell+uRough*3.2+uWall*.10*k)+(vol(vec3(p*.05,uTime*.09)).r-.5)*(.24*uSwell+uRough*1.2);}
void main(){vec2 p=position.xz;float h=up(p);vW=vec3(p.x,h,p.y);vSteep=(up(p+vec2(0.,-9.))-h)/9.;float e=2.5+length(p)*.012;vN=normalize(vec3(h-up(p+vec2(e,0.)),e,h-up(p+vec2(0.,e))));gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);}`
const WATER_F = SKY + /* glsl */`
varying vec3 vW,vN;varying float vSteep;uniform float uRough,uIce,uMud,uWall,uRun,uSwell;
void main(){
  vec3 e=cameraPosition-vW;float l=length(e);e/=l;
  float calm=mix(1.,.28,smoothstep(20.,500.,l));
  vec2 p=vW.xz-vec2(uRun,0.);vec3 r=vol(vec3(p*.09+uTime*.012,uTime*.03)).rgb*.55+vol(vec3(p*.31-uTime*.02,uTime*.06)).rgb*.35+vol(vec3(p*1.1+uTime*.05,uTime*.1)).rgb*.2;
  vec3 g=normalize(vN);
  vec3 n=normalize(mix(vec3(0.,1.,0.),g,.85)+vec3(r.x-.55,0.,r.y-.55)*(.42*uSwell+uRough*1.1)*calm);
  float f=.02+.98*pow(sat(1.-dot(n,e)),5.);vec3 q=reflect(-e,n);q.y=abs(q.y)+.01;
  vec3 deep=mix(vec3(.012,.040,.045),vec3(.10,.070,.045),uMud);
  vec3 L=uAmb+uSunCol*max(0.,uSun.y+.12)*(1.-uDark)*.6+vec3(1.,.36,.12)*(uGlow*.5+uHeat*.5);
  vec3 up=skyBase(normalize(q));
  if(uMist>0.){ // the trees of the far bank stand on their heads in the water
    float az=q.x/max(.05,-q.z),h=(.15+.13*(vol(vec3(az*.9,.31,.7)).r-.5)*2.+.09*(vol(vec3(az*5.,.8,.2)).b-.5))*step(q.z,0.);
    up=mix(up,mistColor(normalize(vec3(q.x,0.,q.z)))*.62,smoothstep(h+.05,h-.05,q.y)*.85*(1.-uIce));f=mix(f,1.,.22*sat(1.-uRough));}
  vec3 c=deep*L*2.2+up*f;
  float s=max(0.,dot(normalize(q),uSun));c+=uSunCol*(pow(s,320.)*7.+pow(s,34.)*.28)*(1.-uDark)*f*4.;
  float foam=smoothstep(.10,.55,vSteep+(r.z-.55)*.8*step(.03,vSteep))+smoothstep(.70,.86,r.x*.6+r.z*.55)*(uRough*.7+.04);
  c=mix(c,vec3(.72,.70,.66)*L*.85,sat(foam)*.85);
  c=mix(c,vec3(.52,.60,.68)*L*(.75+.4*r.x),uIce*.93);
  gl_FragColor=vec4(haze(c,vW,cameraPosition),1.);
}`
const PLANT_V = COMMON + /* glsl */`
attribute float kind;varying vec2 vUv2;varying vec3 vW,vN;varying float vK,vI;uniform float uTime,uWind,uGrow;
void main(){
  mat4 m=modelMatrix*instanceMatrix;vec3 o=m[3].xyz;vec3 p=position*uGrow;vec4 w=m*vec4(p,1.);
  float tall=w.y-o.y;float g=sin(uTime*1.3+o.x*.21+o.z*.13)*.5+sin(uTime*2.9+o.x*.5+position.y*6.)*.3;
  w.x+=(g*.016+uWind*(.16+.06*g+.05*sin(uTime*13.+o.z)))*tall*tall*.05+uWind*sin(uTime*17.+position.y*30.)*.06*step(.01,kind);
  vUv2=uv;vW=w.xyz;vN=normalize(mat3(m)*normal);vK=kind;vI=hash12(o.xz);gl_Position=projectionMatrix*viewMatrix*w;
}`
const PLANT_F = SKY + /* glsl */`
varying vec2 vUv2;varying vec3 vW,vN;varying float vK,vI;uniform sampler2D uLeaf;uniform vec3 uTint;uniform float uDrop,uBrown,uSnow;
void main(){
  bool wood=vK<.01;vec3 c;
  if(wood)c=vec3(.060,.046,.036)*(.6+.8*vol(vW*vec3(3.,.5,3.)).b);
  else{if(vK<uDrop)discard;vec4 t=texture2D(uLeaf,vUv2);if(t.a<.36)discard;c=t.rgb/max(t.a,.01);c=c*c*uTint*(.62+.76*vI);c=mix(c,vec3(dot(c,vec3(.5)))*vec3(1.05,.66,.36),uBrown);}
  vec3 n=normalize(vN);if(!gl_FrontFacing)n=-n;vec3 v=normalize(vW-cameraPosition);
  float s=dot(n,uSun);float sun=(max(0.,s)*.75+max(0.,-s)*(wood?0.:.55)+(wood?0.:pow(sat(dot(v,uSun)),5.)*.8));
  vec3 L=uAmb*(.62+.38*n.y)+uSunCol*sun*(1.-uDark)*.72+vec3(1.,.42,.16)*uGlow*(.25+.5*abs(dot(n,uTo)))+vec3(1.,.22,.06)*uHeat*(.35+.35*n.y);
  c*=L;c=mix(c,vec3(.62,.69,.78)*L,uSnow*smoothstep(.25,.8,abs(n.y)+.15)*(wood?.35:.85));
  gl_FragColor=vec4(haze(c,vW,cameraPosition),1.);
}`
/** Glowing grains high up, and glass beads, ash or snow close by. */
const FALL_V = COMMON + /* glsl */`
attribute vec4 seed;attribute vec2 corner;uniform float uTime,uStones,uBeads,uFlakes,uAspect;uniform vec3 uTo;varying float vA,vT,vK;varying vec2 vC;
void main(){
  vec3 a,b;float w;vC=corner;
  if(seed.w<.62){ // high
    float rate=.16+.34*seed.z,k=uTime*rate+seed.x*17.,ph=fract(k),id=floor(k);vec2 r=vec2(hash12(vec2(id,seed.x*91.)),hash12(vec2(seed.y*77.,id)));
    float az=r.x*6.2832,el=.10+1.15*r.y*r.y;vec3 d=vec3(cos(az)*cos(el),sin(el),sin(az)*cos(el));
    vec3 way=normalize(-uTo*.9+vec3((r.x-.5)*.5,-.72,(r.y-.5)*.5));vec3 o=cameraPosition+d*2200.;
    float run=760.*(.4+seed.z);a=o+way*run*ph;b=a-way*run*(.10+.16*seed.y);
    vA=step(hash12(vec2(id,seed.z*33.)),uStones)*sin(ph*3.1416)*(.55+2.2*pow(seed.y,3.));vT=.62+.38*seed.y;w=.0014+.0026*seed.y*seed.y;vK=0.;
  }else{
    float v=mix(6.,1.1,step(.001,uFlakes)*(1.-step(.001,uBeads)));vec3 q=fract(seed.xyz*vec3(1.,1.,1.)+vec3(0.,-uTime*v/22.,0.)+vec3(sin(uTime*.4+seed.x*20.)*.01*uFlakes,0.,0.));
    a=cameraPosition+vec3((q.x-.5)*44.,(q.y-.5)*22.,(q.z-.5)*44.);float bead=step(.001,uBeads);
    b=a+vec3(.02,mix(.035,.30,bead),0.);vA=mix(uFlakes*.8,uBeads*.55,bead)*smoothstep(1.5,5.,length(a-cameraPosition));vT=bead;w=mix(.0021,.0008,bead)*(.5+seed.x);vK=1.;
  }
  vec4 A=projectionMatrix*viewMatrix*vec4(a,1.),B=projectionMatrix*viewMatrix*vec4(b,1.);
  if(A.w<.1||B.w<.1||vA<.003){gl_Position=vec4(9.);return;}
  vec2 s=(A.xy/A.w-B.xy/B.w)*vec2(uAspect,1.);vec2 n=normalize(vec2(-s.y,s.x)+1e-6)/vec2(uAspect,1.);
  vec4 P=mix(B,A,corner.y);P.xy+=n*corner.x*w*P.w*(vK>.5?6./max(2.,A.w)*2.:1.);gl_Position=P;
}`
const FALL_F = COMMON + /* glsl */`varying float vA,vT,vK;varying vec2 vC;uniform vec3 uAmb;void main(){float e=1.-abs(vC.x);float a=vA*e*(vK<.5?vC.y*vC.y:1.);vec3 c=vK<.5?mix(vec3(1.,.40,.12),vec3(1.,.86,.66),vT*vC.y)*4.2:mix(uAmb*1.6+.01,uAmb+vec3(.55,.30,.14),vT);gl_FragColor=vec4(c*a,a*(vK<.5?0.:1.));}`

/** A soft streak on the ground away from the sun: cheaper than shadow maps and enough at this distance. */
const SHADE_V = COMMON + /* glsl */`
attribute vec4 spot;varying vec2 vC;varying float vD;uniform vec3 uSun;
void main(){vec2 away=-normalize(uSun.xz+1e-4);float len=spot.w*min(3.2,1./max(.2,uSun.y/length(uSun.xz)));float t=position.y;vec2 side=vec2(-away.y,away.x);
  vec2 p=spot.xz+away*(t*len-.3)+side*position.x*spot.w*mix(.05,.15,sin(sat(t)*3.14));vC=vec2(position.x,t);vec3 w=vec3(p.x,spot.y+.12+t*.10,p.y);vD=length(w-cameraPosition);gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);gl_Position.z-=.0006*gl_Position.w;}`
// max(): the interpolated edge runs a hair past 1, and one NaN pixel turns the whole frame black in the bloom.
const SHADE_F = `varying vec2 vC;varying float vD;uniform vec3 uSunCol;uniform float uDark,uSnow;void main(){float a=smoothstep(1.,.1,abs(vC.x))*smoothstep(0.,.06,vC.y)*pow(max(0.,1.-vC.y),.8)*smoothstep(220.,60.,vD);gl_FragColor=vec4(0.,0.,0.,a*.62*(1.-uDark)*min(1.,uSunCol.x*3.)*(1.-uSnow*.5));}`

const linear = (hex: string) => { const c = new T.Color(hex); return new T.Vector3(c.r, c.g, c.b) }
const mixTo = (out: T.Vector3, stops: readonly (readonly [number, V3])[], x: number) => {
  let i = 1; while (i < stops.length - 1 && stops[i][0] < x) i++
  const [a, p] = stops[i - 1], [b, q] = stops[i], t = smooth(a, b, x); return out.set(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t)
}
/** Colours of a clear sky by the height of the sun (sine). */
const ZENITH = [[-.3, [.0035, .0075, .020]], [-.1, [.009, .017, .05]], [.06, [.05, .085, .20]], [.35, [.038, .115, .30]], [.7, [.05, .15, .38]]] as const satisfies readonly (readonly [number, V3])[]
const HORIZON = [[-.3, [.013, .023, .044]], [-.1, [.085, .055, .075]], [.05, [.56, .26, .12]], [.35, [.47, .30, .15]], [.7, [.34, .42, .50]]] as const satisfies readonly (readonly [number, V3])[]
const SUNLIGHT = [[-.06, [0, 0, 0]], [.02, [1.5, .52, .16]], [.35, [3.7, 2.2, 1.12]], [.7, [3.6, 3.1, 2.5]]] as const satisfies readonly (readonly [number, V3])[]

export type Moment = { kind: 'day'; minutes: MutableRefObject<number> } | { kind: 'years'; years: MutableRefObject<number>; clear: boolean }

export function Ground({ place, moment, resetKey, still }: { place: PlaceId; moment: Moment; resetKey: string; still: boolean }) {
  const { size, scene } = useThree(), light = isUpright(size) || size.height <= 510, land = LANDS[place], face = land.face * Math.PI / 180
  const at = useMemo(() => Object.fromEntries(arrivals(place).map(a => [a.id, a.at])) as Record<string, number>, [place])
  const shared = useMemo(() => {
    const u = <V,>(value: V) => ({ value })
    const b = bearingToCrater(place) - face
    return {
      uNoise: u(noiseVolume()), uSun: u(new T.Vector3(0, 1, 0)), uSunCol: u(new T.Vector3()), uZen: u(new T.Vector3()), uHor: u(new T.Vector3()), uAmb: u(new T.Vector3()), uTo: u(new T.Vector3(Math.sin(b), 0, -Math.cos(b))),
      uTime: u(0), uHeat: u(0), uDark: u(0), uGlow: u(0), uRise: u(0), uStars: u(0), uHaze: u(land.haze), uMist: u(land.mist ?? 0), uRun: u(0), uLight: u(new T.Matrix4()), uShade: u<T.Texture | null>(null), uCast: u(0), uBelly: u(new T.Vector4(0, 0, 1, 0)), uSwell: u(place === 'tanis' ? .2 : 1), uSlick: u(place === 'tanis' ? 1 : 0), uLava: u(land.lava ? 1 : 0), uCloudy: u(0), uMinutes: u(0), uSoil: u(linear(land.soil[0])), uMoss: u(linear(land.soil[1])), uWet: u(land.sea ?? -50), uSnow: u(0), uBurn: u(0), uGreen: u(1),
      uLevel: u(0), uFront: u(9999), uWall: u(0), uRough: u(0), uIce: u(0), uMud: u(place === 'tanis' ? .55 : .1), uWind: u(0), uDrop: u(0), uBrown: u(0), uLeaf: u(leafAtlas()), uStones: u(0), uBeads: u(0), uFlakes: u(0), uAspect: u(1),
    }
  }, [place, face, land])
  const kit = useMemo(() => {
    const mat = (vertexShader: string, fragmentShader: string, more: T.ShaderMaterialParameters = {}, own: Record<string, { value: unknown }> = {}) => new T.ShaderMaterial({ vertexShader, fragmentShader, uniforms: { ...shared, ...own }, ...more })
    // ground: fine near the visitor, coarse far away
    const n = light ? 150 : 230, spots: number[] = [], index: number[] = [], stretch = (t: number, far: number) => Math.sign(t) * (Math.abs(t) * 26 + (far - 26) * Math.abs(t) ** 3.4)
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const x = stretch(i / n * 2 - 1, 1500), d = -30 + stretch(j / n, 2100); spots.push(x, land.height(x, d), -d) }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = j * (n + 1) + i; index.push(k, k + 1, k + n + 1, k + 1, k + n + 2, k + n + 1) }
    const soil = new T.BufferGeometry(); soil.setAttribute('position', new T.Float32BufferAttribute(spots, 3)); soil.setIndex(index); soil.computeVertexNormals()
    const wide = light ? 90 : 150, deep = light ? 200 : 340, wet: number[] = [], wi: number[] = []
    for (let j = 0; j <= deep; j++) for (let i = 0; i <= wide; i++) { const d = -60 + 3400 * (j / deep) ** 1.75; wet.push(stretch(i / wide * 2 - 1, 2600), 0, -d) }
    for (let j = 0; j < deep; j++) for (let i = 0; i < wide; i++) { const k = j * (wide + 1) + i; wi.push(k, k + 1, k + wide + 1, k + 1, k + wide + 2, k + wide + 1) }
    const sea = new T.BufferGeometry(); sea.setAttribute('position', new T.Float32BufferAttribute(wet, 3)); sea.setIndex(wi)
    // plants
    const r = random(place.length * 31 + 7), dummy = new T.Object3D(), groups: { mesh: T.InstancedMesh; fern: boolean }[] = [], spots4: number[] = []
    const tint: Record<Plant | 'fern', V3> = { conifer: [.105, .145, .075], palm: [.17, .21, .085], broadleaf: [.17, .20, .075], fern: land.close ? [.135, .155, .05] : [.155, .225, .07] }
    const plant = (make: (seed: number) => T.BufferGeometry, kind: Plant | 'fern', count: number, put: () => [number, number] | null, small: number, tall: number) => {
      for (let v = 0; v < 3; v++) {
        const uniforms = { uTint: { value: new T.Vector3(...tint[kind]) }, uGrow: { value: 1 }, uDrop: { value: 0 }, uBrown: { value: 0 } }
        const mesh = new T.InstancedMesh(make(v * 13 + kind.length), mat(PLANT_V, PLANT_F, { side: T.DoubleSide }, uniforms), Math.ceil(count / 3)); mesh.frustumCulled = false; let used = 0
        for (let i = 0; i < mesh.count; i++) for (let tries = 0; tries < 30; tries++) {
          const spot = put(); if (!spot) continue
          const [x, d] = spot, y = land.height(x, d); if (land.sea !== null && y < land.sea + .55) continue
          dummy.position.set(x, y - .1, -d); dummy.rotation.set((r() - .5) * .07, r() * 6.28, (r() - .5) * .07); const s = small + (tall - small) * r() ** 1.4; dummy.scale.set(s, s, s); dummy.updateMatrix(); mesh.setMatrixAt(used++, dummy.matrix); if (d < 230) spots4.push(x, y, -d, s); break
        }
        mesh.count = used; groups.push({ mesh, fern: kind === 'fern' })
      }
    }
    for (const [kind, count, ok, small, tall] of land.plants) plant(kind === 'conifer' ? s => conifer(s) : kind === 'palm' ? palm : broadleaf, kind, light ? count * .6 : count, () => { const near = r() < .5, x = (r() * 2 - 1) * (near ? 170 : 620), d = 8 + (near ? 210 : 760) * r(); return ok(x, d) ? [x, d] : null }, small, tall)
    plant(fern, 'fern', light ? land.ferns * .6 : land.ferns, () => { const d = 2.2 + 52 * r() ** 1.45, x = (r() * 2 - 1) * (5 + d * 1.05); return land.bare ? land.bare(x, d) ? null : [x, d] : Math.abs(x) < .16 * d && d < 7 ? null : [x, d] }, land.close ? .4 : .65, 1.5)
    const shade = new T.InstancedBufferGeometry(), strip: number[] = [], si: number[] = []; for (let i = 0; i <= 8; i++) strip.push(-1, i / 8, 0, 1, i / 8, 0); for (let i = 0; i < 8; i++) si.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
    shade.setAttribute('position', new T.Float32BufferAttribute(strip, 3)); shade.setIndex(si); shade.setAttribute('spot', new T.InstancedBufferAttribute(new Float32Array(spots4), 4)); shade.instanceCount = spots4.length / 4
    // falling things
    const many = light ? 1500 : 3200, fall = new T.InstancedBufferGeometry(), seeds = new Float32Array(many * 4); for (let i = 0; i < seeds.length; i++) seeds[i] = r()
    fall.setAttribute('corner', new T.Float32BufferAttribute([-1, 0, 1, 0, -1, 1, 1, 1], 2)); fall.setAttribute('position', new T.Float32BufferAttribute(new Array(12).fill(0), 3)); fall.setIndex([0, 1, 2, 1, 3, 2]); fall.setAttribute('seed', new T.InstancedBufferAttribute(seeds, 4)); fall.instanceCount = many
    return {
      soil, sea, groups, fall, shade, clock: 0, shadeLook: mat(SHADE_V, SHADE_F, { transparent: true, depthWrite: false, side: T.DoubleSide }),
      dome: mat('varying vec3 vD;void main(){vD=position;vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position=p.xyww;}', DOME_F, { side: T.BackSide, depthWrite: false, depthTest: false }),
      soilLook: mat(LAND_V, LAND_F, { side: T.DoubleSide }), water: mat(WATER_V, WATER_F, { side: T.DoubleSide }),
      fallLook: mat(FALL_V, FALL_F, { transparent: true, depthWrite: false, premultipliedAlpha: true, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, side: T.DoubleSide }),
    }
  }, [place, land, shared, light])
  useEffect(() => () => { for (const { mesh } of kit.groups) { mesh.geometry.dispose(); (mesh.material as T.Material).dispose(); mesh.dispose() } kit.soil.dispose(); kit.sea.dispose(); kit.fall.dispose(); kit.shade.dispose(); shared.uLeaf.value.dispose() }, [kit, shared])
  // After that day it is only there while there is light to see it by, or in the world where the light never went.
  // Later on a chart hangs on the right, so there it stands a step to the left.
  const upright = isUpright(size) && (!land.close || size.height > size.width), short = upright && size.height < 700, years = moment.kind === 'years', spot = useMemo(() => land.close && (upright ? short ? { ...land.close.tall, d: land.close.tall.d + 1 } : land.close.tall : years && size.width > 720 ? { ...land.close.wide, x: land.close.wide.x - .75 } : land.close.wide), [land, upright, short, years, size.width]), before = useRef(-1), standing = () => moment.kind === 'day' || moment.clear || moment.years.current < .03
  const sun = useRef<T.DirectionalLight>(null), hemi = useRef<T.HemisphereLight>(null), eyeUp = useRef(0), shake = useRef(0), roam = useRef({ on: true, run: 0 })
  const fog = useMemo(() => new T.FogExp2('#000', land.haze * 1.15), [land]); useEffect(() => { scene.fog = fog; return () => { scene.fog = null } }, [scene, fog])

  useFrame((_, raw) => {
    const u = shared, delta = Math.min(raw, .05); kit.clock += delta; u.uTime.value = kit.clock; u.uAspect.value = size.width / size.height
    const spin = (v: V3) => { const c = Math.cos(face), s = Math.sin(face); return u.uSun.value.set(v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c) }
    let dark = 0, dim = 0
    if (moment.kind === 'day') {
      const m = moment.minutes.current, w = weather(place, Math.max(0, m)); spin(sunAt(place, m)); u.uMinutes.value = m
      u.uHeat.value = m <= 0 ? 0 : w.heat * .95; dark = m <= 0 ? 0 : Math.max(w.dark, .42 * smooth(at.stones, at.stones + 9, m)); u.uStones.value = m <= 0 ? 0 : w.stones; u.uBeads.value = m <= 0 ? 0 : w.stones * (place === 'tanis' ? smooth(at.stones - .2, at.stones + 1.2, m) : smooth(at.stones + 2, at.stones + 7, m))
      u.uGlow.value = m <= 0 ? 0 : w.glow; u.uRise.value = m <= 0 ? 0 : 1.1 * (1 - Math.exp(-m / 3.2)); u.uWind.value = m <= 0 ? 0 : Math.max(w.wind, w.shake * .35); shake.current = m <= 0 ? 0 : w.shake
      u.uRough.value = Math.max(w.shake * .8, w.wind * .8, place === 'tanis' ? .55 * smooth(.5, 4, w.water) : 0); u.uFlakes.value = dark * .5; u.uSnow.value = 0; u.uBurn.value = 0; u.uGreen.value = 1; u.uIce.value = 0
      // The river runs to the sea, to the left; the surge pushes it the other way.
      if (place === 'tanis' && !still) { const flow = T.MathUtils.clamp((weather(place, Math.max(0, m + .2)).water - w.water) / .4, -1, 1); u.uRun.value += delta * (flow * 5 - .35) }
      if (at.tsunami !== undefined) {
        const top = place === 'gulf' ? 100 : 11, k = m - at.tsunami, come = smooth(-5, .4, k)
        u.uLevel.value = m <= 0 ? 0 : Math.min(0, w.water); u.uWall.value = k < -5 ? 0 : top * (.55 + .45 * come) * (1 - .93 * smooth(14, 60, k)) * smooth(-5, -4, k); u.uFront.value = 2600 - 2820 * come - 60
      } else { u.uLevel.value = Math.max(0, w.water); u.uWall.value = 0; u.uFront.value = 9999 }
      for (const { mesh } of kit.groups) { const own = (mesh.material as T.ShaderMaterial).uniforms; own.uDrop.value = 0; own.uBrown.value = 0; own.uGrow.value = 1 }
      roam.current.on = m < at.stones + 1.6; roam.current.run = m > at.surface ? 1 : 0
    } else {
      const y = moment.years.current, clear = moment.clear, plants = clear ? 1 : lightForPlants(y), cold = clear ? 0 : (cooling(y).dust + cooling(y).sulfur) / 2
      u.uSun.value.set(-.52, .46, -.72).normalize(); dark = clear ? .0 : (1 - plants) * .97 * smooth(0, .03, y) + plants * .12 * smooth(12, 4, y); dim = clear ? 0 : 1 - plants
      const dead = clear ? .25 * smooth(0, .1, y) * (1 - smooth(.5, 3, y)) : smooth(.02, .7, y) * (1 - .93 * smooth(4, 24, y))
      u.uHeat.value = 0; u.uGlow.value = 0; u.uStones.value = 0; u.uBeads.value = 0; u.uWind.value = 0; shake.current = 0; u.uRough.value = .05; u.uLevel.value = 0; u.uWall.value = 0; u.uFront.value = 9999
      u.uSnow.value = clear ? 0 : smooth(3, 10, cold) * (1 - smooth(4.5, 9, y)); u.uIce.value = clear ? 0 : smooth(6, 13, cold) * (1 - smooth(4, 7, y)); u.uFlakes.value = clear ? 0 : Math.max(.95 * u.uSnow.value * smooth(6, 3.5, y), .6 * (1 - smooth(0, .4, y))); u.uBurn.value = clear ? 0 : .75 * dead; u.uGreen.value = 1 - dead
      for (const { mesh, fern: isFern } of kit.groups) {
        const own = (mesh.material as T.ShaderMaterial).uniforms
        // Ferns come back first, as the pollen record of the Western Interior shows; trees take much longer.
        const gone = clear ? dead * .5 : isFern ? smooth(.05, .8, y) * (1 - smooth(2.6, 5.5, y)) : smooth(.1, 1.7, y) * (1 - .9 * smooth(9, 16, y))
        own.uDrop.value = gone * (isFern ? 1.02 : .86); own.uBrown.value = clear ? 0 : isFern ? smooth(.01, .3, y) * (1 - smooth(2.6, 4, y)) : smooth(.02, .6, y) * (1 - smooth(8.6, 9.4, y)); own.uGrow.value = clear ? 1 : isFern ? .5 + .9 * Math.max(.55 * (1 - smooth(0, 1, y)), smooth(2.8, 7, y)) : y < 9 ? 1 - .97 * smooth(7, 9, y) : .03 + .36 * smooth(9, 30, y)
      }
      roam.current.on = clear || y < .008; roam.current.run = 0
    }
    const h = u.uSun.value.y, day = smooth(-.12, .3, h)
    mixTo(u.uZen.value, ZENITH, h); mixTo(u.uHor.value, HORIZON, h); mixTo(u.uSunCol.value, SUNLIGHT, h)
    // At night the moon stands in for the sun. Its phase that night is unknown.
    if (h < -.1) { u.uSun.value.set(.34, .40, -.85).normalize(); u.uSunCol.value.set(.20, .27, .40).multiplyScalar(smooth(-.1, -.25, h)) }
    if (dim) u.uSunCol.value.multiplyScalar(1 - .9 * dim)
    const soot = new T.Vector3(.040, .029, .022).multiplyScalar(.10 + .9 * day * (moment.kind === 'years' ? 1.15 : .8)); u.uZen.value.lerp(soot, dark * .985); u.uHor.value.lerp(soot.multiplyScalar(1.7), dark * .97)
    u.uDark.value = dark; u.uStars.value = smooth(.0, -.16, h) * (1 - smooth(0, .3, dark)); u.uCloudy.value = dark * .42 - (moment.kind === 'day' ? .11 : 0)
    u.uAmb.value.copy(u.uZen.value).multiplyScalar(1.15).addScaledVector(u.uHor.value, .55).addScalar(.0035)
    if (sun.current && hemi.current) {
      sun.current.position.copy(u.uSun.value).multiplyScalar(100); const c = u.uSunCol.value; sun.current.color.setRGB(c.x / 4, c.y / 4, c.z / 4); sun.current.intensity = 4 * (1 - dark)
      const a = u.uAmb.value, x = u.uHeat.value; hemi.current.color.setRGB(a.x + x * .5 + u.uGlow.value * .25, a.y + x * .12 + u.uGlow.value * .10, a.z + x * .03); hemi.current.groundColor.setRGB(a.x * .3, a.y * .28, a.z * .25); hemi.current.intensity = 4.2
      const f = u.uHor.value; fog.color.setRGB(Math.min(1, f.x + x * .35 + u.uGlow.value * .25), Math.min(1, f.y + x * .08 + u.uGlow.value * .1), Math.min(1, f.z + x * .02))
    }
    // the eye keeps above whatever comes
    const front = u.uFront.value, wall = u.uWall.value * smooth(front, front + 70 + u.uWall.value * .9, 0), lift = Math.max(0, u.uLevel.value + wall + (land.over ?? 5.5) - land.eye - Math.max(0, land.height(0, 0)))
    const soon = u.uWall.value > 12 ? (u.uWall.value + 24) * smooth(1500, 160, front) : 0
    eyeUp.current = T.MathUtils.damp(eyeUp.current, Math.max(lift, soon), 3.2, delta)
  }, -3)
  const pose = (out: Pose) => {
    const y = Math.max(land.sea ?? -9, land.height(0, 0)) + land.eye + eyeUp.current, k = still ? 0 : shake.current * .055, t = kit.clock
    out.eye.set(k * (Math.sin(t * 31) + .6 * Math.sin(t * 47 + 1)), y + k * 1.3 * (Math.sin(t * 37 + 2) + .5 * Math.sin(t * 53)), 0)
    out.target.set(out.eye.x + k * .5 * Math.sin(t * 23), y + (land.close ? upright ? 7 : 1.6 : upright ? 6 : 5.4) - eyeUp.current * (land.close ? .5 : .17) + k * .6 * Math.sin(t * 29), -100); out.fov = land.close ? upright ? 62 : 40 : upright ? 68 : 52
    out.x = 0; out.y = land.close ? upright ? short ? .092 : .06 : -.035 : upright ? .05 : 0
  }
  return (
    <>
      <mesh material={kit.dome} renderOrder={-10} frustumCulled={false}><sphereGeometry args={[10, 48, 32]} /></mesh>
      <mesh geometry={kit.soil} material={kit.soilLook} frustumCulled={false} />
      {!land.close && <mesh geometry={kit.shade} material={kit.shadeLook} frustumCulled={false} renderOrder={1} />}
      {land.sea !== null && <mesh geometry={kit.sea} material={kit.water} frustumCulled={false} />}
      {kit.groups.map(({ mesh }, i) => <primitive key={i} object={mesh} />)}
      <mesh geometry={kit.fall} material={kit.fallLook} frustumCulled={false} renderOrder={6} />
      <directionalLight ref={sun} /><hemisphereLight ref={hemi} />
      {land.beasts.map((beast, i) => <Dinosaur key={`${place}-${i}`} beast={beast} land={land} roam={roam} seed={i} />)}
      {spot && <Triceratops shared={shared} minutes={moment.kind === 'day' ? moment.minutes : before} at={spot} ground={land.height(1.5, 6)} still={still} shown={standing} />}
      <Rig look pose={pose} limits={{ yaw: land.close ? 1.1 : undefined, up: .9, down: .35, near: .5, far: 1.35 }} resetKey={resetKey} />
    </>
  )
}

function Dinosaur({ beast, land, roam, seed }: { beast: Beast; land: Land; roam: MutableRefObject<{ on: boolean; run: number }>; seed: number }) {
  const { scene, animations } = useGLTF(beast.url), group = useRef<T.Group>(null), going = useRef({ x: beast.at[0], speed: 0, away: 0 })
  const { body, scale, foot } = useMemo(() => {
    const body = clone(scene); body.updateMatrixWorld(true)
    const look = new T.MeshStandardMaterial({ color: beast.color, roughness: .92 }), box = new T.Box3().setFromObject(body, true), d = box.getSize(new T.Vector3())
    body.traverse(o => { const m = o as T.Mesh; if (m.isMesh) { m.frustumCulled = false; const old = m.material as T.MeshStandardMaterial, own = look.clone(); own.color.lerp(old.color ?? own.color, .16); m.material = own } })
    return { body, scale: beast.long / Math.max(d.x, d.z), foot: box.min.y }
  }, [scene, beast])
  const { actions, names } = useAnimations(animations, group)
  const walk = actions[names.find(n => /Walk/.test(n)) ?? ''], run = actions[names.find(n => /Run/.test(n)) ?? '']
  useEffect(() => { for (const a of [walk, run]) if (a) { a.reset().play(); a.time = seed * .37; a.setEffectiveWeight(0) } }, [walk, run, seed])
  const way = beast.turn ? -1 : 1
  useFrame((_, raw) => {
    const g = group.current, s = going.current, delta = Math.min(raw, .05); if (!g) return
    const { on, run: scared } = roam.current
    s.speed = T.MathUtils.damp(s.speed, beast.walk * (scared ? 5.2 : 1), 1.6, delta); s.x += s.speed * way * delta
    if (!on) s.away = Math.min(1, s.away + delta / 3); else { if (s.away >= 1 || Math.abs(s.x - beast.at[0]) > (scared ? 400 : 34)) { s.x = beast.at[0] - (s.away >= 1 ? 0 : 12 * way) } s.away = 0 }
    g.visible = s.away < 1
    const d = beast.at[1] + Math.sin(s.x * .03) * 3, x = s.x, y = land.height(x, d); g.position.set(x, Math.max(y, (land.sea ?? -9) - .6), -d); g.rotation.y = way * Math.PI / 2 + Math.cos(s.x * .03) * .09
    const slow = 4.2 / beast.long ** .8, k = T.MathUtils.clamp((s.speed - beast.walk) / (beast.walk * 3), 0, 1)
    walk?.setEffectiveWeight(1 - k).setEffectiveTimeScale(slow * 1.6); run?.setEffectiveWeight(k).setEffectiveTimeScale(slow * 2)
  })
  return <group ref={group}><primitive object={body} scale={scale} position-y={-foot * scale} /></group>
}
