// The same course and its twins with twice as many digits (about 31 instead of 16), by other code, to see whether the page's answers hold.
import { START, nudges, mainSky, twin } from '../story.ts'
import { AU_KM, G } from '../gravity.ts'
import { masses, suns } from '../course.ts'
type D=[number,number]
const sum=(a:number,b:number):D=>{const s=a+b,v=s-a;return[s,(a-(s-v))+(b-v)]},quick=(a:number,b:number):D=>{const s=a+b;return[s,b-(s-a)]}
const add=(a:D,b:D):D=>{const s=sum(a[0],b[0]),t=sum(a[1],b[1]),u=quick(s[0],s[1]+t[0]);return quick(u[0],u[1]+t[1])},neg=(a:D):D=>[-a[0],-a[1]],sub=(a:D,b:D)=>add(a,neg(b))
const split=(a:number)=>{const t=134217729*a,h=t-(t-a);return[h,a-h]},prod=(a:number,b:number):D=>{const p=a*b,[x,y]=split(a),[u,v]=split(b);return[p,((x*u-p)+x*v+y*u)+y*v]}
const mul=(a:D,b:D):D=>{const p=prod(a[0],b[0]);return quick(p[0],p[1]+(a[0]*b[1]+a[1]*b[0]))},scale=(a:D,k:number)=>mul(a,[k,0])
const div=(a:D,b:D):D=>{const q=a[0]/b[0],r=sub(a,scale(b,q)),q2=r[0]/b[0],r2=sub(r,scale(b,q2));return add(quick(q,q2),[r2[0]/b[0],0])}
const root=(a:D):D=>{const x=1/Math.sqrt(a[0]),y=a[0]*x,e=sub(a,prod(y,y));return quick(y,e[0]*x*.5)}
const GM=masses.map(m=>mul([G,0],[m,0]))
function rate(s:D[]):D[]{const a:D[]=Array.from({length:12},()=>[0,0]);for(let i=0;i<4;i++)for(let j=0;j<3;j++){if(i===j||(i<3&&j<i))continue;const d=[0,1,2].map(k=>sub(s[j*3+k],s[i*3+k])),r2=add(add(mul(d[0],d[0]),mul(d[1],d[1])),mul(d[2],d[2])),r3=mul(r2,root(r2));for(let k=0;k<3;k++){const p=div(d[k],r3);a[i*3+k]=add(a[i*3+k],mul(p,GM[j]));if(i<3)a[j*3+k]=sub(a[j*3+k],mul(p,GM[i]))}}return[...s.slice(12),...a]}
const LEVELS=11
function leap(s:D[],H:number,tol:number):{next:D[],bad:number}{let rows:D[][]=[];const f0=rate(s);let bad=0
  for(let j=0;j<LEVELS;j++){const n=2*(j+1),h=div([H,0],[n,0]);let a=s,b=s.map((v,i)=>add(v,mul(f0[i],h)));const h2=scale(h,2);for(let m=1;m<n;m++){const f=rate(b),c=a.map((v,i)=>add(v,mul(f[i],h2)));a=b;b=c}const f=rate(b);let t=a.map((v,i)=>scale(add(add(v,b[i]),mul(f[i],h)),.5));const row=[t];for(let k=1;k<=j;k++){const w=n/(2*(j-k+1)),q=w*w-1;t=t.map((v,i)=>add(v,div(sub(v,rows[k-1][i]),[q,0])));row.push(t)}bad=0;if(j){const p=row[j],o=row[j-1];for(let i=0;i<12;i++)bad=Math.max(bad,Math.abs(p[i][0]-o[i][0]+p[i][1]-o[i][1]));}rows=row}
  return{next:rows[LEVELS-1],bad:bad/tol}}
function run(start:readonly number[],nudge:number,until:number,see:(t:number,s:D[])=>void){let s=start.map(v=>[v,0] as D);if(nudge)s[6]=add(s[6],div([nudge,0],[AU_KM,0]));let H=.2,t=0
  while(t<until){const day=Math.floor(t*4+1e-9)/4+.25;let h=Math.min(H,day-t);const{next,bad}=leap(s,h,1e-25);if(bad>1){H=h*Math.max(.2,.8*bad**(-1/21));continue}s=next;t=Math.abs(t+h-day)<1e-12?day:t+h;if(h===H||bad>.01)H=h*Math.min(2,.85*Math.max(bad,1e-9)**(-1/21));
    const near=suns.findIndex((q,i)=>Math.hypot(...[0,1,2].map(k=>s[i*3+k][0]-s[9+k][0]))<q.radius);if(near>=0){console.log('  falls into',suns[near].id,'on day',t.toFixed(3));return}if(t===day)see(t,s)}console.log('  still there on day',until)}
const dirs=(s:number[])=>[0,1,2].map(i=>{const d=[0,1,2].map(k=>s[i*3+k]-s[9+k]),l=Math.hypot(...d);return d.map(x=>x/l)})
const kept=new Map<number,number[]>(),x=new Float64Array(24),only=process.argv[2]
console.log('main');let worst=0,when=0;const main=mainSky().course;run(START,0,1045,(t,s)=>{const v=s.map(q=>q[0]);kept.set(t,v);if(t>main.last)return;main.at(t,x);let off=0;for(let i=0;i<12;i++)off=Math.max(off,Math.abs(v[i]-x[i]));if(off>1e-3&&!when)when=t;if(t<=1000)worst=Math.max(worst,off)});console.log('  page and exact differ by at most',(worst*AU_KM).toFixed(1),'km up to day 1000; more than 150 000 km from day',when||'never','| page:',main.end,main.endsAt.toFixed(3))
nudges.forEach((km,n)=>{if(only&&only!==String(n))return;console.log('moved',km,'km');let parts=0,closest=9,at=0;const T=twin(n);run(START,km,1063,(t,s)=>{const v=s.map(q=>q[0]),m=kept.get(t);if(t>1030){const r=Math.min(...[0,1,2].map(i=>Math.hypot(...[0,1,2].map(k=>v[i*3+k]-v[9+k]))/suns[i].radius));if(r<closest||!at){closest=r;at=t}}if(m&&!parts){const a=dirs(m),b=dirs(v),up=mainSky().at(t).frame.up,high=(p:number[])=>p[0]*up[0]+p[1]*up[1]+p[2]*up[2]>0;if(a.some((p,i)=>(high(p)||high(b[i]))&&p[0]*b[i][0]+p[1]*b[i][1]+p[2]*b[i][2]<Math.cos(10*Math.PI/180)))parts=t}});console.log('  parts (10 degrees, sun up) on day',parts,'| page says',T.parts,T.sky.course.end,T.sky.course.endsAt.toFixed(1),'| after day 1030 closest to a sun:',closest.toFixed(1),'sun radii on day',at)})
