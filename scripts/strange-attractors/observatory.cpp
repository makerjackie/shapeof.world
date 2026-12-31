// Model, light and photograph an empty rotunda. The moving dust and its shadow
// are separate. +Y looks into the room, +Z points up. No image inputs.
#include "trace.h"
enum { OAK, WALNUT, RAIL, BLACK, BRASS, BURNISHED, CARD, IRON, PLASTER, FLOOR, ROOF };
const V sun=unit({.715,.47,1});
constexpr float spring=3.32f;
V up(float z){return Z*z;}
void arc(float radius,float z,float r,int m,float first=-pi,float end=pi,int count=192){
    for(int i=0;i<count;i++){
        float a=mix(first,end,float(i)/count),b=mix(first,end,float(i+1)/count);
        rod(polar(a)*radius+up(z),polar(b)*radius+up(z),r,m);
    }
}

void gallery(){
    // Chests of plate drawers with horizontal grain, a rebated face, label frames,
    // screwed brass escutcheons and drop pulls. The sides are solid walnut panelling.
    const float stride=tau/24;
    for(int i=-9;i<=9;i++){
        float a=i*stride;
        V y=polar(a),x=polar(a+pi/2);
        Basis flat{x,y,Z},standing{Z,y,-x};
        auto row=[&](float r,float z,float w,float d,float h,int mat,float bevel=.005f){
            box(y*r+up(z),{w,d,h},mat,bevel,flat);
        };
        row(6.83,1.66,1.83,.25,3.34,PLASTER);
        row(6.43,1.43,1.69,.69,2.47,WALNUT);
        row(6.14,.29,1.60,.45,.22,BLACK);
        row(6.08,.41,1.60,.32,.08,OAK);
        row(6.12,2.61,1.625,.40,.115,BLACK,.012);
        row(6.1,2.67,1.61,.49,.05,OAK);
        row(6.16,2.715,1.64,.34,.052,WALNUT);
        row(6.21,3.19,1.72,1.08,.21,WALNUT);
        row(6.25,3.07,1.68,.88,.052,BLACK);
        const int cols=(i%4==2||i%4==-2)?2:3;
        for(int col=0;col<cols;col++)for(int shelf=0;shelf<10;shelf++){
            float d=1.488f/cols, s=(col-(cols-1)*.5f)*d, h=.55+shelf*.208;
            V p=y*(6.037f-randAt(i+col*33,shelf)*.019f)+up(h)+x*s;
            box(p,{d-.012f,.124,.196},WALNUT,.009,flat);
            box(p-y*.063,{d-.048f,.014,.156},OAK,.006,flat);
            p=p-y*.077;
            box(p+up(.027),{.171,.012,.064},BRASS,.004,flat);
            box(p-y*.006+up(.026),{.147,.004,.043},CARD,.002,flat);
            for(int j:{-1,1}){
                V k=p+x*(j*.051)-up(.037);
                rod(k+y*.02,k-y*.026,.014,BURNISHED);
                ball(k-y*.028,.013,BRASS);
            }
            rod(p-x*.047-y*.032-up(.042),p+x*.047-y*.032-up(.042),.009,BURNISHED);
        }
        float b=a+.5f*stride;
        y=polar(b);x=polar(b+pi/2);
        standing={Z,y,-x};
        box(y*6.018+up(1.65),{2.86,.29,.102},BLACK,.01,standing);
        box(y*5.878+up(1.6),{2.37,.04,.061},WALNUT,.008,standing);
        box(y*5.852+up(1.6),{2.18,.018,.024},OAK,.006,standing);
        box(y*6.02+up(2.915),{.24,.45,.23},WALNUT,.013,standing);
        box(y*5.774+up(2.915),{.18,.05,.175},BLACK,.013,standing);
        ball(y*5.74+up(2.915),.038,BRASS);
    }
    for(auto [z,r]:vector<pair<float,float>>{{.427,.018},{2.632,.013},{3.099,.022},{3.32,.054}})arc(z<3?5.874:5.65,z,r,BRASS);
    // Rounded brass nosings on the steps, railing on turned, darkened steel balusters.
    for(auto [r,z]:vector<pair<float,float>>{{4.34,.075},{4.54,.16},{4.74,.245}}){
        for(int i=-75;i<75;i++){
            float angle=i*pi/96;
            V y=polar(angle),x=polar(angle+pi/2);
            box(y*(r+1.26f)+up(z/2),{2.52f,.168f,z},WALNUT,.006,{y,-x,Z});
            box(y*(r+1.26f)+up(z/2),{.38f,2.51f,z-.003f},BLACK,.004,{x,y,Z});
        }
        arc(r,z-.01,.012,BRASS);
    }
    const float R=4.77f;
    for(int i=-13;i<=13;i++){
        float a=(i+.5f)*pi/15;
        V c=polar(a)*R;
        auto turned=[&](float z1,float z2,float r,int m=BRASS){rod(c+up(z1),c+up(z2),r,m,.003f);};
        turned(.239,.279,.096,BLACK);turned(.27,.333,.065);
        turned(.32,.39,.049);turned(.39,1.205,.028,RAIL);
        turned(.38,.412,.041);turned(.47,.49,.036);
        turned(1.06,1.09,.036);turned(1.116,1.18,.044);
        ball(c+up(1.19),.063,BURNISHED);ball(c+up(.69),.042,BRASS);
        if(i%4==2||i%4==-2)ball(c+up(1.253),.032,BRASS);
    }
    arc(R,1.19,.036,BURNISHED,-pi*12.5/15,pi*13.5/15);
    arc(R,.69,.012,BRASS,-pi*12.5/15,pi*13.5/15);
    // The dome rotates on two concentric bearing rings.
    arc(5.92,3.53,.116,IRON);
    arc(5.69,3.38,.033,BURNISHED);
    for (int i=-30;i<30;i++) {
        V y=polar(i*pi/40),x=polar(i*pi/40+pi/2);
        rod(y*5.59+up(3.2),y*5.7+up(3.2),.035,BRASS);
        box(y*6.01+up(3.48),{.155,.56,.38},IRON,.01,{x,y,Z});
    }
}
void planks(){
    // Joints stagger independently. Subfloor and exposed end grain visible through gaps.
    box(-up(.072),{16,16,.064},BLACK);
    const float length=2.38f,width=.201f;
    V x=polar(.67f),y=polar(.67f-pi/2);
    for(int j=-38;j<=38;j++)for(int i=-3;i<=3;i++){
        float l=length*(i+randAt(73,j));
        box(x*l+y*(width*j)-up(.020+randAt(i,j)*.00055),{length-.0041f,width-.0039f,.04f},FLOOR,.0025,{x,y,Z});
    }
}
void ladder(){
    // The old rolling library ladder stands to one side, clear of the subject.
    V y=polar(-1.02),x=polar(-1.02+pi/2),p=y*4.99f+up(.29);
    V w=unit(Z+y*.284f);
    for(float s:{-1.f,1.f}){
        V a=p+x*(s*.286);
        ball(a,.055,BLACK);
        box(a+w*1.39,{2.84,.092,.055},OAK,.012,{w,cross(x,w),x});
        for(auto h:{.058,.205,2.51})rod(a+w*h,a+w*(h+.035),.063,BRASS);
        for(int i=0;i<9;i++)ball(a+w*(.19+.291*i)-y*.043,.012,BURNISHED);
    }
    for(int i=0;i<9;i++)box(p+w*(.19+.291*i),{.54,.119,.039},WALNUT,.008,{x,y,Z});
}
struct Finish {V base;float rough,metal;};
// Grain in the solid, including ring curvature and changing saw direction.
float timber(V coord,float id){
    float u=coord.x+37*id, v=coord.y+id*4.f;
    v+=.017*noise(1.5*u,5*v)+.0019*noise(u*8,v*32);
    float radius=hypotf(v-id*4+.22f*id,coord.z+.092f+id*.08f);
    float band=radius*83+noise(u*1.3,radius*9)*1.62+noise(7*u,v*40)*.16;
    float pores=noise(23*u,v*1240), grain=noise(u*4.9,v*176);
    float fleck=noise(u*345,v*1230);
    float stripe=curve(1-abs(frac(band)-.27f)*6.f);
    return max(.03f,.56f+.66f*id+.32f*(grain-.5f)+.55f*(pores-.5f)
        +.18f*(fleck-.5f)+.35f*(noise(u*2,v*23)-.5f)-.24f*stripe);
}
Finish material(Surface s,V p,V& n){
    V q=s.p;float a=s.variation;
    float spot=noise(p.x*11+p.z*4,p.y*13+p.z*3),scratch=noise(p.x*207+p.z*30,p.y*243+p.z*179);
    switch(s.material){
        case FLOOR:{
            float g=timber(q,a),r=hypotf(p.x,p.y);
            float angle=atan2f(p.x,p.y);
            // Inlaid meridian with long and short divisions and round-headed pins.
            float edge=abs(r-2.926f);
            if(edge<.018f||abs(r-2.784f)<.0055||abs(r-2.61f)<.003f
                ||abs(r-3.013f)<.008||abs(r-3.92f)<.01){
                if(edge<.018f)n=unit(n+V{p.x,p.y,0}*((r-2.926f)*3.8f));
                return {V{.72,.417,.15}*(.43+.58*spot+.39*scratch),.215,.73};
            }
            float tick=angle*180/pi, off=abs(tick-roundf(tick));
            int div=abs(int(roundf(tick)));
            if(r>2.801&&r<2.887&&off<.053&&r>2.886f-(div%15==0?.085:div%5==0?.057:.022))
                return {{.76,.47,.173},.27,.77};
            if(abs(q.x)>1.154f&&sq(abs(q.y)-.060f)+sq(abs(q.x)-1.163f)<.000018)return {{.18,.118,.052},.36,.75};
            float worn=noise(p.x*2.5f,p.y*3);
            n=unit(n+V{.32f,.9f,.2f}*(.042f*(g-.78f)+.018f*(scratch-.5f)));
            return {mix(V{.137,.042,.014},V{.307,.176,.088},worn*.7)*g,.32f+.18f*(scratch-.5f)+worn*.085f-a*.053f,.04};
        }
        case WALNUT: case OAK:{
            float g=timber(q,a);
            return {(s.material==OAK?V{.234,.064,.019}:V{.128,.036,.016})*g,.35f+spot*.16f,.015};
        }
        case BRASS:case BURNISHED:case RAIL:{
            bool polish=s.material==BURNISHED;
            float patina=.33f*noise(p.x*34,p.z*48+p.y*31)+spot*.29f+scratch*.38f;
            n=unit(n+V{scratch-.5f,spot-.5f,patina-.5f}*.065f);
            V colour=mix(V{.262,.112,.043},V{.901,.591,.253},sat((patina-.17f)*1.21f+(polish?.14f:0)));
            return {s.material==RAIL?colour*.59:colour, (polish?.09f:.19f)+patina*.137f,.91};
        }
        case CARD: return {V{.416,.259,.111}*(.18+a*.78),.68f,.0};
        case PLASTER:return {V{.24,.204,.176}*(.63+spot*.28+scratch*.3),.79,.0};
        case IRON:return {V{.09,.082,.069}*(.57+spot*.65),.415,.70};
        case ROOF:return {V{.071,.078,.095}*(.61+.68*a),.55,.52};
        default:return {{.051,.025,.014},.41,.02};
    }
}

