// Permanent ambient occlusion of all eight sides, computed once. Keep
// open surfaces two-sided: the observer passes below and above the eaves.
#include "rays.h"
constexpr int directions=64;
array<V,directions> hemi;
float light(V p,V n) {
    V u=n.cross(abs(n.y)<.95?V{0,1,0}:V{1,0,0}).unit(),v=n.cross(u);
    float occ=0;
    for(V d:hemi) {
        d=u*d.x+v*d.y+n*d.z;
        float r=3400;
        Ray ray{p+n*3.f,d,{1/(d.x+1e-12f),1/(d.y+1e-12f),1/(d.z+1e-12f)},0,{r,0},r};
        ray.cast(0);
        float o=1.f-ray.hit.d/r;
        occ+=o*o;
    }
    return 1.f-occ/directions;
}
int main(){
    FILE *file=fopen("court.bin","rb");
    int nt=0,nv=0;
    if(!file||fread(&nt,4,1,file)!=1||fread(&nv,4,1,file)!=1)return 1;
    for(int i=0;i<nt;i++){
        V a[3];
        if(fread(a,sizeof(V),3,file)!=3)return 2;
        faces.push_back({a[0],a[1]-a[0],a[2]-a[0],(a[0]+a[1]+a[2])*(1.f/3),0});
    }
    vector<V> query(nv*2);
    if(fread(query.data(),2*sizeof(V),nv,file)!=size_t(nv))return 3;
    fclose(file);
    divide(0,nt);
    for(int i=0;i<directions;i++){
        float t=(i+.5f)/directions,b=i*2.39996323f+.125f;
        hemi[i]={cosf(b)*sqrtf(t),sinf(b)*sqrtf(t),sqrtf(1-t)};
    }
    vector<unsigned char> values(nv);
    vector<thread> workers;
    const int threads=clamp((int)thread::hardware_concurrency()/2,2,6);
    for(int k=0;k<threads;k++)workers.emplace_back([&,k,threads]{
        for(int i=k;i<nv;i+=threads){
            const V p=query[2*i],n=query[2*i+1];
            float a=max(light(p,n),light(p,n*(-1)));
            values[i]=int(.5+255*clamp(a,0.f,1.f));
        }
    });
    for(auto &worker:workers)worker.join();
    file=fopen("shade.bin","wb");
    if(!file)return 4;
    fwrite(values.data(),1,nv,file);
    fclose(file);
}
