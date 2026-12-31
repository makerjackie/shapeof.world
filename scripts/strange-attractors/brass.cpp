// The instrument on the wall. Turned brass, knurled edges and engraved divisions.
// The index marks are live, so the window reflection stays put as the shaft turns.
#include "trace.h"
enum {NUT, INLAY, LIP, BEZEL, SHAFT, FACE, RIM, DARK, SCREW, ENGRAVING};
const V light=unit({.86f,-.64f,1});
void knob(float x,float r,int count){
    V p=X*x;
    auto lathe=[&](float lo,float hi,float span,int mat,float edge){
        rod(p+Z*(lo*r),p+Z*(hi*r),span*r,mat,edge*r);
    };
    lathe(-.02,.054,1.41,LIP,.024);
    lathe(.052,.093,1.38,INLAY,.017);
    lathe(.088,.137,1.33,BEZEL,.024);
    lathe(.125,.155,1.235,DARK,.024);
    lathe(.155,.166,1.205,INLAY,.008);
    lathe(.166,.178,1.181,BEZEL,.007);
    lathe(.176,.215,1.09,LIP,.018);
    lathe(.21,.25,1.04,DARK,.019);
    lathe(.242,.53,.941,SHAFT,.021);
    // Interrupted fluting on the knurled grip.
    for(int i=0;i<100;i++){
        V q=p+polar(i*tau/100)*(.946*r);
        rod(q+Z*(.28*r),q+Z*(.501*r),.026*r,RIM,.006f*r);
    }
    lathe(.513,.581,.966,RIM,.026);
    lathe(.578,.599,.905,LIP,.019);
    lathe(.595,.622,.877,INLAY,.016);
    lathe(.62,.654,.837,FACE,.026);
    lathe(.65,.661,.632,RIM,.006);
    lathe(.658,.688,.605,FACE,.013);
    for(int i=0;i<count*4+1;i++){
        float a=(1.f-float(i)/(count*2))*2.30f;
        V y=polar(a),xx=polar(a+pi/2);
        bool major=i%4==0;
        box(p-y*(1.277f*r)+Z*(.138f*r),{(major?.042f:.017f)*r,(major?.083f:.046f)*r,.003f},ENGRAVING,.00024f,{xx,y,Z});
    }
}
V shade(Ray ray, bool post=false) {
    float t=farAway;
    int k=trace(ray,t);
    if(k<0)return post?V{-1,-1,-1}:V{.04,.022,.013};
    V p=ray.o+ray.d*t;
    auto s=solids[k].surface(p);
    V n=s.n;
    float wear=noise(p.x*93,p.y*73), b=noise(p.x*652,p.y*644);
    float age=.6*wear+.4*b;
    V base;
    float gloss=.21,spec=.0;
    if(s.material==NUT){
        float y=p.y+.003f*noise(p.x*14,p.y*60)+.002f*noise(p.x*6,p.y*41);
        float rings=noise(p.x*6.f,y*405)+.43f*noise(p.x*19,y*1210);
        float knot=sin(12*p.x+28*p.y+2*wear)*.07f;
        base=V{.117,.034,.011}*(.18+.76*rings+.20*b+knot);
        gloss=.32;spec=.048;
        n=unit(n+Y*(.024f*rings-.012f));
    }else if(s.material==DARK || s.material==BEZEL || s.material==LIP){
        base=s.material==BEZEL?V{.028,.019,.012}:V{.009,.007,.005};
        gloss=.23;spec=s.material==LIP?.27:.063;
    }else{
        float r=hypotf(s.p.x,s.p.y);
        float cut=sin(7300*r+wear*1.8f)*.015f;
        bool brushed=s.material==FACE;
        V radial=post?Z:unit(V{p.x-solids[k].centre.x,p.y,0});
        n=unit(n+radial*(cut+.011f*b+(brushed?.154f:.0f))+V{b-.54f,wear-.54f,0}*.029f);
        spec=brushed?.68:.91;
        gloss=brushed?.22:.135;
        base=mix(V{.139,.058,.021},V{.614,.342,.094},age)*(brushed?1:.68);
        if(s.material==ENGRAVING)base={.63,.42,.17};
        if(s.material==SCREW){
            V d=p-solids[k].centre;
            if(fabsf(d.y-d.x*(s.variation*1.6f-.8f))<.00067)return {.049,.027,.013};
        }
    }
    V o=p+n*.00006f;
    float limit=.078;
    float ao=trace({o,cosineRay(n)},limit)<0?1:.11f+limit/.09f;
    V dir=cone(light,.17f);
    limit=.50;
    float direct=trace({o,dir},limit,true)<0?max(0.f,dot(n,dir)):0.f;
    V colour=base*(V{.192,.173,.148}*ao+V{.96,.827,.624}*direct);
    V reflected=cone(ray.d-n*(2.f*dot(n,ray.d)),gloss);
    limit=.12;
    if(trace({o,reflected},limit,true)<0){
        V panel=reflected;
        float key=panel.x>.04&&panel.x<.72&&panel.y<.08&&panel.y>-.37&&abs(panel.x-.41)>.016?1.45f:.046f;
        if(panel.x<-.29 && panel.x>-.73 && panel.y<.2)key=.81f;
        if(panel.y>.38 && panel.y<.65)key=1.16f;
        if(dot(reflected,light)>.969f)key+=3.65f;
        colour=colour+V{1,.69,.31}*(spec*key);
    }
    if(post)colour=colour*(.052f+.29f*curve(p.y*7.f))*expf(-p.y*1.83f);
    auto tone=[](float c){return powf(1.f-expf(-1.61f*c),.48f);};
    return {tone(colour.x),tone(colour.y),tone(colour.z)};
}
// A turned post below the instrument, seen from the same position as the panel.
void support(const char* path) {
    auto turn=[](float a,float b,float r,int mat,float bevel=.0006f){
        rod(Y*a,Y*b,r,mat,bevel);
    };
    turn(-.05,.018,.032,DARK,.0012);
    turn(.014,.022,.031,INLAY,.0014);
    turn(.019,.033,.028,BEZEL,.0018);
    turn(.030,.036,.025,INLAY);
    turn(.031,.057,.021,RIM,.002);
    turn(.055,.067,.023,BEZEL,.0016);
    turn(.059,.063,.0234,INLAY);
    turn(.06,1.32,.0166,BEZEL);
    turn(.069,.074,.0179,SHAFT);
    turn(.202,.210,.0176,RIM);
    turn(.208,.247,.0194,LIP,.002);
    turn(.213,.215,.0198,BEZEL);
    turn(.239,.241,.0198,BEZEL);
    turn(.244,.25,.0176,RIM);
    render(96,1728,8,path,[](float u,float v){
        return shade({{.068f*(u-.5f),1.224f*v-.0572f,.44f},unit({.0001f,.13f,-1.f})},true);
    },true);
}
int main(int argc,char** argv) {
    if(argc<2)return 1;
    if(argc==3&&strcmp(argv[1],"post")==0){support(argv[2]);return 0;}
    box({0,0,-.020},{.76,.282,.04},NUT,.006);
    for(int x:{-1,1}){
        for(int y:{-1,1}){
            float u=x*.347f,v=y*.108f;
            rod({u,v,.0001},{u,v,.006},.0081,SCREW,.002f);
            rod({u,v,-.001},{u,v,.001},.0096,DARK);
            box({x*.367f,0,.0008f},{.0017,.253,.002},INLAY,.00025);
            box({0,y*.126f,.0008f},{.734,.0017,.002},INLAY,.00025);
        }
    }
    knob(-.228f,.057f,6);
    knob(0,.079f,8);
    knob(.228f,.057f,6);
    render(1140,423,12,argv[1],[](float u,float v){
        return shade({{.76f*(u-.5f),.282f*(v-.5f)-.052f,.44f},unit({.0001f,.13f,-1.f})});
    });
}
