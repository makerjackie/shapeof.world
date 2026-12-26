import { useEffect, useRef, useState, useCallback } from 'react'
import { useShareCapture } from '~/components/experiences/useShareableState'
import { paintCandle } from './software'
import { vertex, fragment } from './flame-shader'
import { FRAME, flameShape, relax } from './model'
export function CandleStage({ gravity, peel, focus, transport, paused, label, onReady, onError }: {gravity:number;peel:number;focus:number;transport:boolean;paused:boolean;label:string;onReady():void;onError():void}) {
  const canvas=useRef<HTMLCanvasElement>(null), target=useRef({gravity,peel,focus,transport,paused}), release=useRef<number|undefined>(undefined)
  const [software,setSoftware]=useState(false)
  const capture=useRef<(() => string | null) | null>(null)
  useShareCapture(useCallback(() => capture.current?.() ?? null,[]))
  target.current={gravity,peel,focus,transport,paused}
  useEffect(()=>{
    // StrictMode replays effects on the same canvas; defer context release until a true unmount.
    clearTimeout(release.current)
    const el=canvas.current!
    if (software) {
      const ctx=el.getContext('2d',{alpha:false})
      if (!ctx) { onError(); return }
      let raf=0,time=0,last=performance.now(),stamp='',ready=false
      capture.current=()=>el.toDataURL('image/jpeg',.95)
      const render=(now:number)=>{
        raf=requestAnimationFrame(render)
        if(document.hidden) return
        const dt=Math.max(0,Math.min(.05,(now-last)/1000));last=now
        const t=target.current
        if(!t.paused)time+=dt
        const w=el.clientWidth,h=el.clientHeight
        const key=[w,h,t.gravity,t.peel,t.focus,t.transport,time].join('/')
        if(key===stamp)return
        stamp=key
        const ratio=Math.min(devicePixelRatio,1.5,1050/Math.max(1,w,h))
        const pw=Math.max(1,Math.round(w*ratio)),ph=Math.max(1,Math.round(h*ratio))
        if (el.width!==pw||el.height!==ph) { el.width=pw; el.height=ph }
        paintCandle(ctx,time,t.gravity,t.peel,t.focus,+t.transport)
        if (!ready){ready=true;onReady()}
      }
      raf=requestAnimationFrame(render)
      return()=>{cancelAnimationFrame(raf);capture.current=null}
    }
    const gl=el.getContext('webgl',{alpha:false,antialias:false})
    if(!gl){setSoftware(true);return}
    const shaders:WebGLShader[]=[],program=gl.createProgram()!;let buffer:WebGLBuffer|null=null,raf=0
    const lost=(e:Event)=>{e.preventDefault();cancelAnimationFrame(raf);setSoftware(true)};el.addEventListener('webglcontextlost',lost)
    try {
      for(const [type,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]] as const){const s=gl.createShader(type)!;shaders.push(s);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(s)||'Candle shader');gl.attachShader(program,s)}
      gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(program)||'Candle program');gl.useProgram(program)
      buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,-1,1,1,-1,1,1]),gl.STATIC_DRAW)
      const attr=gl.getAttribLocation(program,'position');gl.enableVertexAttribArray(attr);gl.vertexAttribPointer(attr,2,gl.FLOAT,false,0,0)
      const names=['resolution','time','gravity','height','radius','traces','peel','focus','transport','air','burn','chemistry','sceneScale','sceneOffset']
      const locations=Object.fromEntries(names.map(n=>[n,gl.getUniformLocation(program,n)]))
      let time=0,last=performance.now(),g=target.current.gravity,cut=target.current.peel,motion=+target.current.transport,ready=false,stamp=''
      capture.current=()=>{gl.drawArrays(gl.TRIANGLES,0,6);return el.toDataURL('image/jpeg',.95)}
      const draw=(now:number)=>{
        const dt=Math.max(0,Math.min(.05,(now-last)/1000));last=now
        if(!document.hidden){const t=target.current;if(!t.paused)time+=dt;g=t.paused?t.gravity:relax(g,t.gravity,dt);cut=t.paused?t.peel:relax(cut,t.peel,dt);motion=t.paused?+t.transport:relax(motion,+t.transport,dt)
          const b=el.getBoundingClientRect(),ratio=Math.min(devicePixelRatio,1.4,1200/Math.max(b.width,b.height));const w=Math.max(1,Math.round(b.width*ratio)),h=Math.max(1,Math.round(b.height*ratio))
          const key=[w,h,time,g,cut,motion,t.focus].join('/')
          if(stamp===key){raf=requestAnimationFrame(draw);return}
          stamp=key
          if(el.width!==w||el.height!==h){el.width=w;el.height=h;gl.viewport(0,0,w,h)}const shape=flameShape(g)
          gl.uniform2f(locations.resolution,w,h)
          const values={time,gravity:shape.gravity,height:shape.height,radius:shape.radius,traces:motion,peel:cut,focus:t.focus,transport:motion,air:1,burn:1,chemistry:0,sceneScale:FRAME.scale,sceneOffset:FRAME.offset}
          for(const [key,value] of Object.entries(values))gl.uniform1f(locations[key],value)
          gl.drawArrays(gl.TRIANGLES,0,6);if(!ready){ready=true;onReady()}
        }raf=requestAnimationFrame(draw)
      };raf=requestAnimationFrame(draw)
    } catch{setSoftware(true)}
    return()=>{cancelAnimationFrame(raf);capture.current=null;el.removeEventListener('webglcontextlost',lost);gl.deleteBuffer(buffer);shaders.forEach(s=>gl.deleteShader(s));gl.deleteProgram(program);release.current=window.setTimeout(()=>gl.getExtension('WEBGL_lose_context')?.loseContext(),0)}
  },[software])
  return <canvas key={software?'canvas':'gl'} ref={canvas} className="cf-candle-canvas" aria-label={label} role="img"/>
}
