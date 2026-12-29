// North-facing joiner's room, metres. One BVH per depth plate, with
// common lights and shadows. Only the primary ray isolates its own plate.
#include "rays.h"

constexpr float pi = 3.14159265f;
thread_local unsigned seed = 6122;
float randf(float a=0, float b=1) {
    seed ^= seed << 13; seed ^= seed >> 17; seed ^= seed << 5;
    return a + (seed >> 8) * (1.f / 16777216.f) * (b - a);
}

enum Finish { lime, oak, timber, iron, steel, jar, stock, sky=stock+6, leaves };
const V colour[] = {
    {.395,.40,.402}, {.204,.132,.083}, {.066,.044,.033},
    {.174,.185,.193}, {.57,.56,.53}, {.119,.156,.157},
    {.36,.223,.121}, {.49,.36,.224}, {.262,.163,.11},
    {.53,.417,.301}, {.23,.149,.083}, {.175,.116,.083},
    {.79,.911,1.}, {.33,.445,.429}, {.19,.266,.241}, {.587,.69,.724}
};
int plank() { return stock + int(randf(0,6)); }
struct Transform {
    V pos;
    float yaw,roll,pitch;
    V operator()(V p)const {
        float a = p.y*cosf(pitch) - p.z*sinf(pitch);
        float b = p.y*sinf(pitch) + p.z*cosf(pitch);
        float c = p.x*cosf(roll) + b*sinf(roll);
        return pos + V{c*cosf(yaw)-a*sinf(yaw),c*sinf(yaw)+a*cosf(yaw),b*cosf(roll)-p.x*sinf(roll)};
    }
};
void tri(V a, V b, V c, int mat) {
    faces.push_back({a,b-a,c-a,(a+b+c)*(1.f/3),mat});
}
void box(float x,float y,float z,float w,float d,float h,int mat,
         float yaw=0, float roll=0, float pitch=0) {
    Transform place{{x,y,z},yaw,roll,pitch};
    V p[8];
    for(int i=0;i<8;++i)
        p[i]=place({(i&1?.5f:-.5f)*w,(i&2?.5f:-.5f)*d,(i&4?.5f:-.5f)*h});
    for(int k:{1,2,4}) for(int i:{0,k}) {
        int a=k==4?1:k*2, b=7-k-a;
        tri(p[i],p[i+a],p[i+a+b],mat);
        tri(p[i],p[i+a+b],p[i+b],mat);
    }
}
void turn(V pos, vector<pair<float,float>> profile,int mat,float scale=1) {
    for(int i=0;i<20;++i) {
        auto at=[&](int k,int j) {
            auto [h,r]=profile[j];
            return pos+V{r*cosf(pi*k/10),r*sinf(pi*k/10),h}*scale;
        };
        for(int j=1;j<int(profile.size());++j) {
            tri(at(i,j-1),at(i+1,j-1),at(i+1,j),mat);
            tri(at(i,j-1),at(i+1,j),at(i,j),mat);
        }
    }
}

void window() {
    box(0,0,-.13,13,11,.26,oak);
    box(0,0,4.76,13,11,.24,timber);
    box(-3.1,4,2.4,7.78,.27,4.8,lime);
    box(4.77,4,2.4,1.54,.27,4.8,lime);
    box(2.4,4,.55,3.24,.27,1.1,lime);
    box(2.4,4,4.45,3.24,.27,.71,lime);
    box(-4.1,0,2.1,.21,9,4.8,lime);
    box(2.42,4.99,2.5,6,.05,5,sky);
    for(int i=0;i<435;++i) {
        float x=randf(.68,5), z=1.755+.39*sinf(3*x)+randf(-.61,.64);
        box(x,randf(4.52,4.932),z,randf(.07,.31),.026,randf(.066,.265),
            leaves+int(randf(0,3)),0,randf(-.93,.93));
    }
    for(float x:{.81f,2.14f,3.51f}) {
        box(x,3.86,2.68,.161,.22,3.35,timber);
        box(x,3.733,2.68,.192,.033,3.35,oak);
    }
    for(float x:{1.45f,2.845f,4.f}) box(x,3.89,2.66,.076,.073,3.26,oak);
    for(float z:{1.33f,2.46f,3.33f}) box(2.45,3.832,z,3.1,.132,.105,oak);
    box(2.45,3.78,1.107,3.57,.511,.118,oak);
    box(-.29,3.74,3.488,8.7,.235,.302,timber);
    box(-1.75,3.81,.762,5,.12,.561,timber);
    // Staggered piles on cantilevered shelves.
    for(int j=0;j<3;++j) {
        float z=1.187+j*.721;
        box(-2.73,3.49,z,2.85,.64,.097,timber);
        for(int i=0;i<7;++i) {
            float x=-3.71+.34*i,h=z+.0485;
            int n=1+int(randf(0,5));
            for(int k=0;k<n;++k) {
                float t=randf(.044,.108);
                box(x+randf(-.05,.05),3.459+randf(-.106,.125),h+t/2,
                    randf(.17,.332),.515,t,plank(),randf(-.12,.12));
                h+=t;
            }
        }
        for(float x:{-3.3f,-1.711f}) box(x,3.651,z-.207,.088,.501,.071,oak,0,0,.7);
    }
    for(int i=0;i<3;++i) box(-1.37+.195*i,3.18,1.006,.136,.072,1.993,plank(),-.127,.129);
}

