// The empty hangar, in metres. Offline, linear radiance, no photography.
// Run build.mjs from this directory. The playable parts and floor are in Three.js.
#include <algorithm>
#include <atomic>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <thread>
#include <vector>
using namespace std;
constexpr float pi = 3.14159265359f;
struct V {
    float x, y, z;
    float operator[](int i) const {return i == 0 ? x : i == 1 ? y : z;}
    V operator+(V v) const {return {x+v.x,y+v.y,z+v.z};}
    V operator-(V v) const {return {x-v.x,y-v.y,z-v.z};}
    V operator*(float s) const {return {x*s,y*s,z*s};}
    V operator*(V v) const {return {x*v.x,y*v.y,z*v.z};}
    V inv() const {return {1/x,1/y,1/z};}
    float dot(V v) const {return x*v.x+y*v.y+z*v.z;}
    float length() const {return sqrtf(dot(*this));}
    V unit() const {return *this*(1/length());}
    V cross(V v) const {return {y*v.z-z*v.y,z*v.x-x*v.z,x*v.y-y*v.x};}
    V absolute() const {return {fabsf(x),fabsf(y),fabsf(z)};}
};
V low(V a,V b){return {min(a.x,b.x),min(a.y,b.y),min(a.z,b.z)};}
V high(V a,V b){return {max(a.x,b.x),max(a.y,b.y),max(a.z,b.z)};}
const V X{1,0,0},Y{0,1,0},Z{0,0,1},W{1,1,1},B{0,0,0};
const V probe{2,2.27f,0},sun=V{-.84f,.345f,.94f}.unit();
const V skyLight{1.42f,1.91f,2.6f},sunLight{3.25f,2.05f,1.03f};
float sat(float n) {return min(1.f,max(0.f,n));}
thread_local uint32_t seed;
float rnd(){
    seed^=seed<<13;seed^=seed>>17;seed^=seed<<5;
    return float(seed>>8)*(1.f/16777216);
}
V sphere(){
    float z=2*rnd()-1, r=sqrtf(1-z*z), a=2*pi*rnd();
    return {r*cosf(a),r*sinf(a),z};
}
struct Ray {
    V o,d,inv;
    Ray(V a,V b):o(a),d(b),inv(b.inv()){}
};
struct Box {
    V c,r,refl,emit;
    V u,v,w;
    bool aligned;
    V bound() const {return u.absolute()*r.x+v.absolute()*r.y+w.absolute()*r.z;}
    V local(V p) const {return {u.dot(p),v.dot(p),w.dot(p)};}
};
vector<Box> boxes;
void box(V at,V size,V refl,V emit=B) {
    boxes.push_back({at,size*.5f,refl,emit,X,Y,Z,true});
}
void beam(V a,V b,float thick,V color,float width=0) {
    V u=(b-a).unit(), v=u.cross(fabsf(u.z)<.99f?Z:X).unit();
    boxes.push_back({(a+b)*.5f,V{(b-a).length(),thick,width?width:thick}*.5f,color,B,u,v,u.cross(v),false});
}
struct Node {
    V lo,hi;
    int first,count,right;
};
vector<Node> nodes;
int build(int start, int n) {
    int index=nodes.size();V a=W*1e6f,b=W*(-1e6f);
    for (int i=start;i<start+n;i++){
        auto &q=boxes[i];V e=q.bound();
        a=low(a,q.c-e);b=high(b,q.c+e);
    }
    nodes.push_back({a,b,start,n,0});
    if(n>4){
        V len=b-a;
        int axis=len.x>len.y?0:1;
        if(len.z>len[axis])axis=2;
        nth_element(boxes.begin()+start,boxes.begin()+start+n/2,boxes.begin()+start+n,[axis](const Box& l,const Box& r){return l.c[axis]<r.c[axis];});
        build(start,n/2);
        int r=build(start+n/2,n-n/2);
        nodes[index].right=r;
    }
    return index;
}
struct Hit {
    float t=1e5f;
    V normal{};
    const Box* object=nullptr;
};
bool bounds(V o,V inv,V lo,V hi,float limit,float& nearT,V& enter){
    V a=(lo-o)*inv, b=(hi-o)*inv;
    enter=low(a,b);V far=high(a,b);
    nearT=max(max(enter.x,enter.y),enter.z);
    return nearT<limit && min(min(far.x,far.y),far.z)>max(.0001f,nearT);
}
bool trace(const Ray& ray,Hit& hit,bool shadow=false){
    int stack[64]={0}, sp=1;
    while(sp>0){
        int i=stack[--sp];const Node& node=nodes[i];
        float t;V e;
        if(!bounds(ray.o,ray.inv,node.lo,node.hi,hit.t,t,e)) continue;
        if(node.right){
            stack[sp++]=node.right;stack[sp++]=i+1;
            continue;
        }
        for(int j=node.first;j<node.first+node.count;j++){
            const Box& q=boxes[j];V p=ray.o-q.c;
            if (!bounds(q.aligned?p:q.local(p),q.aligned?ray.inv:q.local(ray.d).inv(),B-q.r,q.r,hit.t,t,e) || t<.0001f)continue;
            if(shadow)return true;
            hit.t=t;hit.object=&q;
            V n=t==e.x?q.u:t==e.y?q.v:q.w;
            hit.normal=n.dot(ray.d)>0?B-n:n;
        }
    }
    return hit.object!=nullptr;
}
const V iron{.085f,.094f,.099f}, black{.028f,.026f,.024f},gray{.28f,.295f,.295f};
const V cream{.56f,.535f,.48f}, gold{.59f,.267f,.018f}, red{.26f,.037f,.013f};
const V tungsten{13,7,3.1f};
void highbay(float x,float z){
    box({x,10.6f,z},{.025f,2.65f,.025f},iron);
    box({x,9.35f,z},{.38f,.18f,.38f},iron);
    box({x,9.24f,z},{.34f,.08f,.34f},B,tungsten*.72f);
}
void wall(V origin,V along,V in,int bays,int opening,int window){
    auto add=[=](float h,float y,float d,float w,float l,float b,V a,V e=B){
        box(origin+along*h+Y*y+in*d,along.absolute()*w+Y*l+in.absolute()*b,a,e);
    };
    for(int k=0;k<bays;k++){
        float x=4.f*k;
        if (k>=opening) continue;
        bool glass=k>=window;
        float bottom=glass?4.92f:13;
        V panel=gray*(.72f+.21f*rnd());
        add(x+2,bottom*.5f,0,4,bottom,.14f,panel);
        for(int j=0;j<20;j++)
            add(x+.095f+j*.2f,bottom*.5f,.084f,.039f,bottom,.043f,panel*1.1f);
        add(x+2,.9f,.10f,4,1.8f,.12f,iron);
        add(x+2,1.8f,.16f,4,.04f,.025f,gray);
        add(x+2,.15f,.16f,4,.3f,.13f,black);
        if(glass){
            add(x+2,10.99f,0,4,4.02f,.15f,panel);
            for(int j=0;j<5;j++){
                add(x+2,5.f+j,0,4,.082f,.17f,iron);
                if(j<4)add(x+1.f*j,7.f,0,.07f,4,.18f,iron);
            }
            add(x+2,4.89f,.18f,4,.12f,.42f,gray);
            // The opposite wall has old wired glass. The door and roof
            // openings provide most of the natural light.
            if(in.x<0 || in.z>.5f || (in.z<-.5f && k<5)){
                float transmission=in.x<0?.066f:in.z>0?.115f:.28f;
                if(k%3==0)transmission*=.29f;
                for(int j=0;j<4;j++)for(int g=0;g<4;g++){
                    float tint=.51f+.63f*rnd();
                    add(x+g+.5f,5.5f+j,-.12f,1,1,.04f,iron,
                        V{.83f,.99f,1.20f}*(transmission*tint*(1.31f-.14f*j)));
                }
            }
        }
        // I beams, with flanges and a concrete base.
        for(float f:{.18f,.64f})add(x,6.5f,f,.33f,13,.05f,iron);
        add(x,6.5f,.41f,.085f,13,.44f,iron);
        add(x,.46f,.44f,.46f,.92f,.74f,gray);
        for(int j=0;j<4;j++)add(x-.19f+.38f*(j&1),.46f,.14f+.59f*(j>>1),.051f,.98f,.05f,iron);
        if(k%3==1){
            beam(origin+along*x+Y*.75f+in*.24f,origin+along*(x+4)+Y*4.84f+in*.24f,.052f,iron);
            beam(origin+along*x+Y*4.84f+in*.26f,origin+along*(x+4)+Y*.75f+in*.26f,.052f,iron);
        }
        for(int j=0;j<3;j++)add(x+2,4.25f+.135f*j,.32f,4,.066f,.066f,j==1?red:iron);
        if(k%3==2) {
            // Workshop service door.
            add(x+2.2f,1.35f,.34f,1.48f,2.7f,.14f,black);
            add(x+2.2f,1.32f,.424f,1.21f,2.56f,.045f,iron);
            add(x+2.2f,1.97f,.455f,.78f,.65f,.03f,gray,W*(.045f+rnd()*.11f));
            add(x+2.65f,1.24f,.48f,.22f,.044f,.07f,cream);
            add(x+2.2f,2.85f,.40f,.38f,.12f,.18f,iron, V{.10f,.42f,.22f});
        }
        if(k%3==0) {
            for(int j=0;j<5;j++){
                float at=x+.5f+j*.59f;
                float height=.76f+rnd()*1.32f;
                add(at,height/2,.78f,.56f,height,.76f,panel*.55f);
                add(at,height*.74f,1.17f,.19f,.031f,.04f,cream);
            }
            for(int j=0;j<2;j++)add(x+.42f+j*.13f,3.16f,.2f,.042f,3.61f,.044f,iron);
            add(x+1.7f,3.6f,.24f,1.84f,.18f,.18f,iron);
            add(x+1.7f,3.5f,.24f,1.7f,.047f,.16f,cream,tungsten*.24f);
        }
    }
    if(opening<bays) {
        float left=opening*4.f,w=(bays-opening)*4.f;
        add(left,5.5f,.5f,.64f,11,1.4f,iron);
        add(left+w*.5f,11.86f,0,w,2.35f,1,iron);
        for(int i=0;i<4;i++) {
            add(left-.55f*i,5.26f,.74f+.061f*i,.17f,10.52f,.12f,black);
            add(left-.55f*i,5.26f,.81f+.061f*i,.044f,10.52f,.05f,gray);
        }
        // Pieces of the sliding door stacked beside the opening.
        add(left-2.46f,5.22f,.72f,4.81f,10.44f,.075f,iron);
        for(int j=0;j<=10;j++)add(left-2.46f,.4f+j,.84f,4.82f,.065f,.12f,black);
        for(int j=0;j<6;j++)add(left+.84f,.41f+j*.32f,.7f,.16f,.32f,.2f,j%2?black:gold);
        add(left-4.8f,5.23f,.92f,.23f,10.46f,.23f,black);
    }
}
void shelving(V o,V right,V front,int bays){
    auto add=[=](float s,float y,float z,float w,float h,float d,V c){
        box(o+right*s+Y*y+front*z,right.absolute()*w+Y*h+front.absolute()*d,c);
    };
    for(int i=0;i<=bays;i++){
        float x=i*2.38f;
        for(int j=0;j<2;j++)add(x,1.69f,j*.99f,.075f,3.38f,.075f,iron*.7f);
        if(i==bays)continue;
        for(int j=0;j<4;j++){
            float y=.19f+j*1.02f;
            add(x+1.19f,y,.5f,2.37f,.093f,1.08f,j%2?gold*.36f:iron);
            float w=.1f;
            while(w<1.62f && rnd()<.93f){
                float h=.2f+rnd()*.62f,l=.22f+rnd()*.57f;
                add(x+w+l*.5f,y+.046f+h*.5f,.50f,l,h,.76f,(rnd()>.5f?iron:V{.32f,.24f,.155f})*(.2f+rnd()));
                if(rnd()>.55f)add(x+w+l*.5f,y+.15f,.89f,l*.28f,.063f,.03f,cream);
                w+=l+.07f;
            }
        }
    }
}
void shop(){
    seed=10937;
    // Well behind the engine, a partly open sliding door on the apron side.
    wall({22,0,-16},Z,X*-1,8,4,1);
    wall({-18,0,-16},X,Z,10,10,1);
    wall({-18,0,16},Z*-1,X,8,8,1);
    // The near door lets in oblique morning sun from the right.
    wall({22,0,16},X*-1,Z*-1,10,7,1);
    shelving({20.74f,0,-13.5f},Z,X*-1,3);
    shelving({-10,0,-14.8f},X,Z,2);
    shelving({9.6f,0,-14.8f},X,Z,4);
    shelving({-16.72f,0,-5.7f},Z,X,3);
    for(float x:{-15.f,0.f,15.f}) for(float z:{-12.f,12.f}){
        for(int i=0;i<9;i++){
            float y=.15f+rnd()*.71f;
            box({x+rnd()*3,y,z+rnd()*1.12f},{.55f,y*2,.54f},rnd()>.43f?iron:gray*.6f);
        }
    }
    // Columns, tracks and overhead travelling bridge.
    for(float z:{-14.8f,14.8f}){
        box({2,9.76f,z},{40,.55f,.63f},iron);
        box({2,10.12f,z},{40,.17f,.21f},black);
    }
    for(float x:{13.15f,14.7f}){
        box({x,10.57f,0},{.32f,.82f,30.4f},gold*.68f);
        for(float y:{10.18f,10.96f})box({x,y,0},{.57f,.061f,30.56f},iron);
    }
    box({14,10.73f,-9},{3,.8f,2.78f},iron);
    for(int j=0;j<3;j++)box({14,8.4f,-8.5f-j*.35f},{.04f,4,.04f},black);
    box({14,6.4f,-8.85f},{.34f,.43f,.92f},gold);
    // Steel Warren trusses. Distant clerestory light leaks through two rows of skylights.
    for(int i=0;i<=10;i++){
        float x=-18.f+4*i;
        for(float y:{11.12f,12.8f})box({x,y,0},{.19f,.24f,32},iron);
        for(int j=0;j<16;j++){
            float z=-16.f+2*j;
            beam({x,j%2?12.8f:11.12f,z},{x,j%2?11.12f:12.8f,z+2},.092f,iron);
        }
        if(i<10){
            for(int j=0;j<16;j++){
                float z=-15.f+2*j;
                if(j!=3&&j!=11)box({x+2,13.1f,z},{4,.22f,2},gray*.72f);
                box({x+2,12.93f,z-1},{4,.21f,.14f},iron);
            }
        }
        if(i%2) for(float z:{-11.f,-4.f,4.f,11.f}) highbay(x,z);
    }
    // Distant airport buildings, pole lights and runway.
    for(int i=0;i<73;i++){
        float x=rnd()*260-130, z=rnd()*260-130;
        if(max(fabsf(x),fabsf(z))<62) continue;
        float h=1.f+rnd()*5.f;
        box({x,h/2,z},{4+rnd()*18,h,6+rnd()*10},gray);
        if(rnd()<.27f){
            box({x,6,z},{.25f,12,.23f},iron);
            box({x,12,z},{.67f,.37f,.37f},cream,tungsten);
        }
    }
    for(int i=0;i<29;i++)box({52,.12f,-72+i*5.f},{.16f,.24f,.16f},B,tungsten);
    box({0,-.18f,0},{540,.36f,540},V{.255f,.245f,.22f});
    build(0,int(boxes.size()));
}
V sky(V d){
    float h=expf(-max(d.y,0.f)*5.6f);
    V s=skyLight*(1-h)+V{6.35f,4.37f,2.62f}*h;
    float m=1-sat(d.dot(sun));
    return s+V{10,5,1.4f}*expf(-m*12);
}
// Diffuse transport with separate sampling of the sun and sky. Blackbody
// practical lights are visible but not sampled as secondary light sources.
V sampleRay(Ray ray) {
    V color{},weight=W;
    for(int bounce=0;bounce<4;bounce++){
        Hit h;
        if(!trace(ray,h)) return color+weight*sky(ray.d);
        V p=ray.o+ray.d*h.t+h.normal*.001f;
        const auto &m=*h.object;
        if(!bounce){
            float outside=sat((max(fabsf(p.x-2),fabsf(p.z))-21)*.011f);
            float mist=1-expf(-.0024f*h.t-.9f*outside);
            color=color+V{.32f,.345f,.395f}*mist;
            weight=weight*(1-mist);
            if(p.y<.003f && fabsf(p.x-2)<20&&fabsf(p.z)<16)weight=weight*.72f;
            color=color+weight*m.emit;
        }
        weight=weight*m.refl;
        V s=sun+sphere()*.007f;
        float lambert=h.normal.dot(s);
        if(lambert>0){
            Hit test;
            if(!trace({p,s},test,true))color=color+weight*sunLight*lambert;
        }
        if(bounce==3 || weight.x+weight.y+weight.z<.004f)break;
        ray=Ray(p,(h.normal+sphere()).unit());
    }
    return color;
}
int main(int argc,char**args){
    if(argc<4)return 1;
    shop();
    int width=atoi(args[1]),height=width/2,spp=atoi(args[2]);
    fprintf(stderr,"Hangar %d boxes, %d x %d, %d samples\n",int(boxes.size()),width,height,spp);
    vector<unsigned char> data(size_t(width)*height*3);
    atomic<int> line{0};
    auto pass=[&](){
        int j;
        while((j=line++)<height)for(int i=0;i<width;i++){
            seed=((unsigned)(i+j*width)+73)*753621713u;
            V rgb{};
            for(int k=0;k<spp;k++){
                float theta=((i+rnd())/width-.5f)*(2*pi),lat=(.5f-(j+rnd())/height)*pi;
                V v{cosf(lat)*cosf(theta),sinf(lat),cosf(lat)*sinf(theta)};
                rgb=rgb+sampleRay({probe,v});
            }
            for(int c=0;c<3;c++) data[3*(j*width+i)+c]=(unsigned char)(sat(log2f(1+16*rgb[c]/spp)/8)*255+.5f);
        }
    };
    vector<thread> threads;
    for(int i=0;i<4;i++)threads.emplace_back(pass);
    for(auto&t:threads)t.join();
    FILE* f=fopen(args[3],"wb");
    if(!f)return 2;
    fwrite(data.data(),1,data.size(),f);fclose(f);
}