// Aperture cut through the dome in the direction of sunlight. Its footprint on
// the boards is also used for the scattering and the moving shadows in the site.
V slotFrame(V p){
    float x=p.x-.715f*p.z+1.04f,y=p.y-.47f*p.z+.07f;
    float u=x*.924f+y*.383f,v=-x*.383f+y*.924f;
    return {u,v,0};
}
float aperture(V p){
    V q=slotFrame(p);
    float bar=min(abs(q.x-1.94f)-.034f,min(abs(q.y+.83f),abs(q.y-.64f))-.025f);
    return min(min(2.51f-fabsf(q.x),1.51f-fabsf(q.y)),bar);
}
float domeHit(Ray r,float radius=6.33f){
    V o=r.o-up(spring);
    float d=dot(o,r.d),q=d*d+sq(radius)-dot(o,o);
    if(q<0)return farAway;
    float t=-d+sqrtf(q);
    if(t<=0||r.o.z+r.d.z*t<spring)return farAway;
    return t;
}
float opening(Ray ray){
    float d=domeHit(ray);
    return d>=farAway?0.f:aperture(ray.o+ray.d*d);
}
V paint(Ray ray,bool bounce=false){
    float ds=domeHit(ray), t=ds;
    int idx=trace(ray,t);
    V p=ray.o+ray.d*t;
    Surface s{};
    if(idx>=0)s=solids[idx].surface(p);
    else{
        if(t>=farAway)return V{.014,.011,.009};
        float slot=aperture(p);
        // The edge of the shutter and two deep louvres are in the path of
        // the eye but run parallel to the incoming sun. Only a strip of sky shows.
        if(slot>.014f){
            V outer=ray.o+ray.d*domeHit(ray,6.64f);
            V q=slotFrame(p),r=slotFrame(outer);
            float clear=aperture(outer);
            for(float v:{-.83f,.64f})if((q.y-v)*(r.y-v)<0)clear=min(clear,-abs(r.y-v));
            if(clear>0){
                float glow=sat(.9f-.101f*p.z+.26f*(p.y-2));
                return mix(V{.143,.157,.175},V{1.51,.926,.405},glow)
                    +V{.61,.30,.097}*expf(-clear*30.f);
            }
            float rib=.5f+.5f*cosf(197*clear);
            float edge=expf(-abs(clear+.016f)*61);
            return V{.023,.021,.019}*(.29f+.77f*rib)+V{.78,.46,.18}*edge;
        }
        V n=unit(up(spring)-p);float lon=atan2f(p.x,p.y)/tau*21,lat=asinf(-n.z)*6.7;
        float u=abs(lon-roundf(lon)),v=abs(lat-roundf(lat));
        bool rib=u<.055||v<.063||slot>-.16;
        float rivet=sq(max(.0f,u-.021f)*16.f)+sq(v*5.f);
        if(rib){
            n=unit(n+V{n.y,-n.x,0}*((u<.055?1.f:0.f)*sinf(lon*41)*.57)+Z*(v<.063?sinf(lat*41)*.43:0));
        }
        s={rib?(rivet<.18f||abs(slot+.004f)<.009f?BRASS:IRON):ROOF,p,n,randAt(int(roundf(lon)),int(roundf(lat)))};
    }
    V n=s.n;
    Finish f=material(s,p,n);
    V albedo=f.base;
    V shadowOrigin=p+n*.00016f;
    // Diffuse sky through the opening, and the colour reflected by the sunlit floor.
    V floorCentre={-1.04,-.23,0};
    V L=unit(floorCentre-p);
    float d=norm(floorCentre-p),lightNear=1.f/(1+d*d*.128f);
    V window={4.1,2.1,8.7};
    V toWindow=unit(window-p);
    float sky=max(dot(n,toWindow),.0f),floorFace=max(0.f,dot(n,L));
    float ao=1;
    if(!bounce){
        float dist=1.3f;
        int id=trace({shadowOrigin,cosineRay(n)},dist);
        if(id!=-1)ao=.13f+.87f*sqrtf(dist/1.3f);
    }
    V fill=V{.007,.006,.008}+V{.064,.087,.164}*(sky*.33+.099);
    fill=fill+V{.89,.427,.147}*((floorFace*.72+.026)*lightNear*lightNear);
    if(p.z>spring)fill=fill*.55;
    if(!bounce&&sky>0){
        V rayDir=cone(toWindow,.145f);
        float limit=norm(window-p);
        if(trace({shadowOrigin,rayDir},limit,true)<0)
            fill=fill+V{.065,.094,.151}*sky*sky;
    }
    float view=sat(-dot(n,ray.d));
    V reflect=ray.d+n*(2*view);
    V F0=mix(white*.035f,albedo,f.metal);
    V F=F0+(white-F0)*(powf(1-view,5)*(1-.67f*f.rough));
    V kd=albedo*(1-f.metal);
    V result=fill*(kd+F*.15f)*ao;
    if(s.material==FLOOR&&f.metal>.5){
        // Fine scuffs along the brass inlay catch only a short arc of light.
        float a=atan2f(p.x,p.y),r=hypotf(p.x,p.y);
        float shine=sq(sq(sat(cosf(a+1.83f))))*curve((aperture(p)+.17f)*4.4f);
        float scratch=.08f+.28f*noise(r*1530,a*428)+.58f*noise(r*726,a*72);
        result=result+F*V{1.21,.96,.68}*(.033f+1.57f*shine*scratch);
    }
    if (s.material==RAIL||s.material==BRASS||s.material==BURNISHED){
        float gleam=powf(sat(dot(n,unit(toWindow-ray.d))),21);
        float shine=powf(sat(dot(n,unit(L-ray.d))),94);
        float flank=.5f+1.35f*curve(abs(p.x)*.33f);
        result=result+F*(V{1,.903,.656}*gleam+V{1.18,.608,.216}*shine)*ao*(lightNear*flank);
    }
    V direct=cone(sun,.014f);
    if(dot(n,direct)>0&&opening({shadowOrigin,direct})>0){
        float limit=10;
        if(trace({shadowOrigin,direct},limit,true)<0){
            float lambert=sat(dot(n,direct));
            float shine=2.f/powf(f.rough,4.f);
            float spec=(shine+2)*.14f*powf(sat(dot(reflect,direct)),shine*.25f);
            result=result+(kd+F*spec)*V{3.1,2.33,1.58}*lambert;
        }
    }
    if(!bounce){
        V out=cone(reflect,2.1*sq(f.rough));
        if(dot(n,out)>0)result=result+F*paint({shadowOrigin,out},true);
    }else{
        float vis=opening({shadowOrigin,reflect})>0?1:0;
        result=result+F*(V{.061,.041,.025}*.36+V{.76,.68,.49}*vis);
    }
    return result;
}
float film(float a){
    a=max(0.f,a);
    return powf(1-expf(-a*1.35f),.47f);
}
int main(int argc,char** argv){
    if(argc<5){fprintf(stderr,"observatory [wide|tall] width samples-per-axis path.ppm\n");return 1;}
    bool tall=strcmp(argv[1],"tall")==0;
    int width=atoi(argv[2]),aa=atoi(argv[3]),height=tall?width*2:width*5/8;
    planks();gallery();ladder();
    fprintf(stderr,"%zu solids, %d x %d, %d spp\n",solids.size(),width,height,aa*aa);
    float lens=tall?1.31f:.758f,cx=tall?.535f:.651f,cy=tall?.54f:.42f;
    render(width,height,aa,argv[4],[&](float u,float v){
        V focus=V{u-cx,lens,(cy-v)*height/width}*(6.2f/lens);
        V lensPoint=circle()*(tall?.022f:.021f);
        V aperturePoint={lensPoint.x,0,lensPoint.y};
        V o=V{0,-6.2f,tall?2.01f:1.71f}+aperturePoint;
        V dir=unit(focus-aperturePoint);
        V lit=paint({o,dir})*(.96f-.37f*sq(1-dir.y));
        return V{film(lit.x),film(lit.y),film(lit.z)}+V{.011,.008,.007};
    });
}
