// Offline renderer for the defocused hall. Thin lens, extended sources, soft
// shadows and one glossy reflection. All units are metres. See hall.py.
#include <algorithm>
#include <atomic>
#include <cmath>
#include <fstream>
#include <iostream>
#include <string>
#include <thread>
#include <vector>

using namespace std;
struct V {
    float x, y, z;
    V operator*(float b) const {return {x*b,y*b,z*b};}
    V operator*(V b) const {return {x*b.x,y*b.y,z*b.z};}
    V operator+(V b) const {return {x+b.x,y+b.y,z+b.z};}
    V operator-(V b) const {return {x-b.x,y-b.y,z-b.z};}
    float at(int n) const {return n==0 ? x : n==1 ? y : z;}
    V inverse() const {return {1/x,1/y,1/z};}
};
istream& operator>>(istream& f, V& v) {return f>>v.x>>v.y>>v.z;}
float dot(V a,V b) {return a.x*b.x+a.y*b.y+a.z*b.z;}
V unit(V a) {return a*(1/sqrtf(max(1e-20f,dot(a,a))));}
V cross(V a,V b) {return {a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x};}
V lesser(V a,V b) {return {min(a.x,b.x),min(a.y,b.y),min(a.z,b.z)};}
V maxvec(V a,V b) {return {max(a.x,b.x),max(a.y,b.y),max(a.z,b.z)};}
float sat(float a) {return clamp(a,0.f,1.f);}
struct Ray { V p,d,inv; Ray(V p,V d):p(p),d(d),inv(d.inverse()){} };
struct Box {
    V lo{1e6,1e6,1e6}, hi{-1e6,-1e6,-1e6};
    void take(V p) {lo=lesser(lo,p); hi=maxvec(hi,p);}
    bool hit(const Ray& r,float dist) const {
        V a=(lo-r.p)*r.inv, b=(hi-r.p)*r.inv, n=lesser(a,b), f=maxvec(a,b);
        return max(max(n.x,n.y),max(n.z,0.f)) <= min(min(f.x,f.y),min(f.z,dist));
    }
};
struct Triangle {
    V a,u,v,centre; int mat;
    Triangle(V a,V b,V c,int m):a(a),u(b-a),v(c-a),centre((a+b+c)*(1.f/3)),mat(m){}
    bool hit(const Ray& r,float& dist) const {
        V e=cross(r.d,v), b=r.p-a;
        float id=1/dot(u,e),s=dot(b,e)*id;
        if(s<0 || s>1) return false;
        V g=cross(b,u);
        float t=dot(r.d,g)*id,w=dot(v,g)*id;
        if(t>=0 && s+t<=1 && w>.00007f && w<dist) {dist=w;return true;}
        return false;
    }
};
struct Node {Box box; int start,end,low=-1,high=-1,axis;};
struct Material { V colour; float alloy,rough,glow; V fibre; };
struct Light { V p,colour; float power,size; };
vector<Triangle> tris;
vector<Node> tree;
vector<Material> materials;
vector<Light> lights;
bool foundry=false;

int build(int l,int r) {
    int i=tree.size();
    tree.push_back(Node{Box{},l,r});
    Box b;
    for(int k=l;k<r;k++) {
        auto& t=tris[k];
        b.take(t.a); b.take(t.a+t.u); b.take(t.a+t.v);
    }
    tree[i].box=b;
    if(r-l<=6) return i;
    V dim=b.hi-b.lo;
    int ax=dim.x>dim.y ? 0 : 1;
    if(dim.at(ax)<dim.z) ax=2;
    int m=(l+r)/2;
    nth_element(tris.begin()+l,tris.begin()+m,tris.begin()+r,[ax](const Triangle& a,const Triangle& b){
        return a.centre.at(ax)<b.centre.at(ax);
    });
    tree[i].axis=ax; tree[i].low=build(l,m); tree[i].high=build(m,r);
    return i;
}
int first(int i,const Ray& ray,float& dist,bool shadow){
    const auto& n=tree[i];
    if(!n.box.hit(ray,dist))return -1;
    int id=-1;
    if(n.low>=0){
        bool fwd=ray.d.at(n.axis)>0;
        id=first(fwd?n.low:n.high,ray,dist,shadow);
        if(shadow && id!=-1) return id;
        int j=first(fwd?n.high:n.low,ray,dist,shadow);
        return j==-1?id:j;
    }
    for(int k=n.start;k<n.end;k++) {
        if(shadow && materials[tris[k].mat].glow>0) continue;
        if(tris[k].hit(ray,dist)){
            id=k;
            if(shadow) break;
        }
    }
    return id;
}

