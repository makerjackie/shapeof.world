// The far side of the cutting board. Offline thin-lens render, built without scene assets.
// clang++ -std=c++17 -O3 scripts/flybody/kitchen.cpp -o out/kitchen && out/kitchen > out/kitchen.ppm
// cwebp -quiet -q 90 out/kitchen.ppm -o src/components/experiences/worlds/flybody/art/kitchen.webp
// out/kitchen room > out/window.ppm && cwebp -quiet -q 87 out/window.ppm -o src/components/experiences/worlds/flybody/art/window.webp
// out/kitchen soft portrait > out/sill.ppm && cwebp -quiet -q 90 out/sill.ppm -o src/components/experiences/worlds/flybody/art/sill.webp
// out/kitchen room portrait > out/garden.ppm && cwebp -quiet -q 87 out/garden.ppm -o src/components/experiences/worlds/flybody/art/garden.webp
#include <algorithm>
#include <cmath>
#include <cstdio>
#include <string>
#include <thread>
#include <vector>
using namespace std;
struct V {
  double x,y,z;
  V operator+(V a)const{return {x+a.x,y+a.y,z+a.z};}
  V operator-(V a)const{return {x-a.x,y-a.y,z-a.z};}
  V operator*(V a)const{return {x*a.x,y*a.y,z*a.z};}
  V operator*(double a)const{return {x*a,y*a,z*a};}
};
double dot(V a,V b){return a.x*b.x+a.y*b.y+a.z*b.z;}
double sq(double a){return a*a;}
double sat(double a){return clamp(a,0.,1.);}
V unit(V a){return a*(1/sqrt(dot(a,a)));}
V mix(V a,V b,double t){return a+(b-a)*t;}
double fract(double a){return a-floor(a);}
double rand2(double x,double y){
  double a=fract(x*.1031), b=fract(y*.1030), c=fract(x*.0973);
  double n=a*(b+33.33)+b*(c+33.33)+c*(a+33.33);
  return fract((a+b+2*n)*(c+n));
}
double noise(double x,double y){
  double u=fract(x),v=fract(y);x-=u;y-=v;u*=u*(3-2*u);v*=v*(3-2*v);
  return (rand2(x,y)*(1-u)+rand2(x+1,y)*u)*(1-v)+(rand2(x,y+1)*(1-u)+rand2(x+1,y+1)*u)*v;
}
const V sun=unit({-.9,1.4,1.08}), light{1,.835,.56}, windowLight{1,.94,.79};
const V fruit{-5.39,4.55,2.27}, cut=unit({.773,-.792,.716});
const V across=unit({-cut.y,cut.x,0}), along=unit({-across.y*cut.z,across.x*cut.z,cut.x*across.y-cut.y*across.x});
V plane(V q){return {dot(q,across),dot(q,cut),dot(q,along)};}
const double radius=2.13;
double sphere(V o,V d,V c,double r){
  V l=o-c;
  double k=dot(d,d),b=dot(l,d), det=b*b-k*(dot(l,l)-r*r);
  return det<0.?-1:(-b-sqrt(det))/k;
}
V garden(double x,double z) {
  // Window frame reflected in the knife. The spaces between leaves become discs of confusion.
  if(z<.04) return V{.12,.081,.061};
  if(x>4.4||x< -7.7) return V{.042,.024,.009}*(.81+.22*cos(x*4));
  if(abs(x-.69)<.43||abs(x+4.55)<.23||abs(z-3.85)<.15)
    return V{.125,.092,.049} + light*(abs(x-.69)<.18?.035:.13);
  double a=noise(x*.78,z*.8+3)*.34 + noise(x*2.2,z*2.3)*.27 + noise(x*6,z*6)*.21 + noise(x*12,z*12)*.18;
  double sky=sat((a-.635)*80);
  V leaf=mix({.022,.037,.014},{.35,.325,.054},a*a);
  V daylight=mix(V{.40,.49,.56},V{1.65,1.2,.59},sat(.62-.12*x));
  V env = mix(leaf,daylight,sky) + light*(a>.728 ? 9.5 : 0);
  return env*(.26+.93*exp(-sq((x+2)/3.96)-sq((z-3.8)/3.7)));
}
V sample(V eye,V dir,bool portrait) {
  V rear = eye+dir*((11-eye.y)/dir.y);
  double d=sphere(eye,dir,fruit,radius);
  if(!portrait && d>0 && (dir.z>=0. || d<(.319-eye.z)/dir.z)) {
    V p = eye+dir*d;
    double h = dot(p-fruit,cut);
    if(h<0) {
      V n=unit(p-fruit);
      double freckle=noise(22*p.x,p.z*22);
      double seam=exp(-sq((n.y+n.x*.39+.04)/.083));
      V skin=mix({.71,.017,.036},{1,.28,.05},sat(.08+n.z*.57+.18*noise(p.x*2,p.z*2)));
      double bounced=.16+.84*sat((p.z-.32)*1.16);
      return (skin*(.28+.87*sat(dot(n,sun))+.12*freckle-.18*seam)+light*pow(1-sat(-dot(n,unit(dir))),4)*.57)*bounced;
    }
    V u=plane(eye-fruit), v=plane(dir);
    V q=u-v*(u.y/v.y);
    double r=sqrt(dot(q,q));
    if(r<radius){
      V shape{1.566,1.992,1.009};
      double stone=sphere(u*shape,v*shape,{0,0,0},1.);
      if(stone>0){
        V b=u+v*stone, n=unit((b*shape)*shape);
        double groove=b.x+.058*sin(b.z*4.4)+.043*sin(b.z*11.);
        double pores=noise(groove*14.+1.46*noise(b.z*6,b.x*7),b.z*5.5);
        double wrinkle=sin(36.*groove+6.75*noise(b.x*4,b.z*7));
        double crease=1-.87*exp(-sq(groove/.085));
        double ridges=.7*pores+.13*wrinkle+.14;
        double lightness=.27+.84*sat(dot(n,plane(sun))+.04);
        return mix({.043,.009,.003},{.345,.102,.029},sat((ridges-.39)*2.38))* (crease*lightness) +
          windowLight*(.104*sat((ridges-.55)*5.)*sat(n.z+.24));
      }
      double a=atan2(q.z,q.x);
      double m=sqrt(sq(q.x*1.31)+sq(q.z*.89));
      double vein=noise(a*16,r*2);
      double streak=.53*noise(a*17,m*1.87)+.47*noise(32*a,m*3.7);
      double blush=sat((1.388+.5*streak-m)*2.28)*(.65+.43*vein);
      V flesh=mix({1.21,.628,.127},{.713,.015,.041},sat(sat((r-1.974)*5.71)+blush));
      double glint=noise(57*q.x,49*q.z)>.914?1.34:0.;
      double shade=.54+.46*sat((m-.8)*2.8);
      return (flesh*(.86+.17*vein+.12*noise(q.x,q.z)) + light*glint)*(shade*(.68+.32*sat(q.z+1.87)));
    }
  }
  if(dir.z>-.0001)return garden(rear.x,rear.z);
  // A striped, folded linen tea towel and its low contact shadow.
  V t=eye+dir*((.77-eye.z)/dir.z);
  double s=t.y-.18*t.x, edge=s-2.06-.14*cos(t.x*2.6), u=t.x-.04*t.y;
  if (!portrait && u>1.24&&t.y<9.) {
    // A returning fold and two woven stripes along the hanging edge.
    double hem=t.y-.315*t.x+.495+.27*cos(2.7*t.x);
    if(hem>0 && u>1.35+.26*cos(t.y*2.47)) {
      double fold=.51+.14*cos(5.9*u+sin(1.6*s))+.25*noise(u*.85,s*.55);
      double rough=1+.19*cos(s*165.)*cos(u*182.)+.12*noise(u*70,s*78);
      double shadow=.43+.57*sat(.99*hem)+.04*sat(4.7-u);
      V flax=(abs(hem-.71)<.16||abs(hem-1.21)<.075) ? V{.26,.062,.037}:V{.338,.275,.225};
      return flax*(fold*rough*shadow*(.43+.48*sat(4.-u)));
    }
  }
  if (!portrait && edge>0&&u<1.52+.14*cos(s*2)&&s<7.8&&t.y<10) {
    double weft=cos(s*220)*cos(u*202);
    double fold=.28+.17*cos(8*s+sin(1.2*u))+.55*sat(edge*2);
    V yarn=(edge<.064||abs(u-.65)<.071||abs(u-.3)<.092||abs(edge-.55)<.15) ? V{.46,.038,.018}:V{.656,.562,.429};
    return yarn*((.97+.23*weft)*fold*(.31+.7*noise(u*1.6,s*.44)));
  }
  V p=eye+dir*((.32-eye.z)/dir.z);
  if(p.y>10)return garden(rear.x,rear.z);
  double x=p.x,y=p.y;
  double ring=y+.119*cos(.73*x+.51*y)+.07*noise(x*.76,y*.36)+.028*sin(1.22*x+.84*y);
  double grain=noise(.7*x,18*ring)*.44+noise(1.1*x,68*ring)*.24+noise(.15*x,4*ring)*.19+.13*sin(ring*48.);
  grain+=.085*noise(11*x,348*ring);
  double beam=.28+.7*sat((y-x*.3+2)*.73);
  V delta=p-fruit;
  double axis=std::min(0.,dot(delta,sun));
  double distance=sqrt(dot(delta,delta)-sq(axis));
  double penumbra=.04-.127*axis;
  beam*=.39+.61*sat((distance-radius+penumbra)/(2*penumbra));
  double ambient=.12+.88*sat((hypot(x-fruit.x,y-fruit.y)-.59)*.63);
  V board = mix({.14,.058,.023},{.48,.219,.072},grain)*(beam*ambient);
  // On a narrow crop the partial knife and folded cloth become two bars.
  // Leave the lit board uninterrupted below the window.
  if(portrait) return mix({.147,.063,.027},{.454,.205,.076},grain)*(.24+.67*sat((y-x*.29+2)*.55));
  if((s>2.016&&u<1.68)||(u>1.35&&t.y-.315*t.x+.86+.27*cos(2.7*t.x)>0))board=board*.25;
  // Steel blade with a ground bevel, polished rivets and a pearwood handle.
  t=eye+dir*((.399-eye.z)/dir.z);
  double a=t.x-.278*t.y+3.75, b=t.y+.278*t.x+.21;
  double spine=.49-.026*a, bevel=-.84+.059*a*a;
  if(a>0 && a<4.55 && b<spine && b>bevel){
    if(b<bevel+.066)return windowLight*(.51+sat(1.+.29*(a-2.)));
    double t=sat(.49+.48*b-abs(a-1.9)*.17);
    return mix({.057,.051,.035},{.86,.84,.74},t)+windowLight*exp(-sq((a-2.01)/.165))*1.42;
  }
  if(a<0&&a>-4.5&&abs(b+.12)<.4+.025*cos(a*2)){
    if(abs(a)<.2||sq(b+.12)+sq(fract(a*.74+.1)-.5)<.005) return windowLight*.83;
    return V{.09,.034,.014}*(.8+noise(a,b*30)) + light*(.43*sat(1-abs(b-.07)*27));
  }
  if(a<4.55&&a>-4.5){
    double gap=abs(b-.04)-(a<0?.404:spine);
    board=board*(.35+.65*sat((gap+.03)*2.95));
  }
  return board;
}
int main(int argc, char** argv){
  const bool clear=argc>1 && string(argv[1])=="room", portrait=argc>2;
  const int w=portrait?800:1280,h=800,k=clear?16:480;
  vector<unsigned char> img(w*h*3);
  vector<thread> pool;
  for(int worker=0;worker<4;worker++)pool.emplace_back([&,worker]{
    for(int j=worker;j<h;j+=4)for(int i=0;i<w;i++){
      V pixel{}, eye{0,-12,2.45}, dir{(i+.5-w*.5)/1280*(clear?1.19:1.),1.,(h*.5-j-.5)/1280*(clear?1.19:1.)-(clear?.128:.164)};
      const double spin=rand2(i,j)*6.283185;
      for(int n=0;n<k;n++){
        double a=2.39996323*n+spin, r=(clear?.009:.145)*sqrt((n+.5)/k);
        V lens{cos(a)*r,0,sin(a)*r};
        // A little less defocus on the far cheek than on the window.
        double focus=.148-.053*sat((-dir.x-.11)*13.)*sat((dir.z+.22)*10.);
        pixel=pixel+sample(eye+lens,dir-lens*focus,portrait);
      }
      int at=(j*w+i)*3;
      for(double f:{pixel.x,pixel.y,pixel.z}) {
        f=f/k;
        img[at++]=lround(255*pow(sat(f*(1.38*f+.116)/(f*(1.24*f+.5)+.072)),1/2.2));
      }
    }
  });
  for(auto &t:pool)t.join();
  printf("P6\n%d %d\n255\n",w,h);
  fwrite(img.data(),1,img.size(),stdout);
}
