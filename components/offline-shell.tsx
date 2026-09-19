"use client";
import { useEffect } from 'react';

export function OfflineShell(){
  useEffect(()=>{
    // Never cache Vite's development modules or HMR connections.
    if(process.env.NODE_ENV!=='production'||!('serviceWorker' in navigator))return;
    let alive=true;
    void navigator.serviceWorker.register('/sanyu-sw.js',{scope:'/',updateViaCache:'none'}).then(async()=>{
      const registration=await navigator.serviceWorker.ready;if(!alive)return;
      const resources=performance.getEntriesByType('resource').map(r=>r.name).filter(name=>{const u=new URL(name);return u.origin===location.origin&&/\.(?:js|css)(?:\?|$)/.test(u.pathname);});
      registration.active?.postMessage({type:'CACHE_SHELL',urls:['/',...resources]});
    }).catch(()=>{/* Online reading remains available if offline storage is blocked. */});
    return()=>{alive=false;};
  },[]);
  return null;
}
