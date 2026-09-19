"use client";
import { useRef, useState, type CSSProperties, type ReactNode } from 'react';

export function ContinuationRow({active,onToggle,children}:{active:boolean;onToggle:()=>Promise<void>;children:ReactNode}){
  const ref=useRef<HTMLDivElement>(null),gesture=useRef<{x:number;y:number;dx:number;axis:'x'|'y'|null}|null>(null);
  const [progress,setProgress]=useState<number|null>(null),[busy,setBusy]=useState(false);
  const suppressClick=useRef(false);
  const toggle=async()=>{if(busy)return;setBusy(true);try{await onToggle();}finally{setBusy(false);}};
  const reset=()=>{gesture.current=null;setProgress(null);};
  return <div ref={ref} className={`continuation-row ${active?'continuing':''} ${progress!==null?'dragging':''}`} data-no-swipe
    style={{'--continuation-progress':`${(progress??(active?1:0))*100}%`} as CSSProperties}
    onPointerDown={e=>{if(busy||e.button!==0||(e.target as HTMLElement).closest('.icon-button,.continuation-toggle'))return;gesture.current={x:e.clientX,y:e.clientY,dx:0,axis:null};suppressClick.current=false;}}
    onPointerMove={e=>{const g=gesture.current;if(!g)return;const dx=e.clientX-g.x,dy=e.clientY-g.y;g.dx=dx;if(!g.axis&&Math.max(Math.abs(dx),Math.abs(dy))>10){g.axis=Math.abs(dx)>Math.abs(dy)*1.3?'x':'y';if(g.axis==='x'){ref.current?.setPointerCapture(e.pointerId);suppressClick.current=true;}}if(g.axis==='x'){const width=ref.current?.clientWidth??1;setProgress(Math.max(0,Math.min(1,(active?1:0)-dx/width)));}}}
    onPointerUp={()=>{const g=gesture.current;const commit=g?.axis==='x'&&(active?g.dx:-g.dx)>=(ref.current?.clientWidth??1)*.35;reset();if(commit)void toggle();}}
    onPointerCancel={reset} onLostPointerCapture={reset}
    onClickCapture={e=>{if(suppressClick.current){e.preventDefault();e.stopPropagation();suppressClick.current=false;}}}>
    <div className="continuation-fill" aria-hidden="true"/>
    <div className="favorite-row">{children}<button className="continuation-toggle" aria-label={active?'取消续读':'加入续读'} aria-pressed={active} disabled={busy} onClick={()=>void toggle()}>{busy?'稍候':active?'续读中':'续读'}</button></div>
  </div>;
}
