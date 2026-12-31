// Five drawers and the blank brass writing surface, lettered at run time.
#include "trace.h"
enum { Walnut, Rail, Rim, Pull, Label, Recess, Velvet, Black, Engraved, Bolt };
void stud(float x, float y, float z, float r) {
    V p={x,y,z};
    rod(p,p+Z*r*.33f,r*1.21f,Black,r*.12f);
    rod(p+Z*r*.23f,p+Z*r*.86f,r,Bolt,r*.23f);
}
void surround(float cx,float cy,float z,float x,float y,float r,int mat){
    for(int s:{-1,1}){
        box({cx+s*x,cy,z},{r,2*y+r,r},mat,r*.39f);
        box({cx,cy+s*y,z},{2*x-r,r,r},mat,r*.39f);
    }
}
void bank() {
    box({0,0,-.041f},{1.1,.553,.08},Walnut,.009);
    surround(0,0,-.001,.536,.263,.017,Rail);
    surround(0,0,-.001,.518,.245,.004,Rim);
    for(int i=-2;i<=2;i++) {
        float x=i*.2f;
        box({x,.126,.002},{.197,.196,.012},Black);
        box({x,.126,.008},{.173,.185,.005},Velvet);
        for(int s:{-1,1})box({x+s*.088f,.126,.013},{.004,.179,.009},Rail);
    }
    box({0,.013,.006},{1.022,.016,.018},Rail);
    surround(0,-.12,.0,.498,.106,.009,Recess);
    box({0,-.12,.003},{.994,.21,.016},Label,.005);
    surround(0,-.12,.011,.478,.089,.0018,Engraved);
    for(int s:{-1,1})for(int t:{-1,1})stud(s*.462f,-.12f+t*.074f,.0114f,.0058f);
}
void drawers(){
    for(int i=-2;i<=2;i++) {
        float x=i*.2f;
        box({x,0,-.022},{.198,.188,.044},Walnut,.007);
        surround(x,0,.0002,.0885,.084,.005,Rail);
        box({x,-.032,.003},{.139,.083,.008},Recess,.002);
        surround(x,-.032,.007,.0695,.041,.005,Rim);
        surround(x,-.032,.0075,.064,.035,.0019,Pull);
        for(int s:{-1,1})stud(x+.078f*s,-.032,.001,.0032);
        V c={x,.041,0};
        auto lathe=[&](float lo,float hi,float r,int mat,float edge){
            rod(c+Z*lo,c+Z*hi,r,mat,edge);
        };
        lathe(0,.003,.028,Black,.001);
        lathe(.002,.007,.026,Rim,.0016);
        lathe(.006,.012,.023,Pull,.0013);
        lathe(.011,.014,.019,Rail,.0009);
        lathe(.013,.017,.015,Rim,.0015);
        lathe(.016,.034,.011,Pull,.0023);
        lathe(.029,.036,.016,Engraved,.0011);
        lathe(.035,.047,.024,Pull,.004);
        lathe(.046,.049,.020,Rim,.001);
        lathe(.048,.052,.018,Pull,.0028);
        lathe(.051,.054,.012,Label,.0008);
    }
}
V shade(Ray r){
    float t=farAway;
    int k=trace(r,t);
    if(k<0)return {-1,-1,-1};
    V p=r.o+r.d*t;
    auto s=solids[k].surface(p);
    int m=s.material;
    V n=s.n,base;
    float w=noise(p.x*86,p.y*72),d=noise(p.x*710,p.y*747),grain=.41*w+.59*d;
    float rough=.19,metal=.02;
    if(m==Walnut||m==Rail){
        float y=p.y+noise(p.x*9,p.y*30)*.003f+noise(p.x*4,p.y*16)*.006f;
        float ring=.72f*noise(4*p.x,y*487)+.28f*noise(11*p.x,y*1810);
        base=V{.116,.034,.011}*(.17f+1.06f*ring+.17f*d)*(.65f+.72f*noise(p.x*9,y*21));
        if(m==Rail)base=base*.57;
        n=unit(n+Y*(ring-.5f)*.023f);
    }else if(m==Recess||m==Velvet||m==Black){
        base=(m==Recess?V{.011,.004,.001}:V{.002,.001,.0006})*(.64+grain*.72);
        metal=m==Recess?.015:0.;
    }else{
        float scratches=noise(p.x*6,p.y*1650),wear=.52f*noise(p.x*14,p.y*22)+.33f*grain+.15f*scratches;
        base=mix(V{.132,.054,.016},V{.57,.33,.12},wear);
        metal=m==Engraved?.19:.97;
        rough=.14;
        if(m==Label) {
            float window=.26f+.61f*curve(.3f+(.41f+p.x)*.92f);
            base=V{.76,.441,.158}*(.66f+.17f*wear+.17f*scratches+.22f*window);
            rough=.31;metal=.45;
        }
        if(m==Engraved)base=base*.19;
        if(m==Bolt){
            V u=p-solids[k].centre;
            if(fabsf(u.x-u.y*(1.7f-s.variation*3.4f))<.00056)return {.061,.027,.007};
        }
        if(m==Pull||m==Bolt) {
            auto c=solids[k].centre;
            n=unit(n+unit(V{p.x-c.x,p.y-c.y,0})*(.149f+grain*.08f));
        }
        n=unit(n+V{w-.5f,d-.5f,0}*.033f);
    }
    V origin=p+n*.000043f;
    float limit=.071;
    float ao=trace({origin,cosineRay(n)},limit)<0?1:.083f+limit/.078f;
    V key=unit({.72,-.85,1.18});
    V dir=cone(key,.155);
    limit=.39f;
    float direct=trace({origin,dir},limit,true)<0?max(0.f,dot(dir,n)):0;
    V result=base*(V{.191,.155,.136}*ao+V{1.2,.994,.728}*direct);
    V reflected=cone(r.d-n*(2.f*dot(n,r.d)),rough);
    limit=.13f;
    if(trace({origin,reflected},limit,true)<0){
        float panel=reflected.x>.04&&reflected.x<.63&&reflected.y<-.05&&reflected.y>-.5&&abs(reflected.x-.29)>.017?1.67f:.02f;
        if(reflected.x<-.33&&reflected.x>-.62&&reflected.y<.15)panel=.73f;
        if(reflected.y>.28&&reflected.y<.63)panel=1.04f;
        if(dot(reflected,key)>.963f)panel+=3.2f;
        result=result+V{1,.765,.413}*(metal*panel);
    }
    float tone=m==Label?1.84:1.43;
    return {powf(1-expf(-result.x*tone),.5f),powf(1-expf(-result.y*tone),.5f),powf(1-expf(-result.z*tone),.5f)};
}
int main(int argc,char** argv){
    if(argc!=3)return 1;
    bool faces=strcmp(argv[1],"drawers")==0;
    if(faces)drawers();else bank();
    float width=faces?1.:1.1f,height=faces?.192f:.556f;
    render(faces?1250:1100,faces?240:556,10,argv[2],[&](float u,float v){
        return shade({{(u-.5f)*width,(v-.5f)*height-.081f,.45f},unit({.00001f,.18f,-1.f})});
    },true);
}
