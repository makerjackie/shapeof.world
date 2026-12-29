// A high, gently broken layer of cloud lit along the underside. No
// photographs or external sky maps. The lower eighth lies below the
// optical horizon so a descending camera can reveal the far ridges.
#include <array>
#include <algorithm>
#include <cmath>
#include <cstdio>
#include <cstdint>
#include <thread>
#include <vector>
using namespace std;
struct RGB {
	float r,g,b;
	RGB operator+(RGB v)const{return {r+v.r,g+v.g,b+v.b};}
	RGB operator-(RGB v)const{return {r-v.r,g-v.g,b-v.b};}
	RGB operator*(float t)const{return {r*t,g*t,b*t};}
};
float sat(float a){return clamp(a,0.f,1.f);}
template<class T>T mix(T a,T b,float t){return a+(b-a)*t;}
float smooth(float a,float b,float v){float x=sat((v-a)/(b-a));return x*x*(3-2*x);}
float sq(float a){return a*a;}
float hash2(int x,int y){
	uint32_t h=uint32_t(x)*0xb5297a4du+uint32_t(y)*0x68e31da4u;
	h^=h>>16;h*=0x7feb352du;h^=h>>15;h*=0x846ca68bu;h^=h>>16;
	return h/4294967296.f;
}
float noise(float x,float y){
	int i=floorf(x),j=floorf(y); x=smooth(0,1,x-i);y=smooth(0,1,y-j);
	return mix(mix(hash2(i,j),hash2(i+1,j),x),mix(hash2(i,j+1),hash2(i+1,j+1),x),y);
}
float fbm(float x,float y,int n=6,float q=.51){
	float r=0,w=.53;
	for(int i=0;i<n;i++){
		r+=w*(noise(x,y)-.5f);
		float u=x;x=(x*1.608f-y*1.269f)+.432f;y=u*1.269f+y*1.608f;w*=q;
	}
	return r;
}
RGB sky(float x,float y){
	const float h=y-.118f,u=x-.893f;
	float dist=sqrtf(sq(1.6f*u)+sq(y-.228f));
	RGB horizon={253,174,122}, zenith={48,67,93};
	RGB light=mix(horizon,RGB{163,139,143},smooth(.015f,.366f,h));
	light=mix(light,zenith,smooth(.119f,.814f,h));
	light=light+RGB{53,58,33}*expf(-sq(dist*1.923f))+RGB{80,78,75}*expf(-sq(dist*6.53f));
	// Perspective foreshortening of a long, wind-swept high layer.
	if(h>.025f){
		float r=h+.115f;
		float xx=2.23f*u/r+5.74f,yy=1.48f/r+1.1f*x;
		float g=fbm(xx*.89f-42.f,yy*1.76f,7);
		float cirrus=smooth(.067f,.29f,g)*smooth(.145f,.6f,h);
		light=mix(light,light+RGB{46,33,25},cirrus*.87f);
		float curl=fbm(xx*1.4f,yy*2.11f,5);
		float wx=xx*1.43f+curl,wy=yy*2.25f+curl*1.8f;
		float f=fbm(wx,wy,8,.573f);
		float boundary=fbm(xx*.53f-31.f,yy*.85f+12.f,3);
		float dr=smooth(.04f,.19f,h)*(.4f+.6f*smooth(.17f,.5f,dist));
		float alpha=smooth(.06f,.265f,f+boundary-.021f)*dr;
		float underside=fbm(wx+.027f,wy+.202f,6,.522f);
		float sun=smooth(-.138f,.274f,f-underside)*(1-smooth(.25f,.43f,f));
		RGB dark=mix(RGB{187,119,101},RGB{68,73,96},smooth(.056f,.651f,h));
		RGB bright=mix(RGB{255,226,164},RGB{252,167,123},smooth(.156f,.67f,h))+
			RGB{80,55,40}*expf(-sq(dist*3.f));
		RGB cloud=mix(dark,bright,sat(.21f+.84f*sun-.53f*f+.22f*g));
		light=mix(light,cloud,alpha*.86f);
		// Thin streaks of low haze catching light between cloud bands.
		float streak=fbm(x*5.5f+31,h*173+x*2.9f,5);
		light=light+RGB{36,42,31}*(streak*(1-smooth(.115f,.297f,h)));
	}
	for(int line=0;line<5;line++){
		float t=line*.25f;
		float crest=.093f-.108f*t+.11f*fbm(5.45f*x,4.74f*line+4.86f,10,.566f)
			+.032f*fbm(26*x,31+line*8.f,6)+.035f*min(1.3f,sq((x-.718f)*1.5f));
		float mountain=smooth(.0013f,-.0011f,h-crest);
		RGB stone=mix(RGB{158,116,102},RGB{49,54,67},t)+RGB{61,37,20}*expf(-sq(2.52f*dist));
		stone=stone+RGB{13,14,18}*fbm(x*35+2*h,h*41+line,5);
		light=mix(light,stone,mountain*(.62f+.38f*t));
	}
	return light;
}
// In the north view retain the framing of the original sunset. Complete
// the turn on the blue side of the sky, wrapping the mountain layers too.
RGB distanceSky(float x,float y){
	auto c=sky(x,y);
	auto cool=RGB{c.r*.65f,c.g*.77f,c.b*.97f};
	return mix(c,cool,smooth(.78f,1.46f,abs(x-.85f)));
}
RGB panorama(float f,float y){
	constexpr float span=3.12f;
	float x=.5f+(f-.5f)*span;
	if(f<.176f)return mix(distanceSky(x+span,y),distanceSky(x,y),smooth(.0f,.176f,f));
	return distanceSky(x,y);
}
int main(){
	constexpr int w=4096,h=1024;
	vector<unsigned char> out(3*w*h);
	vector<thread> workers;
	const int n=clamp((int)thread::hardware_concurrency()/2,2,6);
	for(int k=0;k<n;k++)workers.emplace_back([&,k]{
		for(int y=k;y<h;y+=n)for(int x=0;x<w;x++){
			auto c=panorama((x+.5f)/w,1-(y+.5f)/h);
			int offset=(x+y*w)*3;
			for(float a:{c.r,c.g,c.b})out[offset++]=(unsigned char)clamp(a+hash2(x,y),0.f,255.f);
		}
	});
	for(auto& worker:workers)worker.join();
	printf("P6\n%d %d\n255\n",w,h);
	return fwrite(out.data(),1,out.size(),stdout)==out.size()?0:1;
}
