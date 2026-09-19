interface NativeBridge { request(id:string,method:string,payload:string):void }
declare global { interface Window { SanyuAndroid?:NativeBridge; __sanyuNativeResult?:(id:string,result:string)=>void } }
const pending=new Map<string,{resolve:(value:any)=>void;reject:(reason:Error)=>void;timer:ReturnType<typeof setTimeout>}>();
let sequence=0;
export const isNativeApp=()=>typeof window!=='undefined'&&!!window.SanyuAndroid;
export const contentAvailable=()=>isNativeApp()||navigator.onLine;
export function nativeRequest<T=unknown>(method:string,payload:unknown={}):Promise<T>{
 if(!isNativeApp())return Promise.reject(new Error('此操作需要安卓版'));
 window.__sanyuNativeResult=(id,result)=>{const p=pending.get(id);if(!p)return;pending.delete(id);clearTimeout(p.timer);try{const value=JSON.parse(result);if(value.error)p.reject(new Error(value.error));else p.resolve(value.data);}catch{p.reject(new Error('无法读取安卓返回结果'));}};
 return new Promise((resolve,reject)=>{const id=String(++sequence);const timer=setTimeout(()=>{pending.delete(id);reject(new Error('操作已超时，请重试'));},180000);pending.set(id,{resolve,reject,timer});window.SanyuAndroid!.request(id,method,JSON.stringify(payload));});
}
