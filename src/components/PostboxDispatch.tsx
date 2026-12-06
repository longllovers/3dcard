"use client";
import {useRef,useState} from "react";
import Link from "next/link";

export default function PostboxDispatch({id,outboxToken,recipient,createdAt,onCopy}:{id:string;outboxToken:string;recipient:string;createdAt:string;onCopy:()=>void}){
  const [posted,setPosted]=useState(false),[drag,setDrag]=useState(0);const start=useRef<number|null>(null);
  return <div className={`postbox-dispatch ${posted?'postbox-posted':''}`} data-posted={posted}>
    <div className="postbox-mouth"><span>星夜邮局</span></div>
    <button type="button" aria-label="向上投递信封" className="touch-none postbox-letter" disabled={posted} style={{'--post-drag':`${drag}px`}as React.CSSProperties}
      onPointerDown={e=>{if(!e.isPrimary)return;start.current=e.clientY;e.currentTarget.setPointerCapture(e.pointerId)}}
      onPointerMove={e=>{if(start.current!==null)setDrag(Math.max(-140,Math.min(0,e.clientY-start.current)))}}
      onPointerUp={()=>{if(drag< -48)setPosted(true);start.current=null;setDrag(0)}}
      onPointerCancel={()=>{start.current=null;setDrag(0)}} onLostPointerCapture={()=>{start.current=null;setDrag(0)}}
      onClick={e=>{if(e.detail===0)setPosted(true)}}><span className="postbox-seal">✦</span><span>寄给 {recipient||'好友'}</span></button>
    {!posted&&<div className="postbox-instruction"><p>向上轻推，把这封祝福投进星夜</p><button type="button" className="interaction-button" onClick={()=>setPosted(true)}>投递到星夜信箱</button></div>}
    {posted&&<article className="postal-receipt" aria-label="星夜寄信凭条"><p className="text-xs text-stone-500">星夜邮局 · 寄信凭条</p><h3>愿这份心意平安抵达</h3><p>寄给 {recipient||'好友'}</p><time>{new Date(createdAt).toLocaleString('zh-CN',{month:'long',day:'numeric',hour:'2-digit',minute:'2-digit'})}</time><p className="text-xs text-stone-500">信件编号 {id}</p><div className="mt-3 flex flex-wrap justify-center gap-2"><button type="button" onClick={onCopy} className="interaction-button">复制凭条链接</button><Link href={`/letter/${id}`} className="interaction-button">读这封信</Link><Link href={`/outbox/${outboxToken}`} className="interaction-button">查看旅程</Link></div></article>}
  </div>;
}
