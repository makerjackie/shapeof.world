// Offline cosine-hemisphere visibility. Each ray distinguishes permanent
// occlusion (including the bench) from wood which moves away above or below.
#include "rays.h"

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
