// How long planets last among three suns: the course of the page, the two-and-one order, and many other random starts. last.ts systems years
import { Course, masses, gap } from '../course.ts'
import { Crowd, YEAR } from '../fate.ts'
import { crowdCourse } from '../story.ts'
import { G } from '../gravity.ts'
const [systems,years]=process.argv.slice(2).map(Number)
const line=(c:Crowd,to:number)=>Array.from({length:to+1},(_,y)=>[...c.lostOn].filter(d=>d>y*YEAR).length)
for(const kind of ['jumble','pair'] as const){const c=new Crowd(crowdCourse(kind),300,4,kind==='pair'?'pair':'all');const t0=performance.now();c.runTo(10*YEAR);console.log(kind,line(c,10).join(' '),'thrown',c.lot.filter(x=>x===1).length,'fell',c.lot.filter(x=>x===2).length,'half',c.half?.toFixed(0),'suns end',crowdCourse(kind).end,crowdCourse(kind).last,(performance.now()-t0).toFixed(0)+'ms')
  const s=new Float64Array(24);console.log(' suns apart by year',Array.from({length:11},(_,y)=>{crowdCourse(kind).at(y*YEAR,s);return [gap(s,0,1),gap(s,0,2),gap(s,1,2)].map(v=>v.toFixed(2)).join('/')}).join(' '))}
let s=12345;const roll=()=>{s=(s+0x6d2b79f5)>>>0;let t=Math.imul(s^(s>>>15),1|s);t=(t+Math.imul(t^(t>>>7),61|t))^t;return((t^(t>>>14))>>>0)/4294967296},norm=()=>Math.sqrt(-2*Math.log(1-roll()))*Math.cos(2*Math.PI*roll())
// Random starts: three suns anywhere inside a ball of 0.4 AU, speeds at random, scaled so that the system is bound with half the pull in motion, no middle drift.
const lost:number[]=[],how=[0,0,0],each:string[]=[];let done=0
while(done<systems){
  const p:number[][]=[],v:number[][]=[];for(let i=0;i<3;i++){let q:number[];do q=[roll()*2-1,roll()*2-1,roll()*2-1];while(Math.hypot(...q)>1);p.push(q.map(x=>x*.4));v.push([norm(),norm(),norm()])}
  const M=masses.reduce((a,b)=>a+b,0),mid=(a:number[][])=>[0,1,2].map(k=>a.reduce((t,x,i)=>t+x[k]*masses[i],0)/M),mp=mid(p),mv=mid(v);p.forEach(x=>x.forEach((_,k)=>x[k]-=mp[k]));v.forEach(x=>x.forEach((_,k)=>x[k]-=mv[k]))
  let W=0;for(let i=0;i<3;i++)for(let j=i+1;j<3;j++)W+=G*masses[i]*masses[j]/Math.hypot(p[i][0]-p[j][0],p[i][1]-p[j][1],p[i][2]-p[j][2]);const K=v.reduce((t,x,i)=>t+.5*masses[i]*(x[0]**2+x[1]**2+x[2]**2),0),f=Math.sqrt(W/2/K)
  let c:Course;try{c=new Course([...p.flat(),500,0,0,...v.flat().map(x=>x*f),0,0,0],years*YEAR,0,1e-11)}catch{continue}
  const crowd=new Crowd(c,20,done+1);try{crowd.runTo(years*YEAR)}catch{continue}
  for(let i=0;i<20;i++){lost.push(crowd.lostOn[i]);how[crowd.lot[i]]++}each.push([1,10].map(y=>[...crowd.lostOn].filter(d=>d>y*YEAR).length).join('/')+(crowd.alive?'':` last on ${(Math.max(...crowd.lostOn)/YEAR).toFixed(1)}`));done++
}
lost.sort((a,b)=>a-b);const at=(q:number)=>lost[Math.floor(q*lost.length)]/YEAR
console.log(`random: ${systems} systems x 20 planets, ${years} years: left ${how[0]}, thrown ${how[1]}, fell ${how[2]}; quarter gone ${at(.25).toFixed(2)} half ${at(.5).toFixed(2)} three quarters ${at(.75).toFixed(2)} years; left after 1,3,10 years`,[1,3,10].map(y=>(lost.filter(d=>d>y*YEAR).length/lost.length).toFixed(3)).join(' '))
console.log('left of 20 after one and ten years, system by system:',each.join(', '))
