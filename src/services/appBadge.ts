export async function clearAppBadge(){
 try{
  const registration=await navigator.serviceWorker?.getRegistration();
  registration?.active?.postMessage({type:'CLEAR_APP_BADGE'});
  if(typeof navigator.clearAppBadge==='function')await navigator.clearAppBadge();
 }catch{/* unsupported or unavailable */}
}
export function observeBadge(){
 const clear=()=>{if(document.visibilityState==='visible')void clearAppBadge();};
 document.addEventListener('visibilitychange',clear);window.addEventListener('focus',clear);
 navigator.serviceWorker?.addEventListener('controllerchange',clear);clear();
 return ()=>{document.removeEventListener('visibilitychange',clear);window.removeEventListener('focus',clear);navigator.serviceWorker?.removeEventListener('controllerchange',clear);};
}