void rack() {
    for(float x:{-2.86f,-.483f,2.68f}) {
        for(float y:{2.22f,2.83f}) box(x,y,.461,.132,.12,.922,timber);
        box(x,2.52,.31,.061,.65,.1,oak);
    }
    box(0,2.52,.969,6.2,.905,.115,oak);
    box(0,2.235,.866,6.14,.084,.132,timber);
    for(int i=0;i<3;++i) {
        box(1.72+randf(-.054,.05),2.57,1.089+i*.127,1.34+randf(-.23,.14),
            .48,.126,plank(),-.182+randf(-.054,.041));
    }
    for(float u:{.73f,1.f}) {
        float x=u<1?1.94:1.59;
        turn({x,2.64f,1.406f},{{0,.12},{.02,.139},{.15,.208},{.284,.221},
             {.337,.179},{.36,.116},{.41,.129},{.43,.11},{.387,.08},{.2,.08}},jar,u);
        for(int i=0;i<7;++i) {
            box(x,2.64+randf(-.085,.085),1.406+u*.53,.027,.021,
                u*randf(.429,.967),plank(),0,randf(-.41,.37),randf(-.26,.21));
        }
    }

    // Chisels with turned handles, ferrules and honed edges.
    for(float x:{-1.54f,.46f}) box(x,2.922,1.615,.088,.1,1.188,timber);
    for(float z:{1.892f,2.21f}) box(-.53,2.857,z,2.3,.075,.124,oak);
    box(-.53,2.73,1.89,2.35,.05,.053,oak);
    for(int i=0;i<14;++i) {
        float x=-1.423+.115*i+.047*(i/4),h=randf(.219,.361);
        turn({x,2.787f,1.906f},{{0,.021},{.032,.029},{h*.42f,.035},{h*.831f,.047},
            {h,.043},{h+.013f,.027},{h+.013f,0}},plank());
        turn({x,2.787f,1.879f},{{0,.025},{.04,.026}},iron);
        float d=randf(.229,.376), w=randf(.019,.066);
        box(x,2.787,1.886-d*.5,w,.014,d,iron);
        box(x,2.787,1.895-d,w,.019,.018,steel);
    }
}

void bench() {
    for(float x:{-1.865f,-.563f}) for(int s:{-1,1})
        box(x,.47+s*.222,.531,.082,.092,1.106,timber,-.081,0,-s*.22);
    for(int i=0;i<4;++i)
        box(-1.436+randf(-.1,.068),.462,1.116+i*.087,1.87+randf(-.11,.173),
            .434-.023*i,.087,plank(),-.094+randf(-.045,.016));
    for(float x:{-1.465f,-.858f}) {
        // Planes with an inclined iron, wedge, grip and cross-handle.
        box(x,.424,1.481,.467,.085,.121,oak);
        box(x-.02,.424,1.604,.041,.069,.243,iron,0,-.52);
        box(x-.069,.424,1.605,.04,.058,.165,plank(),0,-.46);
        box(x-.081,.423,1.708,.038,.07,.017,steel,0,-.52);
        turn({x+.162f,.424f,1.536f},{{0,.019},{.035,.026},{.064,.029},{.086,.017}},timber);
        box(x+.069,.422,1.502,.038,.219,.035,timber);
    }
}