thread_local unsigned seed=1;
float rnd(){
    seed^=seed<<13; seed^=seed>>17; seed^=seed<<5;
    return (seed>>8)*(1.f/16777216);
}
V disk(){
    float a=6.2831853f*rnd(), r=sqrtf(rnd());
    return {cosf(a)*r,0,sinf(a)*r};
}
V ball(){
    float a=6.2831853f*rnd(), z=2*rnd()-1,r=sqrtf(1-z*z);
    return {cosf(a)*r,sinf(a)*r,z};
}
V illuminate(const Ray& ray,bool reflect) {
    float dist=60;
    int k=first(0,ray,dist,false);
    if(k<0) return {.005f,.002f,.001f};
    const auto& t=tris[k];
    auto& m=materials[t.mat];
    if(m.glow>0)return m.colour*(m.glow * (m.glow<1 ? .13f+1.1f*powf(sat(1-((ray.p.z+dist*ray.d.z)-.87f)*.55f),2) : 1));
    V p=ray.p+ray.d*dist,n=unit(cross(t.u,t.v));
    if(dot(n,ray.d)>0)n=n*(-1);
    V pigment=m.colour;
    if(m.fibre.x>0){
        V f=p*m.fibre;
        float line=f.x+f.y+f.z+.026f*sinf(p.y*12+7*p.x+19*p.z);
        float grain=.56f+.18f*sinf(8*line+sinf(line*4.2f))+.09f*sinf(line*43)+.055f*sinf(line*87);
        pigment=pigment*grain;
        n=unit(n+V{.009f,.023f,.005f}*sinf(line*19));
    }
    float rough=m.rough*m.rough, a2=rough*rough;
    V colour=pigment*V{.079f,.070f,.082f}*(.55f+.45f*n.z);
    if(foundry) colour=colour*.086f;
    V metal=pigment*m.alloy+V{.045f,.04f,.032f}*(1-m.alloy);
    for(auto& l:lights) {
        V delta=l.p-p+ball()*l.size;
        if(dot(delta,n)<0) continue;
        float dd=dot(delta,delta);
        float power=l.power/(dd*39.4784f);
        if(power<.009f) continue;
        V dir=unit(delta);
        float nl=dot(dir,n), d=1;
        if(first(0,Ray(p+n*.00017f,delta),d,true)!=-1)continue;
        V h=unit(dir-ray.d);
        float nh=sat(dot(n,h)), dn=nh*nh*(a2-1)+1;
        float lh=sat(dot(h,dir)),nv=sat(-dot(ray.d,n));
        float fres=powf(1-lh,5);
        V specular=metal*(1-fres)+V{1,1,1}*fres;
        float s=a2/(dn*dn*4*(nv*(1-rough*.5f)+rough*.5f)*(nl*(1-rough*.5f)+rough*.5f));
        colour=colour+(pigment*(1-m.alloy)+specular*s)*l.colour*(power*nl);
    }
    if(reflect && (m.alloy>.1 || n.z>.9)){
        V spec=unit(ray.d-n*(2*dot(ray.d,n))+ball()*(rough*.48f));
        float fr=.055f+.35f*powf(1-sat(-dot(ray.d,n)),5);
        if(dot(spec,n)>0) colour=colour+illuminate(Ray(p+n*.0002f,spec),false)*(metal+V{fr,fr,fr})*.43f;
    }
    return colour;
}

