uniform sampler2D street;
uniform sampler2D alcove;
uniform sampler2D autograph;
uniform vec2 imageLod;
uniform vec4 foldArc; // inner radius, unit vector along the upper cut, ink scale

// Unroll a point on the table, analytically inverting (exp(a*w)-1)/a.
// The local stretch of this inverse is 1/r. No finite differences across
// the logarithm cut or across a change of resolution in the recursive image.
struct Sheet {
  vec2 logPoint;
  float r;
  float paper;
  float edge;
  float cut;
};
Sheet atPoint(vec2 q) {
  if (bend>=.99999) {
    // A closed print has no logarithm cut. Its coordinates are independent
    // of which edge was opened, including the vertical cut on a phone.
    float r=max(length(q),.0000001);
    vec2 w=vec2(log(r),atan(q.y,abs(q.x)<1e-10 ? 1e-10 : q.x));
    float sheet=mix(r-1.048,boxSdf(q,vec2(1.076,1.09)),square);
    if (incision>0. && snipping>0.) {
      vec2 blade=rotate2(q,-axis);
      float remaining=1.048*(1.-incision);
      float span=max(0.,-blade.x-remaining);
      float lip=abs(blade.y)-min(.020,.004*incision+span*.029);
      float slit=max(lip,blade.x+remaining);
      sheet=max(sheet,-slit);
      return Sheet(w,r,sheet,max(r-1.,.007-slit),slit);
    }
    return Sheet(w,r,sheet,r-1.,-8.);
  }
  vec2 p=rotate2(q,-axis)/scale+vec2(mid,0.);
  vec2 w=p;
  float r=1.;
  float edge=max(p.x,-stripLength-p.x);
  float cut=abs(p.y)-PI;
  if (bend>0. && bend<.002) {
    // log(1+a*p)/a at the flat end. The series avoids subtracting nearly
    // equal floating point numbers when the last fraction of a pixel moves.
    vec2 ap=bend*p;
    mat2 m=mat2(ap.x,ap.y,-ap.y,ap.x);
    w=p-m*(p*.5-m*(p/3.-m*(p*.25)));
    r=length(vec2(1.,0.)+ap);
    edge=max(w.x,-stripLength-w.x)*r;
    cut=(abs(w.y)-PI)*r;
  } else if (bend>=.002) {
    vec2 z=vec2(1.,0.)+bend*p;
    r=max(length(z),.0000001);
    float theta=atan(z.y,abs(z.x)<1e-10 ? 1e-10 : z.x);
    w=vec2(log(r),theta)/bend;
    edge=max(r-1.,foldArc.x-r)/bend;
    // Reflect into the upper half-plane. The perpendicular distance to
    // the cut is a cross product, unless the closest point is its tip.
    vec2 upper=vec2(z.x,abs(z.y));
    float side=dot(upper,vec2(-foldArc.z,foldArc.y));
    cut=(dot(upper,foldArc.yz)<0. ? (bend>.5 ? -r : r) : side)/bend;
  }
  edge*=scale;
  cut*=scale;
  float margin=mix(.048,.036,1.-bend);
  float cutLip=min(margin,.028*scale*r/max(bend,.001));
  float d=max(edge-margin,cut-cutLip);
  return Sheet(w+vec2(0.,axis),r,d,max(edge,cut),cut-cutLip);
}

vec2 alpha(vec2 w) {
  return vec2(w.x+slope*w.y,w.y-slope*w.x);
}

// Sample an unwarped ring of the original print. Both colour and level of
// detail come from the current pixel. Each recurrence starts afresh at full
// resolution. The fine register line is shared by both sides of the frame.
vec3 impression(vec2 w, float footprint) {
  float depth=mod(-w.x,period);
  float ring=exp(-depth);
  vec2 uv=.5*ring*vec2(cos(w.y),-sin(w.y));
  float lod=log2(max(.00001,footprint*ring*.5));
  vec3 ink=textureLod(street,.5+uv,lod+imageLod.x).rgb;
  if (ring<.39) {
    vec3 fine=textureLod(alcove,.5+uv/.4,lod+imageLod.y).rgb;
    ink=mix(fine,ink,smoothstep(.333,.39,ring));
  }
  float dist=min(depth,period-depth);
  float border=below(dist-.015,footprint)*min(1.,.03/footprint);
  float hair=below(abs(dist-.019)-.004,footprint)*min(1.,.008/footprint);
  ink=mix(ink,PAPER,border);
  ink=mix(ink,BLUE,hair);
  return ink;
}

