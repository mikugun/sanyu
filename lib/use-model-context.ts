"use client";
import {useEffect,useRef} from 'react';
import {type ContentKind,type DailyEdition,type SavedState,kinds} from './sanyu';

type ModelTool={name:string;title:string;description:string;inputSchema:object;annotations:{readOnlyHint:boolean;untrustedContentHint:boolean};execute:(input:unknown)=>unknown|Promise<unknown>};
type ModelDocument=Document&{modelContext?:{registerTool:(tool:ModelTool,options:{signal:AbortSignal})=>void|Promise<void>}};

// An optional browser capability. Unsupported browsers keep the same user experience.
export function useModelContext(edition:DailyEdition,state:SavedState,save:(kind:ContentKind,wanted:boolean)=>void,ready:boolean){
 const latest=useRef({edition,state,save});latest.current={edition,state,save};
 useEffect(()=>{
  if(!ready)return;const context=(document as ModelDocument).modelContext;if(!context?.registerTool)return;
  const lifecycle=new AbortController();
  const tools:ModelTool[]=[{
   name:'read_current_edition',title:'读取当前一期',description:'读取当前日期的一句、一曲、一文及收藏状态，不切换页面或播放音乐。',
   inputSchema:{type:'object',properties:{},additionalProperties:false},annotations:{readOnlyHint:true,untrustedContentHint:true},
   execute(input){if(!input||typeof input!=='object'||Object.keys(input).length)throw new Error('Expected an empty object.');const {edition:e,state:s}=latest.current;return {date:e.date,quote:e.quote,music:e.music,article:e.article,favorites:s.favorites.map(f=>f.id)};},
  },{
   name:'set_current_content_saved',title:'收藏或取消收藏',description:'收藏或取消收藏当前一期指定类型的内容，记录仅保存在当前浏览器。',
   inputSchema:{type:'object',properties:{kind:{type:'string',enum:kinds},saved:{type:'boolean'}},required:['kind','saved'],additionalProperties:false},annotations:{readOnlyHint:false,untrustedContentHint:false},
   async execute(input){if(!input||typeof input!=='object')throw new Error('Expected an object.');const v=input as {kind:ContentKind;saved:boolean};if(!kinds.includes(v.kind)||typeof v.saved!=='boolean'||Object.keys(v).some(k=>!['kind','saved'].includes(k)))throw new Error('Invalid content kind or saved state.');const id=latest.current.edition[v.kind].id;latest.current.save(v.kind,v.saved);await new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())));return {id,saved:latest.current.state.favorites.some(f=>f.id===id)};},
  }];
  for(const tool of tools){try{void Promise.resolve(context.registerTool(tool,{signal:lifecycle.signal})).catch(()=>{});}catch{/* Optional capability; no change to the visible app. */}}
  return()=>lifecycle.abort();
 },[ready]);
}
