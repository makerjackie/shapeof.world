// Host adapter. The vendored combustion equations and default material settings stay upstream-compatible.
import { initGPU, Profiler } from './engine/gpu.js';
import { FireSim } from './engine/sim.js';
import { Renderer } from './engine/renderer.js';
import { Sparks } from './engine/sparks.js';
import { makeNoiseTexture, makeCurlTexture } from './engine/noise.js';
import { buildCampfire, packLogs, packStones } from './engine/scene.js';
import { createView } from './interaction';
import { GUST_SECONDS, gustEnvelope, WIND_X, WIND_Z } from './wind';
import { FireSound } from './sound';
import { Section } from './section.js';
import { Meters } from './meters.js';
import { VisibleTip } from './visible-tip.js';
import { ANATOMY } from './anatomy';
import { FIRE_CANDIDATES, DEFAULT_FIRE, EARTH_BUOYANCY } from './calibration';
const PRESETS={med:{res:[80,120,80],dt:1/75,surf:.6,vol:.5,step:.8},low:{res:[64,96,64],dt:1/60,surf:.5,vol:.5,step:1}};
const nextPaint=()=>new Promise(r=>requestAnimationFrame(r));
export async function createCampfire(canvas, { signal, onProgress, onReading, onStats, onError, onInteract, onMetrics=()=>{}, quality, initial, onPose, onTap, onMood=()=>{} }) {
  let device, audio=null, disposed=false, raf=0, resize, ctx;
  const reportError=e=>{if(!disposed)onError(e);};
  const started=performance.now(),startup={};const mark=name=>{startup[name]=performance.now()-started;};
  const abort=()=>{
    if(disposed)return;
    disposed=true;cancelAnimationFrame(raf);resize?.disconnect();audio?.dispose();
    ctx?.unconfigure();device?.destroy();signal.removeEventListener('abort',abort);
  };
  signal.addEventListener('abort',abort,{once:true});
  try {
    if(signal.aborted)throw new DOMException('Aborted','AbortError');
    onProgress(0);await nextPaint();
    const gpu=await initGPU();device=gpu.device;mark("adapter");
    if(signal.aborted){device.destroy();throw new DOMException('Aborted','AbortError');}
    device.lost.then(info=>{if(!disposed)onError(new Error(info.message));});
    device.addEventListener('uncapturederror',e=>{if(!disposed)onError(e.error);});
    ctx=canvas.getContext('webgpu');canvas.dataset.renderer="webgpu";const format=navigator.gpu.getPreferredCanvasFormat();
    ctx.configure({device,format,alphaMode:'opaque',usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.COPY_SRC});
    onProgress(1);await nextPaint();
    const mobile=matchMedia('(max-width: 720px)').matches;
    const forced=new URLSearchParams(location.search).get('quality');
    const preset=PRESETS[forced || quality] || PRESETS.low;
    const candidateId=import.meta.env.DEV?new URLSearchParams(location.search).get('candidate'):null;
    const candidate=FIRE_CANDIDATES[candidateId]||FIRE_CANDIDATES[DEFAULT_FIRE],source=candidate.source;
    const scene=buildCampfire(7);
    for(const log of scene.logs)if(log.b[1]>.2)log.b[1]=.03+(log.b[1]-.03)*candidate.logHeight;
    const logsF32=packLogs(scene.logs);
    const noiseTex=makeNoiseTexture(device,128,1), curlTex=makeCurlTexture(device,noiseTex,128);
    const sim=new FireSim(device,{res:preset.res,size:[1.2,1.8,1.2],logs:logsF32,vcycles:1,noiseTex,curlTex});
    // Upstream tools/render_final.mjs FINAL look, kept here rather than changing the solver.
    Object.assign(sim.params,{visc:2,lamAge:.2,anchorFreq:1,srcFloor:-.3,anchorGain:2.7,fuelSrc:.15,vortEps:4,turbAmp:.4,turbFreq:.7,turbEvolve:.28,...source});
    const renderer=new Renderer(device,{sim,scene,noiseTex,curlTex,logsF32,stonesF32:packStones(scene.stones),format});
    Object.assign(renderer.params,{cubic:1,flameSharp:1,detailAmt:.3,sootEdge:.12,lightK:.6,exposure:candidate.exposure});
    renderer.params.stepMul=preset.step;renderer.surfScale=preset.surf;renderer.surfaceEvery=mobile?1:4;
    const sparks=new Sparks(device,{count:mobile?2048:8192,sim,renderer,curlTex});
    const section=new Section(device,sim,format);
    const meters=new Meters(device,sim,sparks),visibleTip=new VisibleTip(device,renderer);let instruments=null,nextMeter=0,nextFrequency=0,lastVisibleTip=0;
    const profiler=new Profiler(device,import.meta.env.DEV && new URLSearchParams(location.search).has('profile'));
    mark("pipelines");onProgress(2);await nextPaint();
    let frameNo=0, last=performance.now(),acc=0, lastStats=0,popClock=1.1;
    let lightMean=0,lastL=1, lightSeq=0, lastLightT=0,lastExposureRead=-1, dirty=true;
    const frames=[];
    const invalidate=()=>{renderer.histReset=true;dirty=true;};
    const view=createView(canvas,{
      signal,onReading,onInteract,onPose,onTap,onError:reportError,change:invalidate,
      time:()=>sim.time, positions:()=>positions(),
      sample:async(p,time)=>{
        while(section.busy&&!disposed)await nextPaint();
        return disposed?null:section.sample(p,time);
      },
      visibleTip:()=>visibleTip.key===viewKey()?visibleTip.uv:null,
    });
    const {state,camera}=view;
    audio=new FireSound(strength=>{if(!disposed&&!state.paused)pop(strength);});
    resize=new ResizeObserver(invalidate);resize.observe(canvas);
    const size=()=>{
      const dpr=Math.min(devicePixelRatio,mobile?1.25:1)*state.pixelScale;
      const w=Math.max(16,Math.round(canvas.clientWidth*dpr)),h=Math.max(16,Math.round(canvas.clientHeight*dpr));
      if(canvas.width!==w || canvas.height!==h){canvas.width=w;canvas.height=h;}
      renderer.resize(w,h,preset.vol);
    };
    const positions=()=>Object.fromEntries(ANATOMY.map(a=>[a.id,
      a.id==='root'?(instruments?.root||a.position):a.id==='yellow'?(instruments?.yellow||a.position):
      a.id==='smoke'?(instruments?instruments.smoke:a.position):a.id==='spark'?(instruments?.spark.count?instruments.spark.position:null):
      a.id==='tip'?(meters.tipPosition!==undefined?meters.tipPosition:(instruments?instruments.tipPosition:a.position)):a.position]));
    const simStep=(dt,prof)=>{
      if(state.gustUntil>0){const remaining=state.gustUntil-sim.time;const strength=gustEnvelope(remaining);sim.params.windX=WIND_X*strength;sim.params.windZ=WIND_Z*strength;sim.params.gust=strength;if(remaining<=0)state.gustUntil=0;}
      const enc=device.createCommandEncoder();sim.step(enc,dt,prof);sparks.rate=state.fuel;sparks.params.gravity=state.gravity;sparks.step(enc,dt);device.queue.submit([enc.finish()]);
    };
    const halton=(i,b)=>{let f=1,r=0;while(i>0){f/=b;r+=f*(i%b);i=Math.floor(i/b);}return r;};
    const viewKey=()=>[state.yaw,state.pitch,state.dist,state.ty,canvas.width,canvas.height].join(',');
    function draw(prof){
      size();const cam=camera();renderer.setCamera(cam);
      Object.assign(renderer.params,{cutEnabled:+(state.slice.enabled && state.slice.cut),cutAxis:state.slice.horizontal?1:2,cutOffset:state.slice.offset,cutSign:state.slice.horizontal?1:(cam.pos[2]>=state.slice.offset?1:-1)});const j=frameNo%16+1;
      renderer.uploadParams(sim.time,frameNo++,[halton(j,2)-.5,halton(j,3)-.5]);
      section.update(cam,canvas.width,canvas.height,state.slice,view.point()||[0,.3,0]);
      const enc=device.createCommandEncoder();renderer.renderHDR(enc,prof);sparks.draw(enc,state.paused?0:Math.min(1/120,preset.dt*state.speed));
      renderer.temporal(enc,.4,prof);renderer.bloom(enc,true,prof);const target=ctx.getCurrentTexture().createView();renderer.final(enc,target,format,true,prof);
      if(state.slice.enabled)section.draw(enc,target);
      if(!state.paused && (audio.audible||sim.time-lastExposureRead>=.25)){if(renderer.readLights(enc))lastExposureRead=sim.time;}
      prof?.end(enc);
      device.queue.submit([enc.finish()]);
      view.overlay(cam);dirty=false;
    }
    function pop(strength=.4){if(state.fuel===0)return;sparks.burst({n:Math.round(3+12*strength),pos:[(Math.random()-.5)*.3,.1,(Math.random()-.5)*.3],speed:3+3*strength,radius:.02,dur:.04,fan:.8,size:1.4});}
    if(initial){
      Object.assign(state,initial);
      const active=state.fuel>0;
      sim.setParams({intensity:source.intensity*state.fuel,fuelSrc:active?source.fuelSrc:0,
        bedFuel:active?source.bedFuel:0,smolder:active?.02:0,burstAmt:0,buoyancy:EARTH_BUOYANCY*state.gravity});
    }
    // A short physical preroll, never fabricated initial fields. Each step has its own submission.
    for(let i=0;i<48;i++){simStep(preset.dt);if(i%8===7){await device.queue.onSubmittedWorkDone();if(disposed)throw new DOMException('Aborted','AbortError');}}
    mark("preroll");draw();await device.queue.onSubmittedWorkDone();mark("firstFrame");
    if(disposed)throw new DOMException('Aborted','AbortError');
    instruments=await meters.sample(sim.time);
    if(disposed)throw new DOMException('Aborted','AbortError');
    if(instruments)onMetrics(instruments);
    onProgress(3);
    const syncPlayback=()=>{
      last=performance.now();acc=0;dirty=true;
      audio.suspend(state.paused||state.occluded||document.hidden);
    };
    document.addEventListener('visibilitychange',syncPlayback,{signal});
    let slowFrames=0, inFlight=0;
    async function loop(now){
      if(disposed)return;
      if(inFlight>=2){raf=requestAnimationFrame(loop);return;}
      try{
        view.glide(now);
        if(document.hidden||state.occluded||(state.paused&&!dirty)){last=now;raf=requestAnimationFrame(loop);return;}
        const elapsed=Math.max(0,(now-last)/1000);last=now;profiler.begin();
        if(!state.paused){
          acc+=Math.min(elapsed,.05);let steps=0;
          while(acc>=preset.dt && steps<2){simStep(preset.dt*state.speed,profiler);acc-=preset.dt;steps++;}
          if(steps===2)acc=Math.min(acc,preset.dt);
          popClock-=Math.min(elapsed,.05)*state.speed;if(!audio.audible && popClock<=0){pop(.2+Math.random()*.6);popClock=.6+Math.random()*2.5;}
        }else acc=0;
        draw(profiler);inFlight++;device.queue.onSubmittedWorkDone().then(()=>{inFlight--;}).catch(reportError);
        profiler.collect().catch(reportError);if(disposed)return;
        if(state.annotations && now-lastVisibleTip>50 && !visibleTip.busy){lastVisibleTip=now;visibleTip.sample(viewKey()).catch(reportError);}
        if(elapsed>0 && elapsed<1)frames.push(elapsed*1000);if(frames.length>600)frames.shift();
        view.measure(now);
        if(!state.paused){
          if(sim.time+1e-6>=nextFrequency&&!meters.fastBusy){nextFrequency=Math.max(nextFrequency+.05,sim.time);meters.sampleFrequency(sim.time).catch(e=>{if(!disposed)onError(e);});}
          if(sim.time+1e-6>=nextMeter&&!meters.busy){nextMeter=Math.max(nextMeter+.25,sim.time);meters.sample(sim.time).then(m=>{if(m&&!disposed){instruments=m;onMetrics(m);view.measure(performance.now(),true);}}).catch(e=>{if(!disposed)onError(e);});}
        }
        if(!state.paused){const ls=renderer.lightStat;renderer.collectLights().catch(reportError);if(ls?.seq && ls.seq!==lightSeq){
          const dt=lightSeq?Math.max((ls.t-lastLightT)/1000,.001):1;lightMean=lightMean?lightMean+(ls.L-lightMean)*(1-Math.exp(-dt/3.3)):ls.L;
          // Meter the existing 8 VPLs (256 bytes), not the thermal field. Slow, bounded camera exposure.
          const exposureTarget=Math.max(28,Math.min(42,candidate.exposure*Math.sqrt(.126/Math.max(ls.L,.00001))));
          renderer.params.exposure+=(exposureTarget-renderer.params.exposure)*(1-Math.exp(-dt/2.5));
          const hrr=lightMean>0?ls.L/lightMean:1;audio.update({intensity:state.fuel,hrr,dhrr:(hrr-lastL)/dt,camDist:state.dist,camAz:state.yaw,wind:sim.params.gust});lastL=hrr;lightSeq=ls.seq;lastLightT=ls.t;
        }}
        if(now-lastStats>1000){lastStats=now;const recent=frames.slice(-60);const fps=recent.length?1000/(recent.reduce((a,b)=>a+b,0)/recent.length):0;
          onStats({fps,time:sim.time,grid:sim.res.join('×'),pixelScale:state.pixelScale});
          if(fps<20 && !state.paused)slowFrames++;else slowFrames=0;
          if(slowFrames>=4 && state.pixelScale>.65){state.pixelScale=Math.max(.65,state.pixelScale-.15);slowFrames=0;}
        }
        raf=requestAnimationFrame(loop);
      }catch(e){if(!disposed){onError(e);abort();}}
    }
    syncPlayback();raf=requestAnimationFrame(loop);
    // This engine keeps its own scenery. The visitor's hands change its supply only.
    let held={log:false,lid:false,soot:true},buckets=0;
    const supply=()=>engine.setFuel(held.lid||buckets?0:held.log?1.5:1);
    const engine={
      state,sim,renderer,device,section,frames,camera,profiler,meters,positions,startup,
      setPose:view.setPose,
      capture(){if(disposed)return null;draw();return canvas.toDataURL('image/jpeg',.95);},
      setSlice:view.setSlice, setAnnotations:view.setAnnotations, selectAnnotation:view.selectAnnotation,
      resetCamera:view.resetCamera, focusRoot:view.focusRoot, probeAt:view.probeAt,
      setPlayback(paused,speed){
        if(paused&&!state.paused&&!meters.busy)meters.sample(sim.time,false).then(m=>{
          if(m&&!disposed){instruments=m;onMetrics(m);view.measure(performance.now(),true);}
        }).catch(reportError);
        state.paused=paused;state.speed=Math.max(.1,Math.min(1,speed));syncPlayback();
      },
      setSound:on=>audio.setSound(on),
      setOccluded(on){state.occluded=on;syncPlayback();},
      setFuel(factor){
        if(factor>state.fuel)audio.cue(state.fuel?'log-shift':'ignite',.72);
        state.fuel=Math.max(0,Math.min(2,factor));const active=state.fuel>0;
        sim.setParams({intensity:source.intensity*state.fuel,fuelSrc:active?source.fuelSrc:0,bedFuel:active?source.bedFuel:0,smolder:active?.02:0,burstAmt:0});
        if(!active){sparks.bursts=[];sparks.carry=0;}
        meters.history.resetFrequency();
      },
      gust(){state.gustUntil=sim.time+GUST_SECONDS;meters.history.resetFrequency();return state.gustUntil;},
      stopWind(){
        if(state.gustUntil>sim.time)meters.history.resetFrequency();
        state.gustUntil=0;
        sim.params.windX=sim.params.windZ=sim.params.gust=0;
      },
      setGravity(g){state.gravity=Math.max(0,Math.min(1,g));sim.params.buoyancy=EARTH_BUOYANCY*state.gravity;meters.history.resetFrequency();},
      setBlue(on){renderer.params.blueK=on?2:.05;invalidate();},
      look:view.look,
      hold(next){held={...held,...next};supply();},
      settle(next){held={log:false,lid:false,soot:true,...next};buckets=0;supply();onMood('burning');},
      poke(){pop(.8);},
      pour(n=1){buckets+=n;supply();onMood(buckets>1?'out':'red');},
      relight(){buckets=0;held={log:false,lid:false,soot:true};supply();onMood('burning');},
      dispose:abort,
    };
    return engine;
  }catch(e){abort();signal.removeEventListener('abort',abort);throw e;}
}
