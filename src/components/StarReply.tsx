"use client";
import {useEffect,useRef,useState} from "react";

export default function StarReply({letterId,initialStarredAt}:{letterId:string;initialStarredAt?:string|null}){
  const [sent,setSent]=useState(!!initialStarredAt),[progress,setProgress]=useState(0),[pending,setPending]=useState(false),[error,setError]=useState('');
  const committedHold=useRef(false);
  const frame=useRef(0),busy=useRef(false),start=useRef(0);
  useEffect(()=>()=>cancelAnimationFrame(frame.current),[]);
  const send=async()=>{
    if(sent||busy.current)return;busy.current=true;setPending(true);setError('');
    try{const r=await fetch(`/api/letters/${encodeURIComponent(letterId)}/star`,{method:'POST'});if(!r.ok)throw new Error('没送出去，轻点再试一次');setSent(true);setProgress(1)}catch(e){setError((e as Error).message);setProgress(0)}finally{busy.current=false;setPending(false)}
  };
  const cancel=()=>{cancelAnimationFrame(frame.current);if(!sent&&!busy.current)setProgress(0)};
  return <div className="star-reply" data-star-sent={sent}>
    <button type="button" aria-label={sent?'已经留下一颗星':'长按留下一颗星'} aria-disabled={sent||pending} className={`touch-none star-reply-button ${sent?'star-reply-sent':''}`} style={{'--star-fill':`${progress*100}%`}as React.CSSProperties}
      onPointerDown={e=>{if(sent||pending||!e.isPrimary)return;e.currentTarget.setPointerCapture(e.pointerId);committedHold.current=false;start.current=performance.now();const tick=(now:number)=>{const p=Math.min(1,(now-start.current)/850);setProgress(p);if(p>=1){committedHold.current=true;void send()}else frame.current=requestAnimationFrame(tick)};frame.current=requestAnimationFrame(tick)}}
      onPointerUp={cancel} onPointerCancel={cancel} onLostPointerCapture={cancel} onClick={e=>{if(e.detail===0||(error&&!committedHold.current))void send()}}><span aria-hidden="true">✦</span></button>
    <span role="status">{sent?'你的星光已送达':pending?'星光正在路上…':'读完了，长按留下一颗星'}</span>
    {error&&<p role="alert" className="text-xs text-red-700">{error}</p>}
  </div>;
}
