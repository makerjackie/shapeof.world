// Six small tree crowns to frame the distant courtyard. Grow whorls of
// branches in three dimensions, then project needles into an RGBA atlas.
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <random>
#include <vector>
using namespace std;
constexpr int N=384, W=N*3, H=N*2, S=N*2;
static unsigned char atlas[H][W][4];
static float depthMap[S][S], lightMap[S][S];
static mt19937 seeded(1056);
float u(){return static_cast<float>(seeded())/4294967296.f;}
float noise(){return 2*u()-1;}
struct Point {
  float x,y,z;
  Point operator+(Point p)const{return {x+p.x,y+p.y,z+p.z};}
  Point operator*(float v)const{return {v*x,v*y,v*z};}
};
struct Leaf {Point p;float r,l;bool bark;};
vector<Leaf> leaves;
int type;
static void line(Point p,Point d,float r){
  float len=sqrt(d.x*d.x+d.y*d.y+d.z*d.z);
  int count=int(len/max(.4f,.56f*r))+1;
  for(int j=0;j<count;j++){
    float t=j/(float)count;
    leaves.push_back({p+d*t,r*(1-.34f*t),.57f,true});
  }
}
void shoot(Point p,Point d,float r,int count,float bright){
  line(p,d,r);
  Point q=p+d;
  if(count<1) {
    float size=5+u()*7;
    for (int j=0;j<14;j++){
      float a=u()*6.2832f;
      Point needle=q+Point{cos(a),noise(),sin(a)}*(size*u());
      float thick=1.1f+u()*2.f;
      leaves.push_back({needle,thick,bright*(.7f+u()*.7f),false});
      leaves.push_back({needle+Point{noise(),2.1f,noise()},thick*.67f,bright,false});
    }
    return;
  }
  float spread=(abs(d.x)+abs(d.y)+abs(d.z))*.321f;
  float start=6.28f*u();
  int n=3+(u()>.62f);
  for(int j=0;j<n;j++){
    float a=start+j*6.2832f/n+.48f*noise();
    Point sub=d*(.378f+u()*.35f)+Point{cos(a),noise()*.83f+.39f,sin(a)}*spread;
    shoot(p+d*(.64f+.36f*u()),sub,r*.56f,count-1,bright*(.84f+.3f*u()));
  }
}
void crown(){
  leaves.clear();
  float sway=noise()*.077f;
  Point axis{sway,1,0};
  bool tall=type<=2;
  float trunk=tall?340:112;
  line({},axis*trunk,tall?5:7.2f);
  if(tall){
    for (int i=0;i<52;i++){
      float t=(i+.5f)/52;
      float a=i*2.4f+noise()*.4f;
      float r=(type==0?32.f:type==1?24.f:48.f)*(.85f+.32f*u())*pow(1-t,.57f);
      float h=20+306*t;
      float v=(.51f+u()*.54f)*(17*pow(1-t,.72f)+4);
      shoot(axis*h,{cos(a)*r,v,sin(a)*r},2.5f*(1-t)+1.2f,3,.72f+.32f*u());
    }
  }else{
    for(int i=0;i<17;i++){
      float a=i*2.4f+.37f*noise();
      float r=22+49*u();
      float h=78+i*2;
      float up=(type==4?1.14f:.92f)*(102-r*.72f+noise()*19);
      Point d{cos(a)*r,up,sin(a)*r};
      shoot(axis*h,d,3.64f,4,.91f+.23f*noise());
    }
  }
}
static void paint(int t){
  type=t;
  crown();
  float height=0,width=0;
  for(const auto& l:leaves) {
    height=max(height,l.p.y+l.r);
    width=max(width,abs(l.p.x)+l.r);
  }
  float f=min((N-11)/height,(N*.5f-7)/width);
  for(auto& l:leaves){
    l.p=l.p*f;
    l.r*=min(f,1.05f);
  }
  fill_n(&depthMap[0][0],S*S,-9999.f);
  fill_n(&lightMap[0][0],S*S,-9999.f);
  for(const auto& l:leaves){
    auto [x,y,z]=l.p;
    float a=.93f*x+.312f*y+.19f*z;
    int u=S/2+int(2*(z*.98f-x*.20f)),v=int(2*(.957f*y-.301f*x))+24;
    int rad=ceil(l.r*2);
    for(int j=max(0,v-rad);j<=min(S-1,v+rad);j++)for(int k=max(0,u-rad);k<=min(S-1,u+rad);k++){
      if((j-v)*(j-v)+(k-u)*(k-u)>rad*rad)continue;
      lightMap[j][k]=max(lightMap[j][k],a);
    }
  }
  const int ox=t%3*N,oy=t/3*N;
  for(const auto& l:leaves){
    auto [x,y,z]=l.p;
    float a=.93f*x+.312f*y+.19f*z;
    int s=S/2+int(2*(z*.98f-x*.20f)),v=int(2*(.957f*y-.301f*x))+24;
    float light=0;
    for(int k=0;k<7;k++){
      float dz=lightMap[clamp(v+int(noise()*5),0,S-1)][clamp(s+int(noise()*5),0,S-1)]-a;
      light+=clamp(1.f-dz*.058f,.0f,1.f)/7;
    }
    float lit=light*(l.bark?.39f:1.f)*l.l;
    float ambient=(.42f+.6f*(y/N))*(l.bark?.7f:1.f)*l.l;
    Point col=Point{25,31,36}*ambient+Point{97,61,12}*lit;
    int r=ceil(l.r);
    for(int j=-r;j<=r;j++)for(int k=-r;k<=r;k++){
      int xx=(int)(x+N/2)+k,yy=N-2-(int)y+j;
      if(xx<1||xx>=N-1||yy<1||yy>=N-1||k*k+j*j>l.r*l.r)continue;
      if(z<depthMap[yy][xx])continue;
      depthMap[yy][xx]=z;
      unsigned char* out=atlas[oy+yy][ox+xx];
      float f=1+noise()*.17f;
      out[0]=clamp(f*col.x,0.f,255.f);
      out[1]=clamp(f*col.y,0.f,255.f);
      out[2]=clamp(f*col.z,0.f,255.f);
      out[3]=255;
    }
  }
}
int main(){
  for(int t=0;t<6;t++)paint(t);
  printf("P7\nWIDTH %d\nHEIGHT %d\nDEPTH 4\nMAXVAL 255\nTUPLTYPE RGB_ALPHA\nENDHDR\n",W,H);
  fwrite(atlas,1,sizeof atlas,stdout);
}

