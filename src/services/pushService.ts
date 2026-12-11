import {clearAppBadge} from './appBadge';
const base=(import.meta.env.VITE_SOCKET_URL||'http://localhost:4000').replace(/\/$/,'')+'/api/push';
const prefsKey='karakkambi.push.preferences';
export const savedPreferences=():PushPrefs|null=>{try{return JSON.parse(localStorage.getItem(prefsKey)||'null')}catch{return null}};
export const foregroundToken=()=>localStorage.getItem(storageKey);
const storageKey='karakkambi.push.token';
export type PushPrefs={frequency:'grouped'|'activity';quiet:boolean;offset:number;preview?:boolean};
export const supported=()=>window.isSecureContext&&'serviceWorker'in navigator&&'PushManager'in window&&'Notification'in window;
async function registration(){const reg=await navigator.serviceWorker.getRegistration();if(!reg?.active)throw new Error('Open the installed app again after it finishes updating.');return reg;}
function keyBytes(key:string){const padded=key.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(key.length/4)*4,'=');return Uint8Array.from(atob(padded),c=>c.charCodeAt(0));}
function token(){let t=localStorage.getItem(storageKey);if(!t){t=Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');localStorage.setItem(storageKey,t);}return t;}
async function request(path:string,data?:unknown){const response=await fetch(base+path,{method:data===undefined?'GET':'POST',headers:data===undefined?{}:{'Content-Type':'application/json'},body:data===undefined?undefined:JSON.stringify(data),signal:AbortSignal.timeout(15000)});if(!response.ok)throw new Error('Notification service unavailable. Try again.');return response.json();}
export async function currentSubscription(){return supported()?(await registration()).pushManager.getSubscription():null;}
export async function enablePush(prefs:PushPrefs){
 if(!supported())throw new Error('Notifications are unavailable in this browser. On iPhone, install to Home Screen first.');
 const permission=await Notification.requestPermission();if(permission!=='granted')throw new Error('Notification permission was not granted.');
 const config=await request('/key');const reg=await registration();let sub=await reg.pushManager.getSubscription();
 const created=!sub;if(!sub)sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:keyBytes(config.publicKey)});
 try{await request('/subscribe',{subscription:sub.toJSON(),token:token(),preferences:prefs});}catch(e){if(created)await sub.unsubscribe();throw e;}
 localStorage.setItem(prefsKey,JSON.stringify(prefs));window.dispatchEvent(new Event('karakkambi:push-change'));
 return sub;
}
export async function disablePush(){await clearAppBadge();const sub=await currentSubscription();if(!sub)return;const t=localStorage.getItem(storageKey);try{if(t)await request('/unsubscribe',{endpoint:sub.endpoint,token:t});}finally{await sub.unsubscribe();localStorage.removeItem(storageKey);localStorage.removeItem(prefsKey);window.dispatchEvent(new Event('karakkambi:push-change'));}}
