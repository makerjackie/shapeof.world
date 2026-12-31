// Small offline renderer for the empty observatory and the instrument. Units are metres.
// Build with -O3 -std=c++17. Rays are in world space, normals and grain in object space.
#pragma once
#include <algorithm>
#include <array>
#include <atomic>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstring>
#include <thread>
#include <vector>

using namespace std;
constexpr float pi = 3.141592654f, tau = 2*pi, farAway = 1e5f;
struct V {
    float x=0, y=0, z=0;
    V operator+(V b) const {return {x+b.x,y+b.y,z+b.z};}
    V operator-(V b) const {return {x-b.x,y-b.y,z-b.z};}
    V operator-() const {return {-x,-y,-z};}
    V operator*(V b) const {return {x*b.x,y*b.y,z*b.z};}
    V operator*(float w) const {return {x*w,y*w,z*w};}
    V operator/(float w) const {return *this*(1.f/w);}
    float operator[](int a) const {return a==0?x:a==1?y:z;}
};
constexpr V X{1,0,0},Y{0,1,0},Z{0,0,1},white{1,1,1};
V abs(V a){return {fabsf(a.x),fabsf(a.y),fabsf(a.z)};}
V max(V a,V b){return {max(a.x,b.x),max(a.y,b.y),max(a.z,b.z)};}
V min(V a,V b){return {min(a.x,b.x),min(a.y,b.y),min(a.z,b.z)};}
float low(V a){return min(a.x,min(a.y,a.z));}
float high(V a){return max(a.x,max(a.y,a.z));}
float norm(V a){return sqrtf(a.x*a.x+a.y*a.y+a.z*a.z);}
float dot(V a,V b){return a.x*b.x+a.y*b.y+a.z*b.z;}
V cross(V a,V b){return {a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x};}
V unit(V a){return a/max(1e-10f,norm(a));}
float sat(float x){return clamp(x,0.f,1.f);}
template<typename T>T mix(T a,T b,float t){return a*(1-t)+b*t;}
float curve(float t){t=sat(t);return t*t*(3-2*t);}
float sq(float a){return a*a;}
float frac(float a){return a-floorf(a);}
V polar(float a){return {sinf(a),cosf(a),0};}
uint32_t hashInt(uint32_t x){
    x^=x>>16; x*=0x7feb352du; x^=x>>15; x*=0x846ca68bu; return x^(x>>16);
}
float randAt(int x,int y){return hashInt(x*823u+y*173813u)*(1.f/4294967296.f);}
float noise(float x,float y){
    int i=int(floorf(x)),j=int(floorf(y));
    float u=curve(x-i),v=curve(y-j);
    return mix(mix(randAt(i,j),randAt(i+1,j),u),mix(randAt(i,j+1),randAt(i+1,j+1),u),v);
}
thread_local uint32_t seed=64;
float random01(){seed=seed*1664525u+1013904223u;return (seed>>8)*(1.f/16777216.f);}
V circle(){return polar(tau*random01())*sqrtf(random01());}
V tangent(V n){return unit(cross(fabsf(n.x)>.85?Y:X,n));}
V cone(V n,float width){
    V u=tangent(n),v=cross(n,u),d=circle();
    return unit(n+(u*d.x+v*d.y)*width);
}
V cosineRay(V n) {
    V u=tangent(n),v=cross(n,u),d=circle();
    return u*d.x+v*d.y+n*sqrtf(max(0.f,1-dot(d,d)));
}

