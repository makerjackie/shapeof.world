// Each entry is the intersection of two bearing faces, projected on
// the XZ plane. A small penumbra spills over the bevel into the grain.
// Intensity and travel time illustrate the sequence, not stress values.
uniform vec4 seats[26];
uniform vec2 stages[26];
uniform int seatCount;
uniform float atPost;
uniform float path;
uniform float beam;

float arrival(float start) {
  float t=path-start;
  // Earlier contacts cool down as the eye follows the narrowing seat.
  float trail=mix(.169,.074,smoothstep(.19,.71,t));
  return smoothstep(-.05,.0,t)*mix(trail,1.,exp(-sq((t-.022)*12.)));
}

vec3 bearingLight(vec3 p,vec3 wood,float fibre) {
  if(beam<=0. || (seatCount==0 && atPost<.5))return vec3(0.);
  float heat=0.,returnLight=0.;
  for (int i=0;i<seatCount;i++) {
    vec2 stage=stages[i];
    float y=abs(p.y-stage.x-.175);
    if(y>109. || path<stage.y-.05)continue;
    vec4 rect=seats[i];
    vec2 side=max(vec2(0.),max(rect.xy-p.xz,p.xz-rect.zw));
    float xz=dot(side,side);
    float amount=arrival(stage.y)*(.71+.73*stage.y);
    // Rafters are tangent to an arris; widen the falloff of the
    // reflected light around that point without changing the support.
    float r=stage.y<.07 ? 46. : 17.;
    float dist=sq(y/10.)+xz/(r*r);
    heat=max(heat,amount*exp(-dist));
    returnLight=max(returnLight,amount*exp(-dist*.068));
  }
  if(atPost>.5){
    // The circular post is wider than the plate. Limit the source
    // to the intersection of the top disk and the underside of pupai.
    float side=max(0.,max(length(p.xz)-258.,abs(p.z)-174.));
    float d=sq(side/21.)+sq(p.y/16.);
    float pulse=arrival(.944);
    heat=max(heat,pulse*1.55*exp(-d));
    returnLight=max(returnLight,pulse*1.7*exp(-.031*d));
    if(p.y<0.)returnLight+=pulse*1.36*exp(p.y/508.)*(1.-smoothstep(262.,315.,length(p.xz)));
  }
  vec3 halo=vec3(.43,.183,.045)*returnLight*(.52+1.02*wood);
  vec3 edge=vec3(1.16,.491,.109)*heat;
  return beam*(edge+halo)*clamp(1.+fibre,.6,1.27);
}
