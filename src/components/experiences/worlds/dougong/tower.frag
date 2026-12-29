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
  float alpha=1.;
  #ifdef ALPHA_TO_COVERAGE
    if(opacity<1.)alpha=sat(opacity+(hash(gl_FragCoord.xy)-.5)*.24);
  #else
    if(hash(gl_FragCoord.xy)>opacity)discard;
  #endif
  vec3 tone=pigment.rgb*pigment.rgb;
  float mat=pigment.a;
  vec2 plane=facade.xy+facade.z*vec2(.67,.87);
  float fleck=noise(plane*.089);
  float stain=noise(plane*.002)+.49*noise(plane*.0096)+.21*fleck;
  float grit=stain*.21+.12*fleck;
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
    gloss=.197;
  }else if(mat>9.5){
    vec2 tiles=coord.xy;
    float id=floor(tiles.x+.5);
    float x=fract(tiles.x+.5)-.5;
    float variation=noise(floor(tiles))*.23;
    float cut=1.-smoothstep(.145,.25,abs(x));
    float keep=1.-smoothstep(.41,1.1,fwidth(tiles.x));
    float pan=(1.-cut)*x,slope=clamp(x*3.92,-.99,.99)*cut;
    vec3 tangent=normalize(vec3(n.z,0.,-n.x)+vec3(.00001,0.,0.));
    n=normalize(n+tangent*(slope*1.56+pan*.64)*keep);
    float seam=joint(tiles.y+id*.026,.042);
    tone*=.92+variation+.17*cut-.53*seam+grit;
    tone*=1.-keep*.47*exp(-sq((abs(x)-.232)*16.));
    gloss=.19+.08*cut;
    shine=16.;
  }else if(mat>7.5){
    // Wooden grilles with light admitted between the slats.
    float l=max(joint(facade.x/127.,.101),joint(facade.y/182.,.087));
    float opening=smoothstep(.36,.64,.5+noise(floor(facade.xy/2063.)));
    tone*=.49+.94*l+.42*grit;
    soft=.014*(1.-l)*opening;
    occ*=.62+.29*l;
  }else if(mat>5.5){
    vec2 tile=Q.xz/vec2(953.,596.);
    tile.x+=floor(tile.y)*.5;
    float gap=max(joint(tile.x,.008),joint(tile.y,.011));
    float p=noise(floor(tile))*.26+grit;
    tone*=.852+p-.63*gap;
    gloss=.094;
    occ*=.54+.46*smoothstep(19280.,24150.,max(abs(Q.x),abs(Q.z)));
    vec2 nearest=Q.xz-vec2(-5230.,30840.);
    occ*=1.-.81*exp(-length(nearest)/362.);
    // The walker is outside the high resolution portion of the tower shadow.
    float line=length((nearest+vec2(3540.,660.))*mat2(.029,.18,-.168,.984)*vec2(.00086,.0051));
    sun*=.27+.73*smoothstep(.53,1.03,line);
    sun*=smoothstep(320.,3042.,length(max(abs(Q.xz)-vec2(20243.,20065.),vec2(0.))));
    occ*=1.-.39*exp(-length(max(abs(Q.xz)-vec2(20105.,20774.),vec2(0.)))/712.);
  }else if(mat>3.5){
    if(mat<4.5){
      float row=facade.y/454.;
      float x=(abs(rawNormal.z)>.5?facade.x:facade.z)/1038.+floor(row)*.44;
      float face=1.-abs(rawNormal.y);
      float join=max(joint(x,.013),joint(row,.027))*face;
      tone*=.908-.46*join+noise(floor(vec2(x,row)))*.174*face+grit*1.59;
    }else tone*=.84+grit*1.38;
  }else if(mat>2.5){
    gloss=.445;
    tone*=.84+grit*1.39;
    shine=16.;
  }else if(mat>1.5){
    gloss=.097;
    tone*=.89+grit*1.52;
  }else {
    float s=coord.x*.011;
    float w=dot(coord.yz,vec2(.71,.85));
    float fibre=noise(vec2(s,w*.118))+.58*noise(vec2(.3*s,w*.043));
    float wear=smoothstep(.184,.48,stain+.27*fibre);
    tone=mix(tone,vec3(.303,.179,.105),.42*wear);
    tone*=1.+grit+.32*fibre;
    gloss=.037+.05*wear;
  }
  float sky=sat(.44+.5*n.y+.16*n.z);
  float lambert=sat(dot(n,light));
  float edge=pow(1.-sat(dot(n,view)),3.);
  float glint=pow(sat(dot(n,normalize(view+light))),shine);
  float facing=sat(dot(view,light)*-.6+.5);
  vec3 gold=vec3(3.26,1.687,.69);
  vec3 bounce=mix(vec3(.131,.092,.067),vec3(.272,.339,.488),sky);
  vec3 col=tone*bounce*pow(occ,1.65);
  col+=tone*vec3(.127,.065,.022)*(.57+.43*n.x)*occ;
  col+=(tone*lambert+gloss*(.62*glint+.41*edge*lambert))*gold*sun;
  col+=vec3(.036,.041,.057)*edge*occ*sky;
  col+=vec3(1.,.42,.133)*soft;
  float dist=length(observer-Q);
  float aerial=(.041*showing+.19*smoothstep(173000.,274000.,dist));
  vec3 color=mix(filmic(col),vec3(.76,.588,.493),aerial);
  float haze=smoothstep(32500.,116000.,length(Q.xz));
  color=mix(color,vec3(.342,.305,.31),haze);
  if(mat>5.5&&mat<6.5)color*=.57+.43*smoothstep(0.,.33,gl_FragCoord.y/viewport.y);
  color+=vec3(.152,.062,.017)*pow(sat(gl_FragCoord.x/viewport.x),3.)*pow(facing,2.);
  gl_FragColor=vec4(color+(hash(gl_FragCoord.xy)-.5)*.012,alpha);
}
