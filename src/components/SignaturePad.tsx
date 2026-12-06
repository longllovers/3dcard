"use client";
import {useEffect,useRef,useState} from "react";
import type {HandwrittenSignature,InkColor} from "@/lib/types";
import {INK_HEX_MAP} from "@/lib/catalog";

export default function SignaturePad({value,ink,onChange}:{value?:HandwrittenSignature;ink:InkColor;onChange:(value:HandwrittenSignature|undefined)=>void}){
  const [open,setOpen]=useState(false);
  const [paths,setPaths]=useState<HandwrittenSignature['paths']>(value?.paths??[]);
  const applyPress=useRef<{x:number;y:number;id:number}|null>(null);
  const canvas=useRef<HTMLCanvasElement>(null),stroke=useRef<Array<[number,number]>|null>(null);
  const paint=()=>{
    const c=canvas.current,ctx=c?.getContext('2d');if(!c||!ctx)return;
    ctx.clearRect(0,0,c.width,c.height);ctx.strokeStyle=INK_HEX_MAP[ink];ctx.fillStyle=INK_HEX_MAP[ink];ctx.lineWidth=5;ctx.lineCap='round';ctx.lineJoin='round';
    for(const path of [...paths,...(stroke.current?[stroke.current]:[])]){
      if(!path.length)continue;
      ctx.beginPath();ctx.moveTo(path[0][0]*c.width,path[0][1]*c.height);
      for(const [x,y]of path.slice(1))ctx.lineTo(x*c.width,y*c.height);
      ctx.stroke();if(path.length===1){ctx.beginPath();ctx.arc(path[0][0]*c.width,path[0][1]*c.height,2.5,0,Math.PI*2);ctx.fill()}
    }
  };
  useEffect(()=>{paint()},[paths,ink,open]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(()=>{if(open)canvas.current?.parentElement?.scrollIntoView({block:"center",behavior:"instant"})},[open]);
  const applySignature=()=>{if(!paths.length)return;onChange({paths,x:value?.x??.15,y:value?.y??-.32,scale:value?.scale??1});setOpen(false)};
  const point=(e:React.PointerEvent<HTMLCanvasElement>):[number,number]=>{const r=e.currentTarget.getBoundingClientRect();return[Math.max(0,Math.min(1,Math.round((e.clientX-r.left)/r.width*1000)/1000)),Math.max(0,Math.min(1,Math.round((e.clientY-r.top)/r.height*1000)/1000))]};
  return <section className="signature-editor">
    <button type="button" className="interaction-button" onClick={()=>{setPaths(value?.paths??[]);setOpen(v=>!v)}}>{open?'收起签名板':value?'重新手写签名':'亲手签名'}</button>
    {open&&<div className="mt-3 space-y-2">
      <p className="text-xs text-stone-500">用手指或鼠标签名，点「落在纸上」保存</p>
      <canvas ref={canvas} width={900} height={300} aria-label="手写签名板" className="signature-pad"
        onPointerDown={e=>{if(!e.isPrimary||paths.length>=48)return;e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);stroke.current=[point(e)];paint()}}
        onPointerMove={e=>{if(!e.isPrimary||!stroke.current||stroke.current.length>=256)return;const p=point(e),last=stroke.current.at(-1)!;if(Math.hypot(p[0]-last[0],p[1]-last[1])<.002)return;stroke.current.push(p);paint()}}
        onPointerUp={e=>{if(!e.isPrimary)return;if(stroke.current){const path=stroke.current;setPaths(old=>[...old,path]);stroke.current=null}}}
        onPointerCancel={()=>{stroke.current=null;paint()}} onLostPointerCapture={()=>{if(stroke.current){stroke.current=null;paint()}}}/>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="interaction-button" onClick={()=>setPaths(v=>v.slice(0,-1))}>撤一笔</button>
        <button type="button" className="interaction-button" onClick={()=>setPaths([])}>清空签名板</button>
        <button type="button" disabled={!paths.length} className="interaction-button interaction-primary" onPointerDown={e=>{applyPress.current={x:e.clientX,y:e.clientY,id:e.pointerId}}}
          onPointerUp={e=>{const start=applyPress.current;applyPress.current=null;if(start?.id===e.pointerId&&Math.hypot(e.clientX-start.x,e.clientY-start.y)<8){e.preventDefault();applySignature()}}}
          onPointerCancel={()=>{applyPress.current=null}}
          onClick={e=>{if(e.detail===0)applySignature()}}>落在纸上</button>
      </div>
    </div>}
    {value&&<div className="mt-3 space-y-2 text-xs text-stone-600">
      {([{key:'x',label:'签名左右',min:-.25,max:.25},{key:'y',label:'签名上下',min:-.39,max:-.12},{key:'scale',label:'签名大小',min:.6,max:1.6}]as const).map(({key,label,min,max})=><label key={key} className="flex items-center gap-2">{label}<input type="range" aria-label={label} min={min} max={max} step={.01} value={value[key]} onChange={e=>onChange({...value,[key]:Number(e.target.value)})} className="min-w-0 flex-1 accent-amber-800"/></label>)}
      <button type="button" className="interaction-button" onClick={()=>onChange(undefined)}>移除手写签名</button>
    </div>}
  </section>;
}
