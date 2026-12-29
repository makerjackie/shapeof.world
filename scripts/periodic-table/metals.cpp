// Original tabletop models for the heating step. See render-metals.mjs.
// Orthographic signed-distance renderer: each frame has a shrinking core and
// a spreading, round-shouldered puddle. Shapes are illustrative, not a time
// or heat flow simulation. Model units have no relationship to atomic size.
#include <algorithm>
#include <array>
#include <atomic>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <thread>
#include <vector>

using namespace std;
namespace {
constexpr int w=216, h=184, frames=22;
using byte=unsigned char;
struct V {
    float x,y,z;
    V operator+(V b) const { return {x+b.x,y+b.y,z+b.z}; }
    V operator-(V b) const { return {x-b.x,y-b.y,z-b.z}; }
    V operator*(float w) const { return {x*w,y*w,z*w}; }
    V operator*(V b) const { return {x*b.x,y*b.y,z*b.z}; }
};
float dot(V a,V b){return a.x*b.x+a.y*b.y+a.z*b.z;}
float length(V v){return sqrtf(dot(v,v));}
V unit(V v){return v*(1.f/max(1.e-9f,length(v)));}
float sat(float t){return clamp(t,0.f,1.f);}
float square(float x){return x*x;}
float ease(float x){float f=sat(x);return f*f*(3-2*f);}
template<typename T>T mix(T a,T b,float t){return a+(b-a)*t;}
void rotate(float &x,float &y,float a){
    float c=cosf(a),s=sinf(a),u=x;
    x=c*x-s*y; y=s*u+c*y;
}
float smoothMin(float a,float b,float k){
    return min(a,b)-.25f/k*square(max(k-abs(a-b),0.f));
}
float smoothMax(float a,float b,float k){return -smoothMin(-a,-b,k);}
float hash(int x,int y,int z){
    unsigned n=117169u*x^374761393u*y^668265263u*z;
    n=(n^(n>>13))*1274126177u; n^=n>>16;
    return n*(2.f/4294967295.f)-1.f;
}
float grain(V p) {
    int x=floorf(p.x),y=floorf(p.y),z=floorf(p.z);
    float u=ease(p.x-x),v=ease(p.y-y);
    auto plane=[&](int k) {
        return mix(mix(hash(x,y,k),hash(x+1,y,k),u),
                   mix(hash(x,y+1,k),hash(x+1,y+1,k),u),v);
    };
    return mix(plane(z),plane(z+1),ease(p.z-z));
}

// A frozen piece of gallium, a sheared lead billet, a native gold nugget
// and a standing fragment of a sintered tungsten round.
enum Metal { Ga, Pb, Au, W };
float gallium(V p) {
    rotate(p.x,p.z,-.31f);
    p.x+=.041f*p.y;
    float d=max(abs(p.x)-.708f+.235f*p.y,abs(p.z)-.45f+.077f*p.y);
    d=max(d,.874f*p.z-.443f*p.x-.403f);
    d=max(d,.93f*p.z+.174f*p.y+.12f*p.x-.425f);
    d=max(d,.66f*p.x+.76f*p.z-.617f);
    d=max(d,-.56f*p.x+.83f*p.z-.566f);
    d=max(d,.79f*p.x-.61f*p.z-.641f);
    d=max(d,.385f*p.x+.92f*p.y-1.073f);
    d=max(d,.93f*p.y-.37f*p.z-1.148f);
    d=max(d,.72f*p.y-.69f*p.x-.983f);
    d=max(d,.61f*p.y+.78f*p.z-.24f*p.x-.932f);
    d+=.009f*grain(p*5)+.003f*grain(p*17);
    // Small, off-axis terraces at the freezing front.
    float b=p.x+.47f*p.y+.2f*p.z;
    d+=.0073f*abs(sinf(11*b))+.002f*abs(sinf(52*b));
    return smoothMax(d,-p.y,.063f);
}
float lead(V p) {
    rotate(p.x,p.z,.43f);
    p.x+=p.y*.12f; p.z-=p.y*.05f;
    float d=smoothMax(abs(p.x)-.67f+p.y*.07f,abs(p.z)-.44f,.077f);
    d=smoothMax(d,.8f*p.x+.6f*p.z-.609f,.055f);
    d=smoothMax(d,.73f*p.z-.67f*p.x-.653f,.04f);
    d=smoothMax(d,max(-p.y,p.y-.89f-.22f*p.x-.08f*p.z),.053f);
    d=smoothMax(d,.7f*p.y+.71f*p.x-.968f,.042f);
    d+=grain(p*3)*.012f+.003f*grain(p*14);
    d+=.011f*ease(1-abs(p.y-.53f-.13f*p.x)*53);
    d=smoothMax(d,.395f*p.x+.912f*p.z-.549f,.024f);
    return d;
}
float gold(V p) {
    // A lobed mass with smaller fused beads and worn pits.
    const V nodes[]={{-.35f,.33f,.034f},{.03f,.495f,.04f},{.33f,.317f,.09f},
        {.32f,.748f,.016f},{-.24f,.912f,-.03f},{-.01f,1.055f,.023f},
        {.584f,.24f,-.1f},{-.569f,.613f,-.038f},{-.17f,.23f,.27f},
        {.19f,.81f,.295f},{.12f,.233f,-.272f},{-.312f,.715f,.209f}};
    const float radii[]={.359f,.456f,.354f,.31f,.198f,.269f,.188f,.171f,.207f,.146f,.199f,.134f};
    float d=3;
    for(int i=0;i<12;i++)d=smoothMin(d,length(p-nodes[i])-radii[i],.104f);
    d=smoothMax(d,.155f-length(p-V{-.124f,.666f,.368f}),.06f);
    d=smoothMax(d,.102f-length(p-V{.302f,.346f,.45f}),.05f);
    if(abs(d)<.27f){
        float warp=grain(p*4.7f);
        d+=warp*.082f+grain(p*9+V{warp,0,0}*.3f)*.042f;
        d+=.021f*grain(p*22)+.012f*grain(p*44);
    }
    return smoothMax(d,-p.y,.04f);
}
float bandMark(float y){return ease(1-abs(y)*115);}
float tungsten(V p) {
    float r=sqrtf(square(p.x)+square(p.z));
    float d=smoothMax(r-.463f,max(-p.y,p.y-1.334f),.046f);
    d=smoothMax(d,p.x*.847f+p.z*.532f-.352f,.02f);
    d=smoothMax(d,p.x*.946f+p.z*.324f-.439f,.02f);
    // A turned rim. The two narrow tooling marks catch the window.
    d+=.008f*bandMark(p.y-.103f)+.007f*bandMark(p.y-1.233f);
    return d+.0007f*grain(p*28);
}
float piece(Metal m,V p){
    switch(m){
        case Ga:return gallium(p);
        case Pb:return lead(p);
        case Au:return gold(p);
        default:return tungsten(p);
    }
}

struct Shape {
    Metal metal;
    float t,scale,radius,height,rounding;
    Shape(Metal m,float part):metal(m),t(part){
        scale=1-ease(t*1.08f);
        radius=.636f+.41f*ease(t*1.22f)+.07f*sinf(10*t)*sinf(3.14159f*t);
        rounding=.022f+.13f*ease(t*3);
        height=.27f;
    }
    V local(V p) const {
        p.x+=.146f*t; p.y+=.13f*t;
        rotate(p.x,p.y,(metal==Ga||metal==Au?.18f:-.34f)*t);
        return p*(1.f/max(scale,.001f));
    }
    float core(V p) const {
        if(scale<.015f)return 4;
        V q=local(p);
        float box=max({abs(q.x)-.81f,abs(q.z)-.77f,q.y-1.43f,-q.y});
        if(box>.44f)return box*scale;
        return mix(piece(metal,q),box,ease((box-.18f)/.26f))*scale;
    }
    float pool(V p) const {
        if(t==0)return 4;
        float phase=metal*3.45f;
        float x=p.x-.054f*sinf(phase),z=p.z/.84f;
        float r=sqrtf(x*x+z*z), a=atan2f(z,x);
        r*=1+.067f*sinf(3*a+phase)+.042f*sinf(5*a-phase)+.009f*sinf(9*a+phase);
        float ripple=.025f*(1-t)*sinf(13*r-17*t)+.018f*grain(p*3+V{0,2*t,0});
        float dr=r-radius;
        // Dome, curved rim and a flattened contact patch.
        float cap=p.y-height+.111f*r*r+ripple;
        float d=smoothMax(dr,cap,min(height*.96f,.26f));
        return smoothMax(d,-p.y,min(height*.46f,.125f));
    }
    float field(V p,float *wet=nullptr)const{
        float a=core(p),b=pool(p);
        if(wet)*wet=ease(.5f+.5f*(a-b)/rounding);
        return smoothMax(-p.y,smoothMin(a,b,rounding),.012f);
    }
    // Hold total volume as the liquid spreads. Use a fixed voxel grid
    // and a partial occupancy for the cells straddling a surface.
    float volume() const {
        constexpr float s=.038f;
        float sum=0;
        for(int j=0;j<39;j++)
            for(int i=-32;i<32;i++)for(int k=-27;k<27;k++)
                sum+=sat(.5f-field({(i+.5f)*s,(j+.5f)*s,(k+.5f)*s})/s);
        return sum*s*s*s;
    }
    void balance(float target) {
        if(t==0)return;
        float low=.004f,high=.76f;
        for(int i=0;i<10;i++){
            height=(low+high)*.5f;
            if(volume()<target)low=height;
            else high=height;
        }
    }
};
// Light comes from a mullioned shop window, reflected in the polished
// parts of the metal. Analytic soft edges approximate the specular lobe.
float band(float pos,float half,float blur) {return ease(.5f+.5f*(half-abs(pos))/blur);}
V studio(V v,V p,float rough) {
    float b=.012f+rough*rough*.85f;
    V wall=V{.043f,.048f,.06f}*(1+.3f*v.z);
    V bench=mix(V{.079f,.046f,.022f},V{.69f,.62f,.50f},ease((-v.y-.085f)/(b+.38f)));
    float under=sat((p.y-.29f*v.y)*3.2f);
    bench=bench*(.11f+.89f*under);
    V light=mix(bench,wall,ease(.5f+.5f*v.y/(b+.05f)));
    float pane=band(v.y-.52f,.392f,b)*band(v.z-.24f,.59f,b)*ease(-v.x*8);
    float bars=(1-.95f*band(v.y-.58f,.023f,b))*(1-.96f*band(v.z-.24f,.026f,b));
    V window=V{2.9f,3.09f,3.3f}*(pane*bars*(.6f+v.y));
    V ceiling=V{.61f,.67f,.75f}*ease((v.y-.67f)/(b+.378f));
    float north=band(v.x+.375f,.284f,b)*band(v.y-.48f,.39f,b)*ease(-v.z*6);
    V skylight=V{1.66f,1.79f,2.09f}*(north*(1-.86f*band(v.x+.44f,.021f,b)));
    float strip=band(v.z+.55f,.096f,b)*band(v.y-.45f,.39f,b)*ease(v.x*6);
    V reflected=V{1.77f,1.55f,1.34f}*strip;
    float board=band(v.x-.47f,.155f,b)*band(v.y-.36f,.33f,b)*ease(v.z*9);
    V open=light+skylight+window+reflected+ceiling+V{.52f,.55f,.57f}*board;
    return mix(open,V{.48f,.49f,.5f}*(.41f+.55f*sat(.37f-v.x*.58f+v.y*.56f)),sat(rough*1.34f));
}

V normal(const Shape &s,V p){
    const V dx={.0023f,0,0},dy={0,.0023f,0},dz={0,0,.0023f};
    return unit({s.field(p+dx)-s.field(p-dx),s.field(p+dy)-s.field(p-dy),s.field(p+dz)-s.field(p-dz)});
}
float shadow(const Shape &s,V p,V v,float blur){
    float k=1;
    for(float t=.012f;t<1.9f;){
        V q=p+v*t;
        if(q.y>1.52f||abs(q.x)>1.28f||abs(q.z)>1.1f)break;
        float d=s.field(q);
        k=min(k,blur*d/t);
        if(k<.02f) return 0;
        t+=max(.026f,d*.78f);
    }
    return ease(k);
}
float detail(Metal m,V p) {
    if(m==W) {
        float r=sqrtf(p.x*p.x+p.z*p.z);
        return .59f*grain({p.x*4,p.y*188,p.z*4})+.17f*cosf(r*399)*ease(28*(p.y-1.3f))+.43f*grain(p*94);
    }
    if(m==Pb)return .46f*grain({p.x*5,p.y*131+p.x*21,p.z*11})+.54f*grain(p*52);
    if(m==Ga)return grain({p.x*62,p.y*18,p.z*11});
    return .4f*grain(p*30)+.6f*grain(p*103);
}
const V key=unit({-1,1.41f,.54f}),view=unit({0,.52f,1});
V shade(const Shape &s,V p) {
    V n=normal(s,p);
    float wet;
    s.field(p,&wet);
    const V colour[]={{.84f,.89f,.92f},{.201f,.225f,.263f},{1.f,.547f,.085f},{.425f,.45f,.506f}};
    const float roughs[]={.116f,.418f,.204f,.215f};
    V tint=mix(colour[s.metal],s.metal==Au?V{1.f,.52f,.086f}:V{.78f,.81f,.85f},.71f*wet);
    V q=s.local(p);
    float score=wet>=.99f?0:detail(s.metal,q);
    float rough=mix(roughs[s.metal]+score*.1f+grain(q*7)*.075f,.087f,wet);
    if(wet<1){
        float power=(1-wet)*(s.metal==Pb?.084f:s.metal==W?.036f:.044f);
        n=unit(n+V{score,detail(s.metal,q+V{.37f,.19f,.13f}),detail(s.metal,q+V{.21f,.68f,.27f})}*power);
    }
    float incidence=sat(dot(n,view)),fresnel=powf(1-incidence,5);
    V reflected=n*(2*incidence)-view;
    const V origin=p+n*.012f;
    float occlusion=1;
    for(float d:{.04f,.106f,.215f,.4f}){
        float o=sat(s.field(origin+n*d)/d);
        occlusion*=.49f+.51f*o;
    }
    float keyVisible=shadow(s,origin,key,2.7f);
    float visible=.24f+.76f*shadow(s,origin,reflected,4);
    V result=studio(reflected,p,rough)*mix(tint,V{1,1,1},fresnel)*visible;
    result=result+tint*((.021f+.42f*keyVisible*sat(dot(n,key)))*rough);
    result=result*(.18f+.82f*occlusion)*(.31f+.69f*ease(p.y*11));
    if(s.metal==W&&n.y<.05f)result=result*(1-(1-wet)*.68f*ease(.5f+n.x));
    if(s.metal==Ga&&n.y<.2f)result=result*(1-(1-wet)*.47f*ease(.68f+n.x));
    if(s.metal==Pb||s.metal==W)result=result*(1+.46f*score*(1-wet));
    return result;
}

struct Pixel {V colour;float alpha;};
// Evaluate the cast and contact shadows on the bench. Integrate the
// finite size of the key light over this projection separately so it
// stays soft while the material itself has a crisp edge.
vector<float> benchShadow(const Shape &s){
    vector<float> layer(w*h),blurred(w*h),out(w*h);
    for(int light=0;light<2;light++){
        V dir=light?key:V{0,1,0};
        for(int y=0;y<h;y++)for(int x=0;x<w;x++){
            float a=(x+.5f-w*.5f)*2.59f/w,b=(h*.5f-y-.5f)*2.59f/w;
            V p=V{a,.556f+b*view.z,-b*view.y};
            V ground=p-view*(p.y/view.y);
            float amount=0;
            if(abs(ground.z)<1.18f)for(float d=.005f;d<(light?1.98f:.34f);){
                float ds=s.field(ground+dir*d);
                if(ds<.001f) {amount=light?.45f:.69f*ease((.34f-d)/.27f);break;}
                d+=max(.005f,ds*.79f);
            }
            layer[y*w+x]=amount;
        }
        float sigma=light?8.1f:2.6f;
        for(int k:{1,w}){
            int r=ceilf(sigma*3);
            for(int i=0;i<h*w;i++){
                float sum=0,mass=0;
                for(int t=-r;t<=r;t++){
                    float wt=expf(-.5f*square(t/sigma));
                    int q=i+t*k;
                    if(q>=0&&q<w*h&&(k!=1||q/w==i/w))sum+=layer[q]*wt;
                    mass+=wt;
                }
                blurred[i]=sum/mass;
            }
            layer.swap(blurred);
            sigma*=view.y;
        }
        for(int i=0;i<w*h;i++)out[i]=sat(out[i]+layer[i]);
    }
    return out;
}
Pixel trace(const Shape &s,float x,float y,float shadowAlpha) {
    V p={x,.556f+y*view.z,-y*view.y};
    float floor=-p.y/view.y;
    float t=min(1.7f,(1.45f-p.y)/view.y);
    // Rays missing the silhouette still see the contact shadow.
    for(int i=0;i<140&&t>floor;i++){
        V q=p+view*t;
        if(q.z < -1.17f)break;
        float d=s.field(q);
        if(d<.00086f) return {shade(s,q),1};
        t-=max(.00085f,d*(s.metal==Au?.54f:.78f));
    }
    float alpha=shadowAlpha*ease((1.288f-abs(x))/.35f)*ease((1.09f-abs(y))/.099f);
    return {V{.042f,.018f,.009f},alpha};
}
byte srgb(float c){
    if(c>.7f)c=.7f+.3f*(1-expf((.7f-c)/.3f));
    return byte(sat(c<=.0031308f?12.92f*c:1.055f*powf(c,1/2.4f)-.055f)*255+.5f);
}
void render(Metal m,int frame,int aa,const char *dir,float target){
    Shape s(m,float(frame)/(frames-1));
    s.balance(target);
    const auto shadows=benchShadow(s);
    vector<byte> dst;
    dst.reserve(w*h*4);
    for(int y=0;y<h;y++)for(int x=0;x<w;x++){
        V radiance={};float coverage=0;
        for(int j=0;j<aa;j++)for(int i=0;i<aa;i++){
            float u=x+(i+.5f)/aa,v=y+(j+.5f)/aa;
            Pixel px=trace(s,(u-w*.5f)*2.59f/w,(h*.5f-v)*2.59f/w,shadows[y*w+x]);
            radiance=radiance+px.colour*px.alpha;
            coverage+=px.alpha;
        }
        V c=radiance*(1.f/max(.0001f,coverage));
        dst.insert(dst.end(),{srgb(c.x),srgb(c.y),srgb(c.z),byte(coverage/(aa*aa)*255+.5f)});
    }
    char name[1024];snprintf(name,sizeof(name),"%s/%d-%02d.rgba",dir,m,frame);
    FILE *f=fopen(name,"wb");
    if(!f||fwrite(dst.data(),1,dst.size(),f)!=dst.size()) abort();
    fclose(f);
    float volume=s.volume();
    fprintf(stderr,"%d-%02d   volume %.3f / %.3f\n",m,frame,volume,target);
    if(abs(volume/target-1)>.01f)abort();
}
} // namespace

int main(int argc,char **argv){
    if(argc<4)return 1;
    int aa=atoi(argv[2]);
    if(aa<1||aa>5)return 1;
    float initial[4];
    for(int m=0;m<4;m++)initial[m]=Shape(Metal(m),0).volume();
    atomic<int> next{0};
    vector<thread> workers;
    for(int k=0;k<5;k++)workers.emplace_back([&](){
        int i;
        while((i=next++)<4*(argc-3)){
            int m=i%4,frame=atoi(argv[3+i/4]);
            if(frame<0||frame>=frames)abort();
            render(Metal(m),frame,aa,argv[1],initial[m]);
        }
    });
    for(auto &k:workers)k.join();
}
