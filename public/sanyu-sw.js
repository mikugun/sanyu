/* Disposable offline shell and cover cache; user records live in IndexedDB. */
const SHELL='sanyu-shell-v030',COVERS='sanyu-covers-v030',LIMIT=5*1024*1024;
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const name of await caches.keys())if(name.startsWith('sanyu-shell-')&&name!==SHELL||name.startsWith('sanyu-covers-')&&name!==COVERS)await caches.delete(name);
 await self.clients.claim();
})()));
function shellURL(url){return url.origin===self.location.origin&&(url.pathname==='/'||/\.(js|css|svg)$/.test(url.pathname))&&!url.pathname.startsWith('/library/');}
async function trimCovers(){
 const cache=await caches.open(COVERS),shell=await caches.open(SHELL);let bytes=0;
 for(const request of await shell.keys()){const response=await shell.match(request);bytes+=(await response.arrayBuffer()).byteLength;}
 const entries=[];for(const request of await cache.keys()){const response=await cache.match(request);const size=(await response.arrayBuffer()).byteLength;bytes+=size;entries.push({request,size});}
 for(const entry of entries){if(bytes<=LIMIT)break;await cache.delete(entry.request);bytes-=entry.size;}
}
self.addEventListener('message',event=>{
 if(event.data?.type!=='CACHE_SHELL'||!Array.isArray(event.data.urls))return;
 event.waitUntil((async()=>{const cache=await caches.open(SHELL);for(const path of event.data.urls.slice(0,100)){try{const url=new URL(path,self.location.origin);if(!shellURL(url))continue;const response=await fetch(url,{cache:'reload'});if(response.ok)await cache.put(url,response);}catch{}}await trimCovers();})());
});
self.addEventListener('fetch',event=>{
 const request=event.request,url=new URL(request.url);if(request.method!=='GET')return;
 if(request.mode==='navigate'&&url.origin===self.location.origin){
  event.respondWith((async()=>{try{const response=await fetch(request);if(response.ok){const cache=await caches.open(SHELL);await cache.put('/',response.clone());}return response;}catch{const saved=await caches.match('/',{cacheName:SHELL});return saved??new Response('请联网打开三余，下载第一期内容。',{status:503,headers:{'Content-Type':'text/plain;charset=utf-8'}});}})());return;
 }
 if(shellURL(url)&&url.pathname!=='/'){
  event.respondWith((async()=>{const cache=await caches.open(SHELL);const saved=await cache.match(request);if(saved)return saved;const response=await fetch(request);if(response.ok)await cache.put(request,response.clone());return response;})());return;
 }
 // Opaque responses have unknown storage costs; do not retain them or any audio.
 if(request.destination==='image'&&(url.origin!==self.location.origin||url.pathname.startsWith('/covers/'))){
  event.respondWith((async()=>{const cache=await caches.open(COVERS),saved=await cache.match(request);if(saved)return saved;try{const response=await fetch(request.url,{mode:'cors',credentials:'omit'});if(response.ok){await cache.put(request,response.clone());await trimCovers();}return response;}catch{return fetch(request);}})());
 }
});