int roots[3];
struct Path {
    V o,d,inv;
    int face=-1;
    float distance=100;
    Path(V p, V v) : o(p), d(v), inv{1/v.x,1/v.y,1/v.z} {}
    void all(){ for(int i:roots) cast(i); }
    void cast(int i){
        const auto &n=tree[i];
        V u=n.a-o,v=n.b-o;
        V a={u.x*inv.x,u.y*inv.y,u.z*inv.z},b={v.x*inv.x,v.y*inv.y,v.z*inv.z};
        V nearT=lo(a,b),farT=hi(a,b);
        if(max(max(nearT.x,nearT.y),max(0.f,nearT.z))>min(min(farT.x,farT.y),min(distance,farT.z)))return;
        if(n.l>=0) {cast(n.l);cast(n.r);return;}
        for(int j=n.start;j<n.end;j++){
            const auto &t=faces[j];
            const V h=d.cross(t.t),s=o-t.p;
            const float det=t.s.dot(h);
            if(fabsf(det)<1e-10f)continue;
            const float u=s.dot(h)/det;
            if(u<0||u>1)continue;
            const V q=s.cross(t.s);
            const float v=d.dot(q)/det;
            if(v<0||v+u>1)continue;
            const float depth=t.t.dot(q)/det;
            if(depth>.00014f && depth<distance){ distance=depth; face=j; }
        }
    }
};
V product(V a,V b) { return {a.x*b.x,a.y*b.y,a.z*b.z}; }
V diffuse(V n) {
    float h=randf(-1,1),a=randf(0,2*pi),r=sqrtf(1-h*h);
    return (n+V{r*cosf(a),r*sinf(a),h}).unit();
}
V illuminate(const Path &ray, int depth=0) {
    if(ray.face<0)return V{.088,.124,.179};
    const auto &tri=faces[ray.face];
    V c=colour[tri.layer];
    if(tri.layer>=sky)return c*(tri.layer==sky?1.87f:1.26f);
    V n=tri.s.cross(tri.t).unit();
    if(n.dot(ray.d)>0)n=n*(-1);
    V p=ray.o+ray.d*ray.distance+n*.00017f;
    V light={.017,.021,.028};
    const V reflect=ray.d-n*(2*n.dot(ray.d));
    // Integrate two adjoining sections of the high north window.
    for(int side=0;side<2;++side) {
        V target=side?V{3.76f,randf(-2.81,3.449),randf(1.53,4.45)}:
                      V{randf(.85,3.95),4.31f,randf(1.17,4.12)};
        V d=target-p;
        float r2=d.dot(d);
        d=d.unit();
        float projected=max(0.f,n.dot(d))*max(0.f,side?d.x:d.y);
        if(projected<=0)continue;
        Path shadow(p,d);
        shadow.distance=sqrtf(r2);
        shadow.all();
        if(shadow.face>=0)continue;
        float spec=tri.layer==jar?.66f:(tri.layer==steel||tri.layer==iron)?1.8f:.043f;
        float brdf=1+spec*powf(max(0.f,reflect.dot(d)),21)*9;
        light=light+V{.691,.85,1}*(projected*brdf*(side?17.24f:10.f)/r2);
    }
    if(depth<2) {
        Path bounce(p,diffuse(n));
        bounce.all();
        light=light+illuminate(bounce,depth+1)*.75f;
    }
    return product(c,light);
}

constexpr int width=1152,height=744;
unsigned char rgba[3][height][width][4];
unsigned char film(float x) {
    x=max(0.f, x*1.09f);
    return uint8_t(min(255.f, 255*powf(x/(.78f+x),.47f)));
}
void render(int worker,int n) {
    // The finite pupil defocuses the three plates by different amounts.
    // A ray through any point on the pupil hits the same point at 2.81 m.
    for(int l=0;l<3;++l)for(int j=worker;j<height;j+=n) {
        seed=9701+j+l*204521;
        for(int i=0;i<width;i++) {
            V total={}; int hits=0;
            const int samples=12;
            for(int k=0;k<samples;++k) {
                float a=randf(0,2*pi),r=.055f*sqrtf(randf());
                V offset={r*cosf(a),0,r*sinf(a)};
                float x=(i+.5f-.5f*width)*.9f/width;
                V focus={.9888f*x-.1494f,.9888f+.1494f*x,(.5f*height-j-.5f)*.9f/width};
                Path ray(V{.5,-3.6,1.407}+offset,(focus*2.81f-offset).unit());
                ray.cast(roots[l]);
                if(ray.face<0&&l)continue;
                total=total+illuminate(ray);
                hits++;
            }
            auto pixel=rgba[l][j][i];
            if(!hits)continue;
            for(int c=0;c<3;c++)pixel[c]=film(total[c]/hits);
            pixel[3]=(255*hits+samples/2)/samples;
        }
    }
}
int main(){
    int i=0;
    for(auto build:{window,rack,bench}) {
        int start=faces.size();
        build();
        roots[i++]=divide(start,faces.size());
    }
    vector<thread> workers;
    for(int n=0;n<5;++n)workers.emplace_back(render,n,5);
    for(auto &t:workers)t.join();
    fwrite(rgba,sizeof(rgba),1,stdout);
}

