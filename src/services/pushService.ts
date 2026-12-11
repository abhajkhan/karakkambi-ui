import {clearAppBadge} from './appBadge';
const base=(import.meta.env.VITE_SOCKET_URL||'http://localhost:4000').replace(/\/$/,'')+'/api/push';
const prefsKey='karakkambi.push.preferences',storageKey='karakkambi.push.token';
export type PushPrefs={frequency:'grouped'|'activity';quiet:boolean;offset:number};
export const savedPreferences=():PushPrefs|null=>{try{return JSON.parse(localStorage.getItem(prefsKey)||'null')}catch{return null}};
export const foregroundToken=()=>{try{return localStorage.getItem(storageKey)}catch{return null}};
export const supported=()=>window.isSecureContext&&'serviceWorker'in navigator&&'PushManager'in window&&'Notification'in window;
async function registration(){
 const existing=await navigator.serviceWorker.getRegistration();
 if(existing?.active)return existing;
 let timeout:ReturnType<typeof setTimeout>|undefined;
 try{return await Promise.race([navigator.serviceWorker.ready,new Promise<never>((_,reject)=>{timeout=setTimeout(()=>reject(new Error('App service worker is not ready. Reload the installed app.')),10000)})]);}finally{clearTimeout(timeout);}
}
function keyBytes(key:string){const padded=key.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(key.length/4)*4,'=');const bytes=Uint8Array.from(atob(padded),c=>c.charCodeAt(0));if(bytes.length!==65||bytes[0]!==4)throw new Error('Invalid notification server key.');return bytes;}
function token(){let t=foregroundToken();if(!t){t=Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');localStorage.setItem(storageKey,t);}return t;}
class PushError extends Error{constructor(message:string,readonly status:number){super(message)}}
async function request(path:string,data?:unknown){
 const response=await fetch(base+path,{method:data===undefined?'GET':'POST',headers:data===undefined?{}:{'Content-Type':'application/json'},body:data===undefined?undefined:JSON.stringify(data),signal:AbortSignal.timeout(20000),cache:'no-store'});
 if(!response.ok)throw new PushError(response.status===503?'Notifications are not configured on this backend (VAPID).':response.status===404?'Notification API is missing on this backend.':response.status===403||response.status===409?'Subscription needs to be renewed.':response.status===429?'Too many requests. Try again shortly.':response.status===400?'The backend rejected this push subscription.':'Notification service unavailable. Try again.',response.status);
 return response.json();
}
export async function currentSubscription(){return supported()?(await registration()).pushManager.getSubscription():null;}
async function registerSubscription(prefs:PushPrefs){
 const config=await request('/key'),key=keyBytes(config.publicKey),reg=await registration();
 let sub=await reg.pushManager.getSubscription();
 const previous=sub?.options.applicationServerKey;
 if(sub&&(!foregroundToken()||!previous||!new Uint8Array(previous).every((v,i)=>v===key[i])||previous.byteLength!==key.byteLength)){await sub.unsubscribe();sub=null;}
 const subscribe=()=>reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key});
 let created=!sub;if(!sub)sub=await subscribe();
 try{
  try{await request('/subscribe',{subscription:sub.toJSON(),token:token(),preferences:prefs});}
  catch(e){if(!(e instanceof PushError)||![403,409].includes(e.status)||created)throw e;await sub.unsubscribe();sub=await subscribe();created=true;await request('/subscribe',{subscription:sub.toJSON(),token:token(),preferences:prefs});}
 }catch(e){if(created)await sub.unsubscribe();throw e;}
 localStorage.setItem(prefsKey,JSON.stringify(prefs));window.dispatchEvent(new Event('karakkambi:push-change'));return sub;
}
let pending:Promise<PushSubscription>|null=null;
function register(prefs:PushPrefs){if(pending)return pending;pending=registerSubscription(prefs).finally(()=>{pending=null});return pending;}
export async function enablePush(prefs:PushPrefs){
 if(!supported())throw new Error('Notifications are unavailable in this browser. On iPhone, install to Home Screen first.');
 const permission=await Notification.requestPermission();if(permission!=='granted')throw new Error('Notification permission was not granted. Check system settings.');
 return register(prefs);
}
export async function renewPush(){const prefs=savedPreferences();if(!prefs||!supported()||Notification.permission!=='granted')return null;return register({...prefs,offset:new Date().getTimezoneOffset()});}
export async function testLocalPush(){
 if(!supported()||Notification.permission!=='granted')throw new Error('Enable notifications first.');
 const reg=await registration();await reg.showNotification('Karakkambi 👻',{body:'Notification display test — no message was sent.',icon:'/icons/icon-512.png',badge:'/icons/badge-monochrome.png',tag:'karakkambi-test',data:{url:'/'}});
}
export async function disablePush(){if(pending)await pending.catch(()=>{});await clearAppBadge();const sub=await currentSubscription(),t=foregroundToken();try{if(sub&&t)await request('/unsubscribe',{endpoint:sub.endpoint,token:t});}finally{if(sub)await sub.unsubscribe();localStorage.removeItem(storageKey);localStorage.removeItem(prefsKey);window.dispatchEvent(new Event('karakkambi:push-change'));}}
