const badgeCache='karakkambi-badge-v1',badgeKey=new URL('/__badge_count',self.location.origin).href;
let badgeQueue=Promise.resolve();
function changeBadge(increment){
 const task=badgeQueue.catch(()=>{}).then(async()=>{
  const cache=await caches.open(badgeCache);
  const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true});
  const active=windows.some(c=>c.visibilityState==='visible'&&c.focused);
  const old=await cache.match(badgeKey);
  const previous=Number(await old?.text());
  const count=increment&&!active?Math.min(99,(Number.isSafeInteger(previous)&&previous>=0?previous:0)+1):0;
  await cache.put(badgeKey,new Response(String(count)));
  if(count&&typeof self.navigator.setAppBadge==='function')await self.navigator.setAppBadge(count);
  else if(!count&&typeof self.navigator.clearAppBadge==='function')await self.navigator.clearAppBadge();
 });
 badgeQueue=task;return task.catch(()=>{});
}
self.addEventListener('message',event=>{
 if(event.data?.type==='CLEAR_APP_BADGE'&&event.source?.url&&new URL(event.source.url).origin===self.location.origin)event.waitUntil(changeBadge(false));
});
