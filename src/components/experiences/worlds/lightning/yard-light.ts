/** A blue-grey diffuse sky, a single grazing light from the bank of
 * clouds, and the farmhouse windows. Shadow map includes leaves and eaves. */
export const yardVertex = `
  attribute vec4 pigment;
  varying vec4 surface;
  varying vec2 st;
  varying vec3 pos, normalW, local;
  void main(){
    surface=pigment;st=uv;
    pos=(modelMatrix*vec4(position,1.)).xyz;
    local=position.xyz;
    normalW=normalize(mat3(modelMatrix)*normal);
    gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
  }
`

const shared = `
  varying vec2 st;
  varying vec3 pos,normalW,local;
  varying vec4 surface;
  uniform sampler2D grain,depthMap,foliage;
  uniform vec2 home,autoAt,trunk,umbrella,highlight;
  uniform vec3 lamp;
  uniform float bank,walking,pulse,chosen;
  uniform mat4 sunSpace;
  float sat(float x){return clamp(x,0.,1.);}
  float n(vec2 p){return texture2D(grain,p/256.).r;}
  float noise(vec2 p){return .5*n(p)+.27*n(p*2.17)+.146*n(p*4.31)+.084*n(p*9.1);}
  float sq(float x){return x*x;}
  float pool(vec2 d,vec2 radius){d/=radius;return exp(-dot(d,d));}
  float shade(vec3 p){
    vec4 clip=sunSpace*vec4(p,1.);
    vec3 s=clip.xyz/clip.w*.5+.5;
    if(any(greaterThan(abs(s-.5),vec3(.499))))return 1.;
    float z=s.z-.00056;
    vec2 a=vec2(.5,.4)/1536.,b=vec2(-a.y,a.x);
    return .135+.218*(step(z,texture2D(depthMap,s.xy+a).r)+step(z,texture2D(depthMap,s.xy-a).r)+
      step(z,texture2D(depthMap,s.xy+b).r)+step(z,texture2D(depthMap,s.xy-b).r));
  }
  float spill(vec3 p){
    vec2 q=vec2(abs(p.x-home.x),p.z-home.y-2.28);
    float f=exp(-.25*sq(p.y-1.49));
    return f*(pool(q,vec2(1.42,3.56))*.85+pool(q-vec2(2.83,0.),vec2(1.63,2.71))*.61);
  }
  float fog(){
   return max(smoothstep(7.,34.,-pos.z),smoothstep(15.,34.,abs(pos.x)));
  }
  vec3 finish(vec3 rgb){
    float sun=pool((pos.xz-highlight),vec2(3.51,3.88))*pulse;
    rgb+=vec3(.078,.109,.157)*sun;
    return mix(rgb,vec3(.033,.054,.093),fog()*.94);
  }
`
export const yardFragment =
  shared +
  `
  void main(){
   float kind=floor(surface.w+.5);
   vec3 base=surface.rgb,N=normalize(normalW),key=normalize(lamp);
   vec3 V=vec3(0.,.546,.8378);
   vec2 hp=vec2(pos.x+.617*pos.z,pos.y);
   float variation=.92+.16*n(hp*77.);
   float spec=.05;
   float direct=sat(dot(N,key));
   if (walking==1.&&kind==5.&&distance(pos.xz,umbrella)<1.29&&pos.y<3.38)discard;
   float contact=mix(.56,1.,smoothstep(0.,1.02,pos.y));
   float warm=spill(pos);
   if(kind==8.){
     vec3 c=base*vec3(1.26,.87,.61)*(.94+.08*n(st*vec2(23.,3.))+.084*cos(st.x*19.));
     if(distance(pos.xz,home)<4.8){
      c*=.76+.22*st.y;
      vec2 d=vec2(pos.x-home.x,pos.y);
      // The person is inside, behind a window rather than in front of it.
      if(chosen==1.&&abs(d.x-2.83)<.969&&walking==0.){
        d.x-=2.527;
        float head=pool(d-vec2(0.,1.65),vec2(.142,.17));
        float coat=pool(d-vec2(0.,1.02),vec2(.272,.52));
        c*=1.-.83*smoothstep(.21,.45,max(head,coat));
      }
     }
     gl_FragColor=vec4(finish(c),1.);return;
   }
   if(kind==5.){
     vec4 f=texture2D(foliage,st);
     if(f.a<.39)discard;
     base*=.45+.89*f.r;
     spec=.15;direct=.043+direct*.83;
   }else if(kind==6.){
     direct=.12+.78*abs(dot(key,N));spec=.088;
     base*=.37+.77*st.y;
   }else if(kind==1.){
     variation*=.87+.113*cos(pos.x*35.)+.13*sin(pos.z*21.)+.083*n(pos.xz*vec2(3.,63.));
     spec=.26;
   }else if(kind==2.){
     variation*=.86+.29*n(hp*vec2(32.,3.3));
   }else if(kind==3.||kind==12.){spec=.7;}
   else if(kind==9.){
     vec2 f=hp*vec2(2.89,7.42);
     f.x+=mod(floor(f.y),2.)*.5;
     vec2 d=abs(fract(f)-.5);
     variation*=.72+.31*n(floor(f))+.22*noise(f)-.18*step(.451,max(d.x,d.y));
     warm+=.68*exp(-sq((pos.y-1.52)/.71))*warm;
   }
   vec3 pale=vec3(.77,.873,1.);
   vec3 lit=vec3(.315,.372,.489)*(.61+.39*sat(N.y+.34));
   float shadow=shade(pos+.026*N);
   lit+=pale*(.57*direct*shadow);
   lit+=vec3(.98,.535,.204)*warm;
   vec3 rgb=base*lit*variation*contact;
   float fresnel=pow(1.-sat(abs(dot(N,V))),4.);
   float reflection=pow(sat(dot(N,normalize(key+V))),mix(21.,113.,spec));
   rgb+=pale*shadow*(spec*reflection+.19*spec*fresnel);
   if(kind==3.)rgb+=pale*(.13+.05*N.y+.13*pow(sat(N.y),3.));
   if(kind==4.){
     vec2 glassPos=local.xy/1.28;
     vec3 grad=mix(vec3(.084,.118,.157),vec3(.328,.427,.543),sat(.88*abs(N.y)+.12));
     grad+=noise((glassPos+vec2(local.z,-local.z))*.83)*.14;
     rgb=grad*(.48+.39*st.y)+.061*fresnel;
     if(chosen==2.&&walking==0.&&distance(autoAt,pos.xz)<3.1&&N.z>.41){
       vec2 p=vec2(glassPos.x+.29,glassPos.y);
       float head=pool(p-vec2(.42,1.21),vec2(.117,.139));
       float coat=pool(p-vec2(.42,.93),vec2(.224,.21));
       rgb=mix(rgb,vec3(.054,.059,.067),smoothstep(.25,.46,max(head,coat)));
       rgb+=vec3(.73,.416,.1)*smoothstep(.32,.55,coat);
     }
   }
   if(kind==7.)rgb+=base*vec3(.52,.54,.56);
   if(kind==11.)rgb=base*(.71+.37*sat(N.y+.18*N.x))*(.92+.1*st.y);
   if(kind==12.)rgb*=.78;
   if(kind==5.&&distance(pos.xz,trunk)<5.7)rgb+=vec3(.046,.066,.021)*(.67+.62*variation)+.111*pale*sat(dot(N,normalize(vec3(.69,.78,-.35))));
   if(kind==2.&&distance(pos.xz,trunk)<2.23)rgb+=vec3(.176,.143,.115)*(.51+.34*N.x)*variation;
   if(kind==12.)rgb+=pale*(.055+.1*pow(abs(N.y),5.));
   gl_FragColor=vec4(finish(rgb),1.);
  }
`

