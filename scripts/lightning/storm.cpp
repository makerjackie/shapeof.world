// Three depth layers. Bake integrals of incident sky light, trapped light from
// a discharge inside, light coming from below, and opacity, along each view ray.
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <thread>
#include <vector>
using namespace std;
using Byte = unsigned char;
constexpr float S = 3.4f, H = 1.5f, FLOOR = -.12f, NEAR = -.85f;
struct V {
    float x, y, z;
    V operator+(V b) const { return {x+b.x,y+b.y,z+b.z}; }
    V operator-(V b) const { return {x-b.x,y-b.y,z-b.z}; }
    V operator*(float t) const { return {x*t,y*t,z*t}; }
    V operator*(V b) const { return {x*b.x,y*b.y,z*b.z}; }
    float squared() const { return x*x+y*y+z*z; }
    float len() const { return sqrtf(squared()); }
    V normalized() const {return *this*(1/max(len(),1.e-6f));}
};
float sat(float a) {return clamp(a,0.f,1.f);}
float step(float a,float b,float x) {float k=sat((x-a)/(b-a)); return k*k*(3-2*k);}
float lerp(float a,float b,float t) {return a+(b-a)*t;}
float rnd(uint32_t a) {
    a^=a>>16; a*=0x7feb352du; a^=a>>15; a*=0x846ca68bu;
    return ((a^(a>>16))>>8)*(1.f/16777216.f);
}
template <class F> void rows(int n,F f) {
    vector<thread> ts;
    for(int i=0;i<4;i++) ts.emplace_back([&,i]{for(int j=i;j<n;j+=4) f(j);});
    for(auto &t:ts)t.join();
}
// Periodic cellular noise and smooth lattice noise. Folds on six scales
// give a dense, ragged cauliflower edge to the rising towers.
template<int N> struct Tile {
    float a[N*N*N];
    static int idx(int x,int y,int z) {return (x&(N-1))+N*((y&(N-1))+N*(z&(N-1)));}
    float at(int x,int y,int z) const {return a[idx(x,y,z)];}
    float sample(V p,bool smooth=false) const {
        int x=floorf(p.x),y=floorf(p.y),z=floorf(p.z);
        float u=p.x-x,v=p.y-y,w=p.z-z;
        if(smooth){u=u*u*(3-2*u);v=v*v*(3-2*v);w=w*w*(3-2*w);}
        auto line=[&](int j,int k){return lerp(at(x,j,k),at(x+1,j,k),u);};
        return lerp(lerp(line(y,z),line(y+1,z),v),lerp(line(y,z+1),line(y+1,z+1),v),w);
    }
};
static Tile<64> lattice;
static Tile<128> cells;
void prepare() {
    for(int i=0;i<64*64*64;i++)lattice.a[i]=rnd(i+234)-.5f;
    rows(128,[](int k){
        for(int j=0;j<128;j++)for(int i=0;i<128;i++) {
            V p = V{float(i),float(j),float(k)}*(1.f/16);
            float d=2;
            for(int z=k/16-1;z<=k/16+1;z++)for(int y=j/16-1;y<=j/16+1;y++)for(int x=i/16-1;x<=i/16+1;x++){
                uint32_t h=Tile<8>::idx(x,y,z)*3+511;
                V q={x+.09f+.82f*rnd(h),y+.09f+.82f*rnd(h+1),z+.09f+.82f*rnd(h+2)};
                d=min(d,(p-q).squared());
            }
            cells.a[Tile<128>::idx(i,j,k)]=.47f-sqrtf(d);
        }
    });
}
float noise(V p){return lattice.sample(p,true);}
V curl(V p){return {noise(p),noise(p+V{13,23,0}),noise(p+V{19,9,27})};}
float cloud(V p){return cells.sample(p*16);}
float ell(V p,V center,V scale){
    V q=p-center;
    return (1.f-V{q.x/scale.x,q.y/scale.y,q.z/scale.z}.len())*min({scale.x,scale.y,scale.z});
}
float merge(float a,float b,float k=.036f){
    float h=sat(.5f+.5f*(b-a)/k);return lerp(a,b,h)+k*h*(1-h);
}
float density(V p,int layer) {
    float top=p.y;
    if(layer==0){
        // Swept anvil: outflow runs much farther right than the turrets.
        if(top<.13f || top>1.34f)return 0;
        float h=step(.65f,1.12f,top);
        V q=p*V{1,1.4f,1};
        p=p+curl(q*4)*.153f+curl(q*12)*.052f+curl(q*33)*.019f;
        float shape=ell(p,{.12f,.65f,.05f},{.55f,.52f,.36f});
        V b=p; b.y-=.047f*p.x*p.x+.019f*p.x;
        shape=merge(shape,ell(b,{.19f,.975f,.02f},{1.03f,.185f,.53f}),.1f);
        shape=merge(shape,ell(b,{.3f,1.016f,-.05f},{1.07f,.098f,.46f}));
        shape=merge(shape,ell(p,{-.16f,1.018f,-.105f},{.37f,.219f,.33f}));
        shape=merge(shape,ell(p,{.46f,.82f,-.205f},{.37f,.295f,.32f}));
        shape=merge(shape,ell(p,{-.39f,.81f,-.11f},{.232f,.245f,.28f}));
        if(shape<-.10f)return 0;
        V s=p*V{1-.38f*h,1+.23f*h,1};
        shape+=cloud(s*5)*.104f+cloud(s*11)*.055f+cloud(s*23)*.025f+noise(s*55)*.014f;
        shape=min(shape,1.255f-top+.05f*noise(q*10));
        return step(-.027f,.038f,shape)*lerp(.37f,1.f,step(1.18f,.73f,top));
    }
    if(layer==1){
        if(top<-.04f || top>1.31f)return 0;
        V q=p;
        q.y-=.04f*q.x;
        q.x+=.012f*sinf(q.y*14);
        p=p+curl(q*3.6f)*.117f+curl(q*10.4f)*.047f+curl(q*27.4f)*.02f;
        float shape=ell(p,{.08f,.41f,0},{.57f,.395f,.42f});
        auto add=[&](V v,V scale){shape=merge(shape,ell(p,v,scale));};
        add({-.12f,.66f,.084f},{.295f,.541f,.395f});
        add({-.035f,.95f,-.046f},{.215f,.238f,.247f});
        add({-.21f,.84f,-.043f},{.188f,.238f,.277f});
        add({.22f,.794f,-.098f},{.124f,.199f,.182f});
        add({.139f,.718f,-.247f},{.126f,.139f,.186f});
        add({.35f,.694f,-.13f},{.109f,.105f,.189f});
        add({-.35f,.57f,.008f},{.19f,.265f,.26f});
        add({-.462f,.462f,-.045f},{.17f,.208f,.219f});
        add({-.305f,.425f,-.231f},{.181f,.219f,.168f});
        add({-.18f,.545f,-.233f},{.139f,.173f,.119f});
        add({-.03f,.303f,-.249f},{.125f,.14f,.203f});
        add({.216f,.38f,-.25f},{.149f,.18f,.144f});
        add({.28f,.54f,-.12f},{.144f,.14f,.133f});
        add({.254f,.694f,.084f},{.25f,.235f,.296f});
        add({.425f,.413f,.025f},{.225f,.262f,.24f});
        add({.58f,.285f,-.04f},{.195f,.168f,.119f});
        add({.1f,.177f,.025f},{.95f,.181f,.402f});
        add({-.647f,.272f,.05f},{.229f,.144f,.151f});
        if(shape<-.17f)return 0;
        V s=p+curl(p*52)*.0089f;
        shape+=cloud(s*5.1f)*.169f+cloud(s*10.4f)*.114f+cloud(s*21.2f)*.069f
               +cloud(s*43.6f)*.039f+cloud(s*91.2f)*.0206f+noise(s*156)*.0088f;
        shape=min(shape,top-.035f+noise(q*10.4f)*.064f+noise(q*34)*.033f+noise(q*106)*.012f);
        return step(-.012f,.023f,shape);
    }
    // Lower ragged shelf nearer the camera, sheared by the wind.
    if(top<-.117f || top>.61f)return 0;
    V q=p; q.y+=.046f*p.x+.016f*sin(7*p.x+3*p.z);
    V s=q*V{1,2.2f,1.8f};
    q=q+curl(s*3.9f)*V{.19f,.092f,.1f}+curl(s*13.7f)*.023f;
    float shape=ell(q,{-.36f,.111f,.03f},{.76f,.09f,.258f});
    shape=merge(shape,ell(q,{-.771f,.197f,.11f},{.44f,.147f,.257f}));
    shape=merge(shape,ell(q,{.646f,.13f,.035f},{.59f,.136f,.258f}));
    shape=merge(shape,ell(q,{.411f,.052f,-.203f},{.352f,.025f,.126f}));
    shape=merge(shape,ell(q,{-.034f,.035f,-.09f},{.242f,.035f,.162f}));
    if(shape<-.12f)return 0;
    s=s+curl(s*6)*.103f+curl(s*17.6f)*.036f;
    shape+=.134f*noise(s*6)+.072f*cloud(s*7.6f)+.054f*noise(s*13.4f)+.03f*noise(s*27.7f)
           +.015f*noise(s*57)+.016f*noise(s*115)+.009f*cloud(s*135);
    return step(-.026f,.064f,shape)*step(-.115f,-.07f,top)*.79f;
}
// Shadow rays march through a coarser extinction field. The camera pass
// still samples the full density function down to pixel size.
constexpr int N=196, X=int(N*S), Y=int(N*H), Z=int(N*1.7f);
static Byte volume[Z][Y][X];
float optical(V p,V dir,float dist) {
    float t=0,d=0;
    for(float ds=.0052f;d<dist && t<.74f;ds*=1.31f) {
        ds=min(ds,dist-d); d+=ds;
        V q=p+dir*d;
        int x=int((q.x+S*.5f)*N),y=int((q.y-FLOOR)*N),z=int((q.z-NEAR)*N);
        if(x<0||x>=X||y<0||y>=Y||z<0||z>=Z)break;
        t+=volume[z][y][x]*(ds/255.f);
    }
    return t;
}
struct Pixel{Byte r,g,b,a;};
Byte encode(float a){return Byte(.5f+255*sat(a));}
Pixel render(float x,float y,int layer,float jitter){
    float trans=1; V sum{};
    const V rim=V{-.82f,.48f,.38f}.normalized();
    const V lamp[]={{-.073f,.67f,-.226f},{.011f,.476f,-.301f},{.061f,.278f,.198f}};
    const V below={.015f,-.1f,-.145f};
    const float ds=.0026f;
    for (float z=NEAR+ds*jitter;z<.8f && trans>.002f;){
        V p={x,y,z};
        int ix=int((x+S*.5f)*N),iy=int((y-FLOOR)*N),iz=int((z-NEAR)*N);
        if(ix<0||ix>=X||iy<0||iy>=Y)return {};
        float rho=volume[iz][iy][ix]*(1.f/255);
        if(rho<.001f){z+=.005f;continue;}
        rho=density(p,layer);
        z+=ds;
        if(rho<.0005f)continue;
        float a=trans*(1-expf(-rho*ds*(layer==2?39:61)));
        trans-=a;
        float sun=optical(p,rim,1.1f),ambient=optical(p,{0,1,0},.85f);
        V d=lamp[layer]-p, down=below-p;
        float dist=d.len(),dd=down.len();
        float i=optical(p,d.normalized(),dist),b=optical(p,down.normalized(),dd);
        float daylight=(.54f*expf(-sun*29)+.176f*expf(-sun*6)+.3f*expf(-ambient*6)+.025f)*(.46f+.54f*step(0,1.08f,y));
        float glow=(.61f*expf(-i*39)+.26f*expf(-i*8)+.20f*expf(-i*2)) / (1+10*dist*dist);
        if(layer==1) {
            // Light leaks through gaps in front of a crooked internal channel.
            // Two offset sources put detail into different cloud faces.
            glow*=.65f;
            for(V node:{V{-.238f,.59f,-.267f}, V{.213f,.379f,-.302f}}) {
                V e=node-p;
                float d2=e.squared();
                if(d2>.71f)continue;
                float tau=optical(p,e.normalized(),sqrtf(d2));
                glow+=(.37f*expf(-tau*42)+.164f*expf(-tau*7)+.067f)/(1+23*d2);
            }
        }
        float flash=(.74f*expf(-b*24)+.34f*expf(-b*4)+.02f)/(1+3*dd*dd);
        sum=sum+V{daylight,glow,flash}*a;
    }
    sum=sum*(1.f/max(.001f,1-trans));
    return {encode(sqrtf(sum.x)),encode(sqrtf(sum.y)),encode(sqrtf(sum.z)),encode(1-trans)};
}
int main(int argc,char** argv){
    if(argc!=4)return 1;
    int layer=atoi(argv[1]), w=atoi(argv[2]), h=round(w*H/S);
    prepare();
    rows(Z,[&](int z){for(int y=0;y<Y;y++)for(int x=0;x<X;x++){
        V p={(x+.5f)/N-S*.5f,(y+.5f)/N+FLOOR,(z+.5f)/N+NEAR};
        volume[z][y][x]=encode(density(p,layer));
    }});
    vector<Pixel> result(w*h);
    rows(h,[&](int j){for(int i=0;i<w;i++){
        float x=((i+.5f)/w-.5f)*S,y=(1-(j+.5f)/h)*H+FLOOR;
        result[j*w+i]=render(x,y,layer,rnd(j*w+i));
    }});
    auto f=fopen(argv[3],"wb");if(!f)return 2;
    fprintf(f,"P7\nWIDTH %d\nHEIGHT %d\nDEPTH 4\nMAXVAL 255\nTUPLTYPE RGB_ALPHA\nENDHDR\n",w,h);
    fwrite(result.data(),4,w*h,f);fclose(f);
}
