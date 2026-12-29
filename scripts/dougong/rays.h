#pragma once

// Bounding hierarchy used by both visibility bakes, in survey millimetres.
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
