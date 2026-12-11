/* Loaded by the existing Workbox-generated service worker. */
self.addEventListener('push',event=>{
 event.waitUntil((async()=>{
  // Older servers and malformed payloads retain the generic alert.
  let payload;try{payload=event.data?.json()}catch{/* generic fallback */}
  const preview=payload?.type==='chat'&&typeof payload.preview==='string'?Array.from(payload.preview.trim()).slice(0,121).join(''):'';
  const count=Number.isSafeInteger(payload?.count)&&payload.count>1&&payload.count<=999?payload.count:1;
  await self.registration.showNotification('Karakkambi 👻',{
   body:preview?(count>1?`${count} new messages · ${preview}`:preview):'Dhe, kambi active aayi! New messages in the chatroom.',
   icon:'/icons/icon-192.png',
   badge:'/icons/badge-monochrome.png', // The small status bar/panel icon (Transparent + White only!)   
   tag:'karakkambi-chat',renotify:false,data:{url:'/'}
  });
  await changeBadge(true);
 })());
});
self.addEventListener('notificationclick',event=>{
 event.notification.close();
 event.waitUntil((async()=>{
  await changeBadge(false);
  const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true});
  const existing=windows.find(client=>new URL(client.url).origin===self.location.origin);
  if(existing){await existing.focus();return;}
  await self.clients.openWindow('/');
 })());
});
