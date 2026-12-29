varying vec3 P;
varying vec3 Q;
varying vec3 N;
varying vec3 facade;
varying vec3 rawNormal;
varying vec4 pigment;
varying vec3 coord;
varying float ao;
uniform sampler2D noiseMap;
uniform highp sampler2DShadow sunDepth;
uniform mat4 sunset;
uniform vec3 light;
uniform vec3 observer;
uniform float opacity;
uniform vec2 pixel;
uniform float showing;
uniform vec2 viewport;
float hash(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711056,.00583715))));}
float sat(float x){return clamp(x,0.,1.);}
float noise(vec2 p){return texture2D(noiseMap,(p+.5)/256.).x-.5;}
float sq(float v){return v*v;}
float sunlight(vec3 n) {
  vec3 p=(sunset*vec4(Q+n*16.,1.)).xyz*.5+.5;
  vec3 x=dFdx(p),y=dFdy(p);
  float d=x.x*y.y-x.y*y.x;
  vec2 sl=clamp(vec2(x.z*y.y-y.z*x.y,x.x*y.z-y.x*x.z)*sign(d)/max(1.e-13,abs(d)),vec2(-1.6),vec2(1.6));
  if(min(p.x,p.y)<.001||max(p.x,p.y)>.999)return 1.;
  if(dot(n,light)<-.09)return 0.;
  float a=hash(gl_FragCoord.xy)*6.283;
  vec2 v=vec2(cos(a),sin(a)),z=vec2(0.);
  float sun=0.;
  for(int i=0;i<8;i++) {
    z=v*sqrt(float(i)+.6)*.65*pixel;
    sun+=texture(sunDepth,vec3(p.xy+z,p.z-.000091+dot(z,sl)));
    v=mat2(-.73737,.67549,-.67549,-.73737)*v;
  }
  return sun*.125;
}
float joint(float x,float thick){
  float g=abs(fract(x+.5)-.5),d=fwidth(x);
  return (1.-smoothstep(thick-d*.45,thick+d*.45+.001,g))*(1.-smoothstep(.22,.82,d));
}
vec3 filmic(vec3 c){
  c=max(c,vec3(0.));
  c=c*(2.51*c+.03)/(c*(2.43*c+.59)+.14);
  return 1.055*pow(max(c,vec3(.00025)),vec3(.41667))-.055;
}
void main(){
  vec3 view=normalize(observer-Q);
  vec3 n=normalize(N);
  if(dot(n,view)<0.)n=-n;
  float sun=sunlight(n);
  // Outbuildings beyond the measured podium can otherwise cross the
  // camera on a side view. Fade the near wall with depth, not the tower.
  float aCourt=opacity;
  if(abs(pigment.a-6.)>.5 && max(abs(Q.x),abs(Q.z))>33000.){
    vec2 dir=normalize(observer.xz);
    aCourt*=1.-smoothstep(15500.,32000.,dot(Q.xz,dir));
  }
  if(aCourt<=.001)discard;
  float alpha=1.;
  #ifdef ALPHA_TO_COVERAGE
    if(aCourt<1.)alpha=sat(aCourt+(hash(gl_FragCoord.xy)-.5)*.24);
  #else
    if(hash(gl_FragCoord.xy)>aCourt)discard;
  #endif
  vec3 tone=pigment.rgb*pigment.rgb;
  float mat=pigment.a;
  // Weather and soot vary between the eight exposures of the same bay.
  // Grain, courses and lattice are pinned to each timber in local space.
  vec2 plane=Q.xy+Q.z*vec2(.67,.87);
  float fleck=noise(plane*.089);
  float stain=noise(plane*.002)+.49*noise(plane*.0096)+.21*fleck;
  float grit=stain*.32+.18*fleck;
  float soak=noise(plane*.00073)+.43*stain;
  float occ=.18+.82*ao, gloss=.049, shine=26.,soft=0.;
  if(mat>10.5){
    float a=atan(coord.y,coord.x+.001);
    float r=length(coord.xy)/81.;
    float petal=smoothstep(.12,.57,cos(a*8.-.18))*(1.-smoothstep(.16,.32,abs(r-.44)));
    float edge=exp(-sq((r-.883)*22.));
    float inset=exp(-sq((r-.755)*31.));
    float boss=1.-smoothstep(.13,.20,r);
    tone*=.66+grit+.32*petal+.82*edge+.67*boss-.37*inset;
    n=normalize(n+vec3(coord.xy*.009,0.)*(edge-inset-.44*petal));
    gloss=.033;
  }else if(mat>9.5){
    vec2 tiles=coord.xy;
    float id=floor(tiles.x+.5);
    float x=fract(tiles.x+.5)-.5;
    float variation=noise(floor(tiles+vec2(.5,0.)))*.32;
    float cut=1.-smoothstep(.145,.25,abs(x));
    float keep=1.-smoothstep(.41,1.1,fwidth(tiles.x));
    float pan=(1.-cut)*x,slope=clamp(x*3.92,-.99,.99)*cut;
    vec3 tangent=normalize(vec3(n.z,0.,-n.x)+vec3(.00001,0.,0.));
    n=normalize(n+tangent*(slope*1.56+pan*.64)*keep);
    float seam=joint(tiles.y+id*.026,.042);
    // Dust settles on the crown, while dampness lasts in the lee of
    // a roll tile. Suppress sub-pixel seams on the far slopes.
    float lee=keep*exp(-sq((abs(x)-.232)*16.));
    float moss=smoothstep(.24,.58,soak+.15*lee+.12*seam-.15*cut);
    float dust=smoothstep(-.05,.55,stain+.16*cut);
    tone=mix(tone,vec3(.068,.069,.063),.43*dust);
    tone=mix(tone,vec3(.031,.038,.021),moss*.72);
    tone*=.81+variation+.23*cut-.43*seam+grit;
    tone*=1.-.58*lee;
    gloss=(.006+.014*cut)*(1.-.8*moss);
    shine=39.;
  }else if(mat>7.5){
    // Wooden grilles with light admitted between the slats.
    float l=max(joint(facade.x/127.,.101),joint(facade.y/182.,.087));
    float opening=smoothstep(.36,.64,.5+noise(floor(facade.xy/2063.)));
    tone*=.49+.94*l+.42*grit;
    soft=.002*(1.-l)*opening;
    gloss=.008;
    occ*=.62+.29*l;
  }else if(mat>5.5){
    vec2 tile=Q.xz/vec2(1024.,785.);
    tile.x+=floor(tile.y)*.5;
    // At this angle several rows can lie inside one pixel. Fade their
    // joints into the worn, mottled surface of the courtyard.
    float across=1.-smoothstep(.37,1.16,length(fwidth(Q.xz/vec2(1024.,785.))));
    float gap=across*max(joint(tile.x,.014),joint(tile.y,.02));
    float cut=noise(floor(tile))*.26*across;
    float worn=noise(Q.xz*.000315)+.55*noise(Q.xz*.00078);
    float p=cut+.36*grit+.39*worn;
    tone*=.797+p-.49*gap;
    gloss=.019+.014*p;
    occ*=.54+.46*smoothstep(19280.,24150.,max(abs(Q.x),abs(Q.z)));
    vec2 nearest=Q.xz-vec2(-5230.,30840.);
    occ*=1.-.81*exp(-length(nearest)/362.);
    // The walker is outside the high resolution portion of the tower shadow.
    float along=clamp(dot(-nearest,normalize(light.xz)),0.,7870.);
    float side=length(nearest+normalize(light.xz)*along);
    float umbra=1.-smoothstep(137.,336.+.041*along,side);
    sun*=1.-.84*umbra;
    occ*=1.-.41*umbra*(1.-along*.00009);
    sun*=smoothstep(320.,3042.,length(max(abs(Q.xz)-vec2(20243.,20065.),vec2(0.))));
    // Contact at the two abutments, the projecting platforms and stairs.
    vec2 span=abs(Q.xz);
    float d=min(length(max(span-vec2(20464.),vec2(0.))),length(max(span-vec2(23518.,2640.),vec2(0.))));
    d=min(d,length(max(span-vec2(4155.,29178.),vec2(0.))));
    occ*=1.-.75*exp(-d/534.);
    sun*=smoothstep(28.,1170.,d);
  }else if(mat>3.5){
    if(mat<4.5){
      float row=facade.y/454.;
      float x=(abs(rawNormal.z)>.5?facade.x:facade.z)/1038.+floor(row)*.44;
      float face=1.-abs(rawNormal.y);
      float join=max(joint(x,.013),joint(row,.027))*face;
      tone*=.901-.51*join+noise(floor(vec2(x,row)))*.238*face+grit*1.63;
      float splash=1.-smoothstep(27.,762.,Q.y+soak*189.);
      tone*=1.-.368*splash;
      gloss=.012;
    }else{
      // A rough ochre lime coat is rubbed pale near its lower edge.
      float chalk=smoothstep(.19,.53,soak+.36*(1.-smoothstep(4400.,5100.,Q.y)));
      float leaks=noise(vec2(plane.x*.008,Q.y*.00091));
      float dust=1.-smoothstep(0.,1070.,abs(Q.y-4500.)+soak*394.);
      tone=mix(tone,vec3(.163,.105,.081),(chalk*.39+dust*.21)*smoothstep(.38,.46,pigment.r));
      tone*=.865+grit*1.02+.176*leaks;
      gloss=.005;
    }
  }else if(mat>2.5){
    gloss=.197;
    tone*=.84+grit*1.39;
    shine=16.;
  }else if(mat>1.5){
    gloss=.017;
    tone*=.89+grit*1.52;
  }else {
    float s=coord.x*.0037;
    float w=dot(coord.yz,vec2(.71,.85));
    w+=14.*noise(vec2(s*.49,w*.0072));
    float bands=noise(vec2(.36*s,w*.029));
    float fibre=noise(vec2(1.57*s,w*.092))+.73*bands;
    float grey=smoothstep(-.108,.41,soak+.31*bands);
    float oxide=smoothstep(.237,.54,stain-.52*fibre+.073*(1.-ao));
    float fissure=smoothstep(.34,.58,bands+.26*fibre);
    float value=dot(tone,vec3(.24,.64,.12));
    tone=mix(tone,vec3(1.12,1.,.91)*value+.016,grey*.68);
    tone=mix(tone,vec3(.154,.045,.026),oxide*.33);
    occ=.09+.91*occ;
    tone*=.94+grit+.39*fibre-.37*fissure;
    gloss=.009+.011*grey;
  }
  float sky=sat(.44+.5*n.y+.16*n.z);
  float lambert=sat(dot(n,light));
  float edge=pow(1.-sat(dot(n,view)),3.);
  float glint=pow(sat(dot(n,normalize(view+light))),shine);
  float facing=sat(dot(view,light)*-.6+.5);
  vec3 gold=vec3(1.84,1.135,.686);
  vec3 bounce=mix(vec3(.169,.173,.194),vec3(.333,.432,.561),sky);
  vec3 col=tone*bounce*pow(occ,1.17);
  col+=tone*vec3(.07,.062,.064)*(.67+.33*n.x)*occ;
  if(mat<1.5)col+=tone*vec3(.019,.018,.019)*(.51+.49*sky);
  col+=(tone*lambert+gloss*(.53*glint+.38*edge*lambert))*gold*sun;
  col+=vec3(.015,.018,.027)*edge*occ*sky;
  col+=vec3(1.,.42,.133)*soft;
  // Match the fired clay on the ridges, end caps and roof slopes.
  // Retain a little of the reflected sky and the sunset on each course.
  if(mat>9.5||(mat>1.5&&mat<2.5)){
    float clay=dot(col,vec3(.24,.68,.08));
    col=mix(vec3(1.07,1.09,1.07)*clay,col,.2);
  }
  float dist=length(observer-Q);
  float aerial=(.018*showing+.19*smoothstep(173000.,274000.,dist));
  vec3 color=mix(filmic(col),vec3(.76,.588,.493),aerial);
  float haze=smoothstep(32500.,116000.,length(Q.xz));
  color=mix(color,vec3(.342,.305,.31),haze);
  if(mat>5.5&&mat<6.5)color*=.57+.43*smoothstep(0.,.33,gl_FragCoord.y/viewport.y);
  color+=vec3(.057,.032,.018)*pow(sat(gl_FragCoord.x/viewport.x),4.)*pow(facing,2.)*sun;
  gl_FragColor=vec4(color+(hash(gl_FragCoord.xy)-.5)*.012,alpha);
}
