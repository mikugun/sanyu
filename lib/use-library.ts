"use client";
import { useCallback, useEffect, useState } from 'react';
import type { SavedState } from './sanyu';
import { ensureLibrary, initializeLibrary, listenLibrary, savePreferences } from './library';
import { readState } from './library-db';
import type { LibraryState } from './library-types';

export function useLibrary(date:string){
  const [state,setState]=useState<LibraryState|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState('');
  const refresh=useCallback(async(force=false)=>{
    setError('');try{const existing=await initializeLibrary();setState(existing);if(existing.snapshots[date])setLoading(false);const result=await ensureLibrary(date,force);setState(result??null);return result;}catch(e){setError(e instanceof Error?e.message:'无法读取本地记录');}finally{setLoading(false);}
  },[date]);
  useEffect(()=>{let active=true;const stop=listenLibrary(()=>{void readState().then(s=>{if(active&&s){setState(s);if(s.snapshots[date])setLoading(false);}}).catch(e=>{if(active)setError(String(e));});});void refresh();const online=()=>void refresh();addEventListener('online',online);return()=>{active=false;stop();removeEventListener('online',online);};},[refresh,date]);
  useEffect(()=>{const timer=setInterval(()=>void refresh(),6*60*60*1000);return()=>clearInterval(timer);},[refresh]);
  const updateSaved=useCallback((updater:SavedState|((s:SavedState)=>SavedState))=>{
    void savePreferences(s=>typeof updater==='function'?updater(s):updater).catch(e=>setError(e instanceof Error?e.message:'保存失败'));
  },[]);
  return {state,loading,error,refresh,updateSaved};
}
