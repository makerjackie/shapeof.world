// A synthetic 7.68 km square of alluvium under a broken cloud layer.
// Metres east and south of the listener. No map data or photographs.
// Integrate at four sites per texel, then encode with cwebp (plain.sh).
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <vector>
using namespace std;
namespace {
constexpr int side=2560, n=side*2;
constexpr float metres=7680.f, m=metres/n, half=metres*.5f;
struct C {
  float r,g,b;
  C operator+(C a)const{return {r+a.r,g+a.g,b+a.b};}
  C operator*(float k)const{return {r*k,g*k,b*k};}
};
vector<C> land(n*n);
uint32_t hash32(uint32_t v){
  v^=v>>16; v*=0x7feb352du; v^=v>>15; v*=0x846ca68bu;
  return v^(v>>16);
}
float h(int x,int y){return (hash32(x*0xe736c325u+y*0xe8612a8bu)>>8)*(1.f/16777216.f);}
float sat(float v){return clamp(v,0.f,1.f);}
float smooth(float t){t=sat(t);return t*t*(3-2*t);}
template<typename T>T lerp(T a,T b,float f){return a*(1.f-f)+b*f;}
float noise(float x,float y,float period){
  x/=period; y/=period;
  int i=floorf(x),j=floorf(y);
  x=smooth(x-i);y=smooth(y-j);
  return lerp(lerp(h(i,j),h(i+1,j),x),lerp(h(i,j+1),h(i+1,j+1),x),y);
}
uint32_t seed=2201;
float dice(){return (hash32(++seed)>>8)*(1.f/16777216.f);}
float rough(){return dice()-.5f;}
float river(float x){return 586+.263f*x+352*sinf(.00175f*x-.39f)+125*sinf(.00425f*x+2.66f)+37*sinf(.0082f*x-.4f);}
float channel(float x,float y){
  float width=69+21*sinf(x*.0091f)+27*noise(x,88,164);
  return abs(y-river(x))-width;
}
// Long plots separated by smaller irrigation ditches, changes in crop
// orientation following the two banks of the river.
C plot(float x,float y){
  float g=channel(x,y),p=noise(x,y,55),b=noise(x,y,220),fine=noise(x,y,7);
  float flat=noise(x,y,753);
  float eddy=g+17*(p-.5f)+12*(fine-.5f);
  float grain=h(x*2,y*2);
  if(eddy<0){
    float veil=noise(x,y*2,450)*.44f+.39f+.11f*sinf(x*.003f);
    float rim=sat(-eddy/23.f);
    float shoal=.49f*noise(x,y*2,69)+.12f*(noise(x,y*3,13)-.5f);
    return C{90,133,177}*((veil+shoal)*(.57f+.43f*rim)*(.95f+grain*.08f));
  }
  float k=y>river(x)?.21f:-.186f;
  float a=x+k*y+74*flat+25*b,s=y-k*x+112*flat+30*noise(x+48,y,460);
  int block=floorf(s/391);
  float t=s-block*391;
  float wide=123+73*h(block,62);
  a+=951*h(block,15);
  int j=floorf(a/wide);
  float u=a-j*wide;
  bool rotated=h(j,block)>.77f;
  float q=rotated?s:u;
  float stripe=26+44*h(j+277,block);
  int i=floorf(q/stripe);
  float z=q-i*stripe;
  float type=h(i+43*j,block), tint=h(i+j,block+331);
  float rut=min(wide-u,min(u,t));
  C albedo = type>.81f?C{98,109,96}:type>.52f?C{50,80,63}:type>.22f?C{55,72,60}:C{47,57,47};
  if(tint>.91f)albedo=C{112,109,99};
  float intensity=(.55f+.68f*tint)*(.76f+.4f*p+.11f*fine)
   *(.82f+.34f*grain+.071f*sinf(q*1.557f+2*tint))*(.75f+.39f*b);
  C f=albedo*intensity;
  if(z<1.28f||z>stripe-1.09f)f=f*.49f;
  if(rut<6.f)f=lerp(f,C{33,44,41}*(.7f+grain*.69f),smooth(1.37f-rut/6.f));
  if(u<1.57f||t<2.15f)f=lerp(f,C{118,115,97},.65f);
  if(eddy<130){
    // Flats and sandbars, embankment, footpath.
    float d=abs(eddy-71);
    C bottom=lerp(C{31,49,37},C{123,131,95},sat(.43f*fine+.81f*p+.28f*grain-.15f));
    if(d<15) bottom=d<3?C{127,133,111}:C{40,57,54}*(.6f+grain);
    f=lerp(bottom,f,smooth((eddy-92)/38));
  }
  return f;
}
// Soft coverage in metres around a location.
template<class F> void stamp(float x,float y,float size,F paint){
 int u=(x+half)/m,v=(y+half)/m,r=ceilf(size/m)+1;
 for(int j=max(0,v-r);j<min(n,v+r+1);j++)for(int i=max(0,u-r);i<min(n,u+r+1);i++)
  paint(land[j*n+i],(i+.5f)*m-x-half,(j+.5f)*m-y-half);
}
void lamp(float x,float y,float strength,bool white=false){
  C light=white?C{180,193,180}:C{241,119,43};
  stamp(x,y,87,[=](C& l,float dx,float dy){
   float r=dx*dx+dy*dy;
   float glow=1/(1+.0034f*r)+6.5f*expf(-.038f*r);
   l=l+light*(glow*strength);
  });
}
void bush(float x,float y,float s){
 float tint=.48f+.72f*dice();
 stamp(x,y,s*1.75f,[=](C& c,float a,float b){
   float t=a*a+b*b;
   if((a-.52f*s)*(a-.52f*s)+(b-.41f*s)*(b-.41f*s)<s*s)c=c*.32f;
   if(t>s*s)return;
   float light=(.66f-.32f*(a+b)/s+.28f*rough())*tint;
   c=C{31,55,42}*light;
 });
}
struct XY{float x,y;};
void lane(XY a,XY b,float radius,bool planted,bool lit=false){
 float dx=b.x-a.x,dy=b.y-a.y,len=hypotf(dx,dy);
 float c=dx/len,s=dy/len;
 for(float u=0;u<len;u+=60){
  float halfLen=min(len-u,60.f)*.5f;
  stamp(a.x+c*(u+halfLen),a.y+s*(u+halfLen),halfLen+radius+9,
   [=](C& l,float p,float q){
     float t=abs(c*p+s*q),r=abs(c*q-s*p);
     if(t>halfLen+.52f||r>radius+7)return;
     if(r<radius)l=C{165,161,144}*((r>radius*.75f?.64f:.98f)+rough()*.35f);
     else l=l*(.54f+.31f*rough());
   });
 }
 for(float u=0;u<len;u+=5+dice()*7){
  float x=a.x+c*u,y=a.y+s*u;
  if(planted&&channel(x,y)>18)for(int sign:{-1,1})if(dice()>.14f){
    float d=sign*(radius+7+rough()*6);
    bush(x-d*s,y+d*c,3.4f+4*dice());
  }
 }
 if(lit)for(float u=19;u<len;u+=58)
  if(dice()>.18f)lamp(a.x+c*u-radius*s,a.y+s*u+radius*c,.28f+dice()*.5f,dice()>.8f);
}
void village(XY p,int w,int rows,float angle){
 float c=cosf(angle),s=sinf(angle);
 float l=29*w,d=41*rows;
 auto offset=[=](float u,float v)->XY{return {p.x+c*u-s*v,p.y+s*u+c*v};};
 for(int j=-rows;j<=rows;j++) {
   float y=41*j;
   float extra=1.18f*smooth(1.f-abs(float(j))/rows);
   int west=w+int(dice()*4+extra)-1,east=w+int(dice()*3+extra)-1;
   lane(offset(-max(l,29.f*west),y),offset(max(l,29.f*east),y),2.5f,true);
   for(int i=-west;i<east;i++){
    if(dice()<.14f||i==0||j==rows)continue;
    XY a=offset(i*29+14+rough()*3,y+18+rough()*5);
    float h=4.35f+dice()*3.2f,halfWidth=8+3*dice();
    // Eaves, grey tile ridge, shaded face, yard and wall.
    C tile=dice()>.72f?C{95,79,61}:C{89,98,119};
    tile=tile*(.64f+.63f*dice());
    stamp(a.x,a.y,22,[=](C& l,float x,float y){
     float u=c*x+s*y,v=c*y-s*x;
     if(abs(u)>13||abs(v)>18)return;
     l=C{62,65,61}*(.83f+rough()*.58f);
     if(abs(u)>11.8f||abs(v)>16.7f)l=l*1.74f;
     if(abs(u-1.4f)<halfWidth&&v<h+5&&v>0)l=l*.32f;
     if(abs(u)<halfWidth&&abs(v)<=h)l=tile*(abs(v)<1?1.37f:v>0?.57f:1.04f);
    });
    if(dice()<.6f)bush(a.x+9,a.y-10,5+3*dice());
    if(dice()<.35f)lamp(a.x-2,a.y+6,dice()*.45f+.14f,dice()>.93f);
   }
 }
 for(int i=-w;i<=w;i+=max(1,w/2))lane(offset(29*i,-d),offset(29*i,d),2.4f,false);
 lane(offset(11,-d-37),offset(11,d+44),5,true,true);
}
} // namespace
int main(int argc,char** argv){
 if(argc!=2)return 1;
 for(int y=0;y<n;y++)for(int x=0;x<n;x++)land[y*n+x]=plot((x+.5f)*m-half,(y+.5f)*m-half);
 // Groves, field margins and clumps along the river banks.
 for(int i=0;i<31200;i++){
  float x=rough()*metres,y=rough()*metres;
  if(i<6000)y=river(x)+(dice()<.5f?-1:1)*(113+dice()*91);
  if(channel(x,y)<18)continue;
  for(int j=0;j<9;j++)bush(x+rough()*44,y+rough()*26,3+dice()*7);
 }
 vector<XY> centres={{0,0},{1150,-655},{-1085,-1010},{-1520,865},{-430,1210},{1750,1720},{660,1970},{-2540,-780},{2280,-1370},{-2590,1420},{2580,405},{-77,-1950},{-1636,2190},{-3340,-1700},{3140,-650},{385,-2850},{-365,-3300},{1310,2970},{-3570,210}};
 auto road=[&](int a,int b,float radius=4,bool lights=false){
   XY p=centres[a],q=centres[b],k;
   k={lerp(p.x,q.x,.63f)+rough()*235,lerp(p.y,q.y,.59f)+rough()*231};
   lane(p,k,radius,true,lights);lane(k,q,radius,true,lights);
 };
 road(7,2,6);road(2,0);road(11,2);road(15,11);road(11,1);
 road(16,15);road(1,8);road(13,7);road(18,7);road(0,4,6,true);
 road(4,6);road(3,4,5);road(3,9);road(4,12);road(5,6);road(12,6);
 road(14,10);road(5,10);road(1,10);road(3,2);road(6,17);road(17,5);
 for(int i=0;i<89;i++){
    int town=int(dice()*centres.size());
    auto p=centres[town];p.x+=rough()*761;p.y+=rough()*748;
    if(channel(p.x,p.y)<98||abs(p.x-centres[town].x)<124)continue;
    village(p,2+dice()*3,1+dice()*2,-.21f+rough()*.23f);
   }
   road(0,1,6,true);road(14,8);road(8,10);road(1,5);
 for(unsigned i=0;i<centres.size();i++)
  village(centres[i],i==0?6:3+dice()*6,i==0?4:2+dice()*4,-.18f+rough()*.37f);
 FILE *f=fopen(argv[1],"wb");if(!f)return 2;
 fprintf(f,"P6\n%d %d\n255\n",side,side);
 for(int y=0;y<n;y+=2)for(int x=0;x<n;x+=2){
    int i=y*n+x;
    C result=(land[i]+land[i+1]+land[i+n]+land[i+n+1])*.25f;
    for(float k:{result.r,result.g,result.b})fputc(clamp(int(k+.5f),0,255),f);
 }
 fclose(f);
}
