"use client";
import {useEffect,useState} from 'react';
import {Disc3} from 'lucide-react';
import {artworkURLs} from '../lib/artwork';
import type {Track} from '../lib/sanyu';
export function Artwork({track,className=''}:{track:Track;className?:string}){
 const [attempt,setAttempt]=useState(0),[loaded,setLoaded]=useState(false),[expired,setExpired]=useState(false);
 useEffect(()=>{setAttempt(0);setLoaded(false);setExpired(false);},[track.id]);
 useEffect(()=>{if(loaded)return;const timer=setTimeout(()=>setExpired(true),6000);return()=>clearTimeout(timer);},[track.id,loaded]);
 const urls=artworkURLs(track);
 return <div className={`artwork ${className}`} style={{background:track.color}}>{!expired&&attempt<urls.length?<img src={urls[attempt]} alt={`${track.title} 的封面`} referrerPolicy="no-referrer" onLoad={()=>setLoaded(true)} onError={()=>setAttempt(v=>v+1)} draggable={false}/>:<div className="artwork-fallback"><Disc3 size={52}/><span>{track.title}</span></div>}</div>;
}
