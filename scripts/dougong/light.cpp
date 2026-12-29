// Offline cosine-hemisphere visibility. Each ray distinguishes permanent
// occlusion (including the bench) from wood which moves away above or below.
#include <algorithm>
#include <array>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <thread>
#include <vector>
using namespace std;

struct V {
    float x,y,z;
    float operator[](int i)const { return i==0?x:(i==1?y:z); }
    V operator+(V b)const {return {x+b.x,y+b.y,z+b.z};}
    V operator-(V b)const {return {x-b.x,y-b.y,z-b.z};}
    V operator*(float s)const {return {x*s,y*s,z*s};}
    float dot(V b)const {return x*b.x+y*b.y+z*b.z;}
    V cross(V b)const {return {y*b.z-z*b.y,z*b.x-x*b.z,x*b.y-y*b.x};}
    V unit()const {return *this*(1/sqrtf(dot(*this)));}
};
V lo(V a,V b){return {min(a.x,b.x),min(a.y,b.y),min(a.z,b.z)};}
V hi(V a,V b){return {max(a.x,b.x),max(a.y,b.y),max(a.z,b.z)};}
struct Corner { V p,n; float u,v,layer; };
struct Hit { float d; int layer; };
struct Tri { V p,s,t,mid; int layer; };
vector<Tri> faces;
struct Node {
    V a,b;
    int start,end,l=-1,r=-1;
    unsigned layers=0;
};
vector<Node> tree;
// Split on the longest axis. Track the layers in each subtree so a ray
// can find a same-layer surface behind an occluder which moves away.
int divide(int start,int end){
    int i=int(tree.size());
    Node node{{1e6f,1e6f,1e6f},{-1e6f,-1e6f,-1e6f},start,end};
    tree.push_back(node);
    for(int j=start;j<end;j++){
        const auto &t=faces[j];
        node.a=lo(node.a,lo(t.p,lo(t.p+t.s,t.p+t.t)));
        node.b=hi(node.b,hi(t.p,hi(t.p+t.s,t.p+t.t)));
        node.layers|=1u<<t.layer;
    }
    if(end-start>6){
        V range=node.b-node.a;
        int dim=range.x>range.y?0:1;
        if(range.z>range[dim])dim=2;
        int mid=(start+end)/2;
        nth_element(faces.begin()+start,faces.begin()+mid,faces.begin()+end,
          [dim](const Tri &a,const Tri &b){return a.mid[dim]<b.mid[dim];});
        node.l=divide(start,mid);
        node.r=divide(mid,end);
    }
    tree[i]=node;
    return i;
}
constexpr float farD=1420;
struct Ray {
    V o,d,inv;
    int layer;
    Hit hit;
    float same;
    void cast(int i){
        const Node &n=tree[i];
        float far=(n.layers&(1u<<layer))?same:hit.d;
        V u=n.a-o,v=n.b-o;
        V a={u.x*inv.x,u.y*inv.y,u.z*inv.z},b={v.x*inv.x,v.y*inv.y,v.z*inv.z};
        V nearT=lo(a,b),farT=hi(a,b);
        if(max(max(nearT.x,nearT.y),max(0.f,nearT.z))>min(min(farT.x,farT.y),min(far,farT.z)))return;
        if(n.l>=0) {cast(n.l);cast(n.r);return;}
        for(int j=n.start;j<n.end;j++){
            const auto &t=faces[j];
            const V h=d.cross(t.t),s=o-t.p;
            const float det=t.s.dot(h);
            if(fabsf(det)<1e-8f)continue;
            const float u=s.dot(h)/det;
            if(u<0||u>1)continue;
            const V q=s.cross(t.s);
            const float v=d.dot(q)/det;
            if(v<0||v+u>1)continue;
            const float depth=t.t.dot(q)/det;
            if(depth<=0.035f)continue;
            if(depth<hit.d)hit={depth,t.layer};
            if(t.layer==layer)same=min(same,depth);
        }
    }
};
struct Sample { V p,n; int layer; float dist=1e8f; };
int w,h;
vector<Sample> mapData;
vector<V> light;
float sat(float f){ return clamp(f,0.f,1.f); }
// Rasterize UVs at texel centres. Fill the atlas gutter using the
// nearest triangle edge, with its actual normal and 3-D position.
void triangle(const Corner *v){
    V o[3];
    for(int i=0;i<3;i++) o[i]={v[i].u*w/65535-.5f,v[i].v*h/65535-.5f,0};
    V ab=o[1]-o[0],ac=o[2]-o[0],a=lo(o[0],lo(o[1],o[2])),b=hi(o[0],hi(o[1],o[2]));
    float det=ab.cross(ac).z;
    if(fabsf(det)<1e-7f)return;
    for(int j=max(0,(int)ceilf(a.y-1.85f));j<=min(h-1,(int)floorf(b.y+1.85f));j++)
    for(int i=max(0,(int)ceilf(a.x-1.85f));i<=min(w-1,(int)floorf(b.x+1.85f));i++){
        auto &out=mapData[j*w+i];
        if(out.dist==0)continue;
        V p={(float)i,(float)j,0};
        float x=(p-o[0]).cross(ac).z/det,y=ab.cross(p-o[0]).z/det;
        float bary[]={1-x-y,x,y};
        if(x>=0&&y>=0&&x+y<=1)out.dist=0;
        else {
            bool found=false;
            for(int k=0;k<3;k++){
                int next=(k+1)%3;
                V s=o[next]-o[k];
                float t=sat(s.dot(p-o[k])/max(1e-12f,s.dot(s)));
                V diff=p-(o[k]+s*t);
                float dd=diff.dot(diff);
                if(dd<out.dist){
                    out.dist=dd;found=true;
                    bary[k]=1-t;bary[next]=t;bary[(k+2)%3]=0;
                }
            }
            if(!found)continue;
        }
        out.p=out.n={0,0,0};
        for(int k=0;k<3;k++) {
            out.p=out.p+v[k].p*bary[k];
            out.n=out.n+v[k].n*bary[k];
        }
        out.n=out.n.unit();
        out.layer=int(v[0].layer);
    }
}
constexpr int samplesPerPoint=128;
array<V,samplesPerPoint> hemi;
float dark(float d){
    const float t=sat(1-d/farD);
    return t*t*t;
}
V visibility(const Sample &s){
    V n=s.n,u=n.cross(abs(n.y)<.95?V{0,1,0}:V{1,0,0}).unit(),v=n.cross(u);
    V result={0,0,0},o=s.p+n*.12f;
    for(const V &local:hemi) {
        V d=u*local.x+v*local.y+n*local.z;
        const float table=d.y<0?min(farD,-o.y/d.y):farD;
        Ray ray{o,d,{1/(d.x+1e-12f),1/(d.y+1e-12f),1/(d.z+1e-12f)},s.layer,{table,s.layer},table};
        ray.cast(0);
        const float always=dark(ray.same),closed=dark(ray.hit.d);
        result=result+V{1-(ray.hit.layer>s.layer?always:closed),1-closed,1-(ray.hit.layer<s.layer?always:closed)};
    }
    return result*(1.f/samplesPerPoint);
}
int main(int argc,char**args) {
    if(argc!=4)return 1;
    w=atoi(args[1]);h=atoi(args[2]);
    if(w<=0||h<=0||atoi(args[3])<=0)return 1;
    mapData.resize(w*h);light.resize(w*h);
    FILE *file=fopen("dg-light.bin","rb");
    for(int i=0;i<atoi(args[3]);i++){
        Corner t[3];
        if(!file||fread(t,sizeof(Corner),3,file)!=3)return 1;
        triangle(t);
        faces.push_back({t[0].p,t[1].p-t[0].p,t[2].p-t[0].p,(t[0].p+t[1].p+t[2].p)*(1.f/3),int(t[0].layer)});
    }
    fclose(file);divide(0,int(faces.size()));
    for(int i=0;i<samplesPerPoint;i++){
        float a=(i+.5f)/samplesPerPoint,b=i*2.39996323f+.125f;
        hemi[i]={cosf(b)*sqrtf(a),sinf(b)*sqrtf(a),sqrtf(1-a)};
    }
    vector<thread> workers;
    const int threads=clamp((int)thread::hardware_concurrency()/2,2,6);
    for(int k=0;k<threads;k++)workers.emplace_back([k,threads]{
        for(int i=k;i<w*h;i+=threads) if(mapData[i].dist<1e6f)light[i]=visibility(mapData[i]);
    });
    for(auto &worker:workers)worker.join();
    file=fopen("dg-light.ppm","wb");
    if(!file)return 1;
    fprintf(file,"P6\n%d %d\n255\n",w,h);
    for(int i=0;i<w*h;i++){
        V c=mapData[i].dist<1e6f?light[i]:V{.82,.82,.82};
        for(int j=0;j<3;j++)fputc(int(.5f+255*sat(c[j])),file);
    }
    fclose(file);
}