int main(int argc,char** argv) {
    char kind;
    while(cin>>kind) {
        if(kind=='m') {
            Material m;
            cin>>m.colour>>m.alloy>>m.rough>>m.glow>>m.fibre;
            materials.push_back(m);
        } else if(kind=='l') {
            Light l;
            cin>>l.p>>l.colour>>l.power>>l.size;
            lights.push_back(l);
        } else if(kind=='q') {
            V a,b,c,d;
            cin>>a>>b>>c>>d;
            tris.emplace_back(a,b,c,materials.size()-1);
            tris.emplace_back(a,c,d,materials.size()-1);
        }
    }
    build(0,tris.size());
    bool draft=argc>=2 && string(argv[1])=="draft";
    foundry=argc>=3 && string(argv[2])=="foundry";
    int w=draft?800:1600, h=w*5/8, count=draft?5:28;
    vector<V> pixels(w*h);
    atomic<int> row(0);
    cerr<<tris.size()<<" triangles, "<<lights.size()<<" lights, "<<count<<" spp\n";
    auto work=[&]() {
        int y;
        while((y=row.fetch_add(1))<h) {
            seed=1+(y+11)*27111;
            for(int x=0;x<w;x++){
                V col{};
                for(int i=0;i<count;i++) {
                    V d={(x+rnd()-w*.5f)*1.2f/w,1,.068f+(h*.5f-y-rnd())*1.2f/w};
                    d={.971f*d.x-.24f,.971f+.24f*d.x,d.z};
                    V lens=disk()*.0060f;
                    V eye={1.47f,-4,1.69f};
                    if(foundry){
                        eye={0,-3.4f,1.64f};
                        d={(x+rnd()-w*.5f)*1.31f/w,1,-.092f+(h*.5f-y-rnd())*1.31f/w};
                        lens=lens*2.6f;
                    }
                    V c=illuminate(Ray(eye+lens,unit(d*(foundry?3.4f:1.13f)-lens)),true);
                    col=col+lesser(c,V{21,9,3.2});
                }
                pixels[y*w+x]=col*(1.f/count);
            }
            if(y%100==0) cerr<<y<<"/"<<h<<endl;
        }
    };
    vector<thread> workers;
    for(int i=0;i<4;i++)workers.emplace_back(work);
    for(auto& t:workers)t.join();
    ofstream img(foundry?"foundry.ppm":"hall.ppm",ios::binary);
    img<<"P6\n"<<w<<" "<<h<<"\n255\n";
    // Filter at a fraction of the circle of confusion, before tone mapping.
    for(int pass=0;pass<3;pass++)for(int step:{1,w}){
        vector<V> filtered=pixels;
        int r=draft || foundry?1:2;
        for(int j=0;j<w*h;j++){
            V sum{};
            for(int k=-r;k<=r;k++)sum=sum+pixels[step==1 ? j-j%w+clamp(j%w+k,0,w-1) : clamp(j/w+k,0,h-1)*w+j%w];
            filtered[j]=sum*(1.f/(2*r+1));
        }
        pixels.swap(filtered);
    }
    auto out=[&](float c){
        c=max(0.f,c);
        img.put((unsigned char)(255*powf(c/(1+c),.47f)));
    };
    for(int y=0;y<h;y++)for(int x=0;x<w;x++) {
        float dx=float(x)/w-.61f,dy=float(y)/h-.48f;
        V base=pixels[x+w*y], bloom{};
        // Soft lens scatter around the wicks.
        for(int i=0;i<384;i++){
            V q=disk()*(w*.080f*rnd());
            V c=pixels[clamp(int(x+q.x),0,w-1)+w*clamp(int(y+q.z),0,h-1)];
            bloom=bloom+maxvec(c-V{.31f,.3f,.26f},V{});
        }
        bloom=bloom*V{1,.56f,.35f};
        V c=(base+bloom*(.36f/384.f))*max(.14f,1.0f-1.77f*(dx*dx+dy*dy));
        out(c.x);out(c.y);out(c.z);
    }
}