export const yardGround =
  shared +
  `
  void main(){
   vec2 p=pos.xz;
   float g=n(p*53.),s=noise(p*3.9),k=noise(p*.61);
   float river=bank-.175*p.x+.55*sin(.49*p.x+.7)+.14*sin(p.x*2.11)-p.y*.546+.147*(s-.5)+.051*(g-.5);
   float light=shade(pos);
   vec2 td=p-trunk,cd=p-autoAt,fd=p-umbrella;
   float ao=1.-.68*pool(td,vec2(1.41,1.11));
   ao*=1.-.74*pool(vec2(cd.x+.26*cd.y,cd.y-.26*cd.x),vec2(3.02,1.34));
   ao*=1.-.73*pool(fd,vec2(.53,.34))*walking;
   ao*=1.-.37*pool(p-home,vec2(5.66,3.36));
   float spot=pool(p-highlight,vec2(3.8,4.1));
   float path=abs(cd.y+.35*cd.x-.52*sin(.34*p.x))*.69;
   float side=abs(p.x-home.x)+max(0.,p.y-autoAt.y-.6)+max(0.,home.y-p.y);
   float dist=min(path,side)+.37*(k-.5)+.17*(s-.5);
   float dirt=1.-smoothstep(1.,1.56,dist);
   float rut=1.-smoothstep(.04,.24,abs(dist-.797));
   vec3 grass=mix(vec3(.136,.195,.145),vec3(.332,.376,.227),s);
   grass*=.49+.85*k+.24*g;
   vec3 dry=mix(vec3(.333,.308,.269),vec3(.589,.531,.472),.44*g+.56*s);
   vec3 base=mix(grass,dry*(1.-rut*.17),dirt);
   base=mix(vec3(.218,.199,.165)*(.47+s),base,smoothstep(.08,.76,river));
   float puddles=smoothstep(.56,.681,.52*k+.48*s+.14*rut);
   vec3 blue=vec3(.61,.724,.904);
   vec3 rgb=base*ao*(vec3(.26,.308,.413)+.406*blue*light);
   rgb+=.7*dry*ao*vec3(.998,.49,.22)*spill(pos)*(.71+.31*dirt);
   rgb+=vec3(.161,.225,.289)*puddles*ao*light*dirt;
   if(river<.061){
      float ripple=noise(vec2(p.x*4.,p.y*24.)+k);
      float streak=smoothstep(.578,.861,ripple+.15*(s-.5));
      float wave=.092*(n(vec2(.814,5.9)*p)-.5);
      vec3 water=vec3(.121,.184,.271)*(.74+.65*k+wave)+streak*vec3(.155,.188,.217);
      float reflect=pool((p-home)*vec2(1.,0.),vec2(3.,1.));
      water+=vec3(.61,.31,.093)*reflect*(.55*s+.79*streak)*smoothstep(.43,.68,ripple);
      water*=.77+.26*light;
      water+=.21*smoothstep(.62,.85,g)*exp(-sq((river+.064)*7.));
      rgb=mix(water,rgb,smoothstep(-.083,.061,river));
   }
   gl_FragColor=vec4(finish(rgb),1.);
  }
`
