import { COMMON } from './glsl'

/** The colour of the sky in any direction, and what the air between does to things. Shared by everything that stands on the ground. */
export const SKY = COMMON + /* glsl */`
uniform vec3 uSun,uSunCol,uZen,uHor,uTo,uAmb;uniform float uTime,uHeat,uDark,uGlow,uRise,uStars,uHaze,uLava,uCloudy,uMist;
vec3 skyBase(vec3 d){
  float y=max(d.y,0.),mu=dot(d,uSun);
  float w=pow(sat(y*1.35),.44);vec3 c=mix(uHor,uZen,w)+vec3(-.02,.15,.13)*uHor.r*w*(1.-w)*3.;
  float low=exp(-y*4.);
  c+=uSunCol*(pow(sat(mu*.5+.5),13.)*.10*(.25+low)+pow(sat(mu),42.)*.20)*(1.-uDark);
  float imp=sat(dot(normalize(vec3(d.x,0.,d.z)),uTo)*.5+.5);
  c+=vec3(1.,.44,.16)*uGlow*(pow(imp,9.)*exp(-y*3.4)*1.25+.05);
  c+=vec3(1.,.225,.05)*uHeat*(.20+.36*low);
  c+=vec3(1.,.21,.04)*uLava*pow(sat(1.-abs(d.x)*.9),2.)*step(d.z,0.)*exp(-y*13.)*.40;
  // with the high air alight over the river, the blue goes out of the sky
  if(uMist>0.)c*=mix(vec3(1.),vec3(1.12,.50,.30),sat(uHeat*1.15));
  return c;
}
/** River mist: thickest on the water, thinning upward, bright toward the sun. */
vec3 mistColor(vec3 d){float mu=dot(d,uSun);return (uHor*1.02+uZen*.10+uSunCol*vec3(1.,.90,.66)*(.075+.30*pow(sat(mu*.5+.5),3.)+.40*pow(sat(mu),14.))*(1.-uDark))*mix(vec3(1.),vec3(1.06,.87,.60),uSunCol.x*.27*(1.-uDark))*mix(vec3(1.),vec3(1.1,.52,.30),sat(uHeat*1.15))+vec3(1.,.20,.04)*uHeat*.10;}
vec3 haze(vec3 c,vec3 w,vec3 eye){
  vec3 d=w-eye;float l=length(d);d/=l;vec3 s=d;s.y=max(d.y,.012);float k=1.-exp(-pow(l*uHaze,1.25));c=mix(c,skyBase(normalize(s)),k);
  if(uMist>0.){float r=(w.y-eye.y)/3.6;float a=exp(-eye.y/3.6),b=exp(-max(w.y,-1.)/3.6);float m=abs(r)<.02?.5*(a+b):(a-b)/r;
    m*=max(0.,l-5.)*uMist*(.35+1.3*vol(vec3(w.xz*.0085+vec2(uTime*.0022,0.),w.y*.02+uTime*.0012)).r);c=mix(c,mistColor(d),1.-exp(-m));}
  return c;}
`
/** The shadow of the one big animal: 1 in the sun, 0 in its shade. */
export const SHADOW = /* glsl */`
uniform mat4 uLight;uniform sampler2D uShade;uniform float uCast;
float shadow(vec3 w){
  vec3 p=(uLight*vec4(w,1.)).xyz*.5+.5;if(uCast<.5||p.x<0.||p.y<0.||p.x>1.||p.y>1.||p.z>1.)return 1.;
  float s=0.,a=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2832;
  for(int i=0;i<10;i++){float r=sqrt((float(i)+.5)/10.)*.0030,t=a+float(i)*2.39996;s+=step(p.z-.0024,texture2D(uShade,p.xy+vec2(cos(t),sin(t))*r).r);}
  return s/10.;}
`