vec3 printAt(Sheet s, float pixel) {
  vec2 w=alpha(s.logPoint)+phase;
  float footprint=pixel*foldArc.w/s.r;
  vec3 ink=impression(w,footprint);
  // At the pole one pixel spans many details. Integrate it on the strip.
  if (footprint>.01) {
    vec2 d=vec2(.31,.12)*min(1.,footprint);
    vec2 e=vec2(-d.y,d.x);
    vec3 area=(impression(w+d,footprint*.62)+impression(w-d,footprint*.62)+
               impression(w+e,footprint*.62)+impression(w-e,footprint*.62))*.25;
    ink=mix(ink,area,smoothstep(.01,.016,footprint));
    ink=mix(ink,vec3(.54,.523,.454),smoothstep(.55,1.7,footprint));
  }
  return ink;
}

// A small carved seal in the unprinted corner of the sheet.
float seal(vec2 p,float px) {
  p=rotate2(p-vec2(.887,-.897),.046);
  float r=boxSdf(p,vec2(.068,.078));
  float a=boxSdf(p,vec2(.052,.062));
  float b=boxSdf(p-vec2(-.003,.001),vec2(.033,.04));
  float c=boxSdf(p,vec2(.016,.023));
  return below(min(abs(r)-.005,max(a,-min(abs(b)-.005,abs(c)-.005))),px);
}

// The local orientation and change in size of an infinitesimal square.
vec3 gridInk(vec3 base, vec2 p,float px) {
  vec2 delta=p-stamp;
  float r=length(stamp);
  if (r>1. || r<px || length(delta)>.24) return base;
  float size=.142*r/length(vec2(1.,slope));
  float spin=atan(slope)+atan(stamp.y,abs(stamp.x)<1e-8 ? 1e-8 : stamp.x);
  vec2 q=rotate2(delta,-spin);
  float d=boxSdf(q,vec2(size));
  float mask=below(d,px);
  vec2 line=abs(abs(q)-size/3.);
  float rules=min(abs(d+size*.068),min(line.x,line.y));
  float press=max(size*.038,px*.4);
  vec3 decal=mix(PAPER,CINNABAR,below(rules-press,px));
  float shadow=boxSdf(q+rotate2(lightFrom,-spin-angle)*.009,vec2(size));
  base*=1.-.34*below(shadow,.019);
  return mix(base,decal,mask*.925);
}


// Fold the upper and lower edges together. The small round proof uses the
// same phase, branch and derivative as the enlarged strip below it.
Sheet registerSheet(vec2 q) {
  float leaf=plate;
  float crack=(1.-locked)*.022*smoothstep(.0,.42,leaf);
  float r=.472*smoothstep(.38,1.,leaf);
  vec2 disk=q-vec2(.0,.56+.24*(1.-smoothstep(.38,1.,leaf)));
  if (length(disk)<r*1.24 && q.y>.054) {
    vec2 point=-disk/r;
    float radial=max(length(point),1.e-7);
    float slit=max(abs(point.y)-crack*1.91*smoothstep(0.,.74,-point.x),point.x<0.?-2.:2.);
    if(crack<.000001) slit=4.;
    vec2 w=vec2(log(radial),atan(point.y,abs(point.x)<1e-10?1e-10:point.x));
    float edge=max(radial-1.,-slit);
    return Sheet(w,radial*r/scale,r*max(radial-1.058,-slit),r*edge,slit*r);
  }
  float swivel=axis*(1.-leaf);
  float fit=1.-.164*sin(leaf*PI)*min(1.,axis);
  float offset=.508*leaf*leaf;
  vec2 p=rotate2(q+vec2(.0,offset),-swivel)/fit;
  vec2 extent=mix(vec2(stripLength*.5,PI)*scale,vec2(1.05,.476),leaf);
  float edge=boxSdf(p,extent);
  float lip=abs(p.y)-crack;
  float seam=crack>0.?-lip:-8.;
  float zoom=mix(scale,.409,leaf);
  vec2 w=p/zoom+vec2(mix(-stripLength*.5,-.44,leaf),swivel-PI*leaf-sign(p.y)*crack/zoom);
  // On the far lip, 2πi advances the ink by 2πk. Subtract one
  // complete repeat so the cut stays invisible as a latched strip moves.
  if (p.y<0.) w+=leaf*(2.*PI*slope-period)*vec2(1.,slope)/(1.+slope*slope);
  return Sheet(w,zoom*fit/scale,fit*max(edge-.033,seam),fit*max(edge,seam+.005),
       crack>0.?lip:4.);
}