struct Ray{V o,d;};
struct Basis{
    V u=X,v=Y,w=Z;
    V to(V a) const {return u*a.x+v*a.y+w*a.z;}
    V from(V a) const {return {dot(u,a),dot(v,a),dot(w,a)};}
};
struct Surface {int material; V p,n; float variation;};
struct Bounds {
    V lo=white*farAway,hi=-white*farAway;
    void include(V p){lo=min(lo,p);hi=max(hi,p);}
    bool test(Ray r,V inv,float limit) const {
        V a=(lo-r.o)*inv,b=(hi-r.o)*inv;
        return high(min(a,b))<=limit&&low(max(a,b))>=max(0.f,high(min(a,b)));
    }
};
enum Shape {Block,Post,Orb};
struct Solid {
    Shape type;
    int material;
    Basis frame;
    V centre,half;
    float bevel,variation;
    Bounds bounds;
    float hit(Ray r,float t) const{
        V o=frame.from(r.o-centre),d=frame.from(r.d);
        if(type==Block){
            V inv={1/d.x,1/d.y,1/d.z},a=(-half-o)*inv,b=(half-o)*inv;
            float h=high(min(a,b));
            return h>0&&h<t&&h<=low(max(a,b))?h:t;
        }
        float a=1,b=dot(o,d);
        if(type==Post){
            float cap=(copysignf(half.z,o.z)-o.z)/d.z;
            if(cap>0&&cap<t&&fabsf(o.z)>half.z&&sq(o.x+cap*d.x)+sq(o.y+cap*d.y)<=sq(half.x))return cap;
            a=d.x*d.x+d.y*d.y;b=o.x*d.x+o.y*d.y;
        }
        if(b>=0)return t;
        // Distance to the axis, computed as a cross product to keep millimetre rivets round.
        float q=type==Post?sq(half.x)*a-sq(o.x*d.y-o.y*d.x):sq(half.x)-dot(cross(o,d),cross(o,d));
        if(q<0)return t;
        float h=(-b-sqrtf(q))/a;
        return h>0&&h<t&&(type!=Post||fabsf(o.z+h*d.z)<=half.z)?h:t;
    }
    Surface surface(V pos) const {
        V p=frame.from(pos-centre),n=p;
        if(type==Block){
            V gap=abs(p)-half;
            V edge=max(gap+white*max(bevel,.00001f),V{});
            n={copysignf(edge.x,p.x),copysignf(edge.y,p.y),copysignf(edge.z,p.z)};
        }else if(type==Post){
            float r=hypotf(p.x,p.y);
            n=unit(V{p.x,p.y,0})*max(0.f,r-half.x+bevel)+Z*copysignf(max(0.f,fabsf(p.z)-half.z+bevel),p.z);
        }
        return {material,p,frame.to(unit(n)),variation};
    }
};
struct Node { Bounds box;int begin,end,l=-1,r=-1; };
vector<Solid> solids;
vector<Node> tree;
void add(Shape type,V c,V h,int m,Basis f,float b){
    V r=abs(f.u)*h.x+abs(f.v)*h.y+abs(f.w)*h.z;
    solids.push_back({type,m,f,c,h,b,random01(),{c-r,c+r}});
}
void box(V c,V size,int m,float b=.002f,Basis f={}){
    add(Block,c,size*.5f,m,f,b);
}
void ball(V c,float radius,int m){add(Orb,c,white*radius,m,{},0);}
void rod(V a,V b,float radius,int m,float bevel=.001f){
    V w=unit(b-a),u=tangent(w);
    add(Post,(a+b)*.5f,{radius,radius,norm(b-a)*.5f},m,{u,cross(w,u),w},bevel);
}
int build(int begin,int end){
    Bounds b,centres;
    for(int i=begin;i<end;i++){
        b.include(solids[i].bounds.lo);b.include(solids[i].bounds.hi);
        centres.include(solids[i].centre);
    }
    int k=int(tree.size());
    tree.push_back({b,begin,end});
    if(end-begin>4){
        V span=centres.hi-centres.lo;
        int a=span.x>max(span.y,span.z)?0:span.y>span.z?1:2,h=(begin+end)/2;
        nth_element(solids.begin()+begin,solids.begin()+h,solids.begin()+end,[a](const Solid& l,const Solid& r){return l.centre[a]<r.centre[a];});
        int left=build(begin,h),right=build(h,end);
        tree[k].l=left;tree[k].r=right;
    }
    return k;
}
int trace(Ray ray,float& t,bool any=false){
    if(tree.empty())return -1;
    V inv={1/ray.d.x,1/ray.d.y,1/ray.d.z};
    int pile[64]={},count=1,idx=-1;
    while(count){
        const auto& n=tree[pile[--count]];
        if(!n.box.test(ray,inv,t))continue;
        if(n.l>=0){
            pile[count++]=n.l;pile[count++]=n.r;
        }else for(int i=n.begin;i<n.end;i++){
            float d=solids[i].hit(ray,t);
            if(d<t){idx=i;t=d;if(any)return idx;}
        }
    }
    return idx;
}

// Stratified film and independent lens samples. Identical seeds across thread counts.
template<typename T>void render(int width,int height,int side,const char* path,T sample,bool alpha=false){
    if(!solids.empty())build(0,int(solids.size()));
    int channels=alpha?4:3;
    vector<unsigned char> pixels(width*height*channels);
    atomic<int> line{0};
    auto scan=[&](){
        for(int y;(y=line++)<height;){
            for(int x=0;x<width;x++){
                V v{};
                int count=0;
                seed=hashInt(15451u+x+width*y);
                for(int i=0;i<side;i++)for(int j=0;j<side;j++){
                    V colour=sample((x+(i+random01())/side)/width,(y+(j+random01())/side)/height);
                    if(alpha&&colour.x<0)continue;
                    v=v+colour; count++;
                }
                v=v/float(max(1,count));
                int i=channels*(x+y*width);
                for(int k=0;k<3;k++)pixels[i+k]=int(255*sat(v[k])+random01());
                if(alpha)pixels[i+3]=int(255.f*count/(side*side)+.5f);
            }
        }
    };
    vector<thread> running;
    for(int i=0;i<clamp(int(thread::hardware_concurrency())-2,1,6);i++)running.emplace_back(scan);
    for(auto& t:running)t.join();
    auto fp=fopen(path,"wb");
    if(!fp){perror(path);exit(1);}
    if(alpha)fprintf(fp,"P7\nWIDTH %d\nHEIGHT %d\nDEPTH 4\nMAXVAL 255\nTUPLTYPE RGB_ALPHA\nENDHDR\n",width,height);
    else fprintf(fp,"P6\n%d %d\n255\n",width,height);
    fwrite(pixels.data(),1,pixels.size(),fp);fclose(fp);
}