vec3 paperAt(vec2 board, vec3 wood, float px) {
  vec2 q=rotate2(board,-angle);
  float signedScale=1.-.103*finishInk;
  q=(q-vec2(0.,.093*finishInk))/signedScale;
  px/=signedScale;
  if(max(abs(q.x),abs(q.y))>1.38) return wood;
  Sheet s;
  if (plate>0.) s=registerSheet(q);
  else s=atPoint(q);
  if(finishInk>0.) {
    s.paper=boxSdf(q+vec2(0.,finishInk*.106),vec2(1.103,1.097+finishInk*.106));
  }
  if(s.paper>.19) return wood;

  // Hand-torn edge. Wide shadows come from lifted paper, the thin line from contact.
  float fiber=s.paper<.055 ? noise(q*476.) : 0.;
  float rough=0.;
  if(abs(s.paper)<.055 || (square>.05 && abs(q.x-.887)<.1 && abs(q.y+.897)<.1))
    rough=.0047*noise(q*112.)+.0028*fiber+.0038*noise(q*13.);
  float d=s.paper+rough;
  float nearCut=(1.-smoothstep(.018,.19,abs(s.cut)))*(1.-square);
  if (d>-px) {
    float lift=(.5+.5*cos(7.*q.x+4.*q.y))*.011+
               (.5+.5*sin(9.*q.y-3.*q.x))*.004;
    lift+=nearCut*(.013+.009*touch);
    vec2 shadeShift=rotate2(lightFrom,-angle)*(.006+lift*1.54);
    float shadow;
    if(plate>0.) shadow=registerSheet(q+shadeShift).paper;
    else if(finishInk>0.) shadow=boxSdf(q+shadeShift+vec2(0.,finishInk*.106),vec2(1.103,1.097+finishInk*.106));
    else shadow=atPoint(q+shadeShift).paper;
    float soft=.016+lift*1.61;
    wood*=1.-.47*exp(-max(d,0.)*107.);
    wood*=1.-.48*(1.-smoothstep(-soft,soft,shadow));
    wood*=1.-.235*exp(-max(d,0.)*21.);
  }
  if(d>px) {
    return wood;
  }

  // A little print texture stays with the fibres while the ink slides past.
  float tooth=hash(floor(q*561.))-.5;
  float grain=noise(q*vec2(38.,343.))*.42+fiber*.6+tooth*.47;
  float tide=noise(q*12.)*.021+noise(q*41.)*.019;
  vec3 stock=PAPER+grain*.071+tide;
  vec3 paper=stock;
  if(s.edge<.015) {
    vec3 ink=printAt(s,px);
    float midTone=1.-abs(2.*ink.g-1.);
    float etched=smoothstep(.82,1.,sin(4.5*(q.x*131.+q.y*217.)+grain+tide*73.));
    ink+=grain*.071+tide-etched*midTone*.036;
    ink=mix(ink,stock,.012+.11*smoothstep(.384,.566,grain));
    paper=mix(stock,ink,below(s.edge+.002*grain,px));
    float frame=abs(s.edge+.006)-.0035;
    paper=mix(paper,BLUE,below(frame,px)*.88);
  }
  if (square>.05) paper=mix(paper,CINNABAR,seal(q+vec2(0.,finishInk*.255)+rough,px)*square*clamp(.91+.73*grain,0.,1.));
  if (square>.999 && stamp.x<1.) paper=gridInk(paper,q,px);
  if(finishInk>0. && q.y<-.975) {
    float width=axis>.1 ? 1.638 : 1.401;
    vec2 t=(q-vec2(.722-width*.5,-1.137))*vec2(1./width,-1./(width*.14))+.5;
    float amount=textureLod(autograph,clamp(t,0.,1.),max(0.,log2(px*710.))).a;
    if (t.y>0. && t.y<1. && t.x>0. && t.x<1.)
      paper=mix(paper,BLUE,amount*clamp(.91+grain*.49,.54,1.)*(1.-smoothstep(1.36*finishInk-.36,1.36*finishInk,t.x)));
  }

  // Raking light on the lip and a second, smaller shadow under its turned edge.
  vec2 l=board-lightFrom*.72;
  float illumination=1.064-.062*dot(l,l);
  illumination+=.011*sin(q.x*14.+cos(q.y*2.))+.008*sin(q.y*8.-q.x);
  illumination+=.049*exp(-abs(d)*151.);
  illumination-=.157*exp(-abs(d+.004)*287.);
  illumination+=nearCut*(.164*cos(s.cut*24.)-.064)*(1.+touch*.63);
  paper*=vec3(1.03,1.,.943)*illumination;
  return mix(wood,paper,below(d,px));
}
