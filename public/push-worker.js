/* Loaded by the existing Workbox-generated service worker. */
self.addEventListener('push',event=>{
 event.waitUntil((async()=>{
  // No previews: anonymous chat text never appears on a lock screen.
  const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true});
  if(windows.some(client=>client.visibilityState==='visible'))return;
  await self.registration.showNotification('Karakkambi 👻',{
   body:'Dhe, kambi active aayi! New messages in the chatroom.',
   icon:'/icons/karakkambi.svg',badge:'/icons/karakkambi.svg',
   tag:'karakkambi-chat',renotify:false,data:{url:'/'}
  });
 })());
});
self.addEventListener('notificationclick',event=>{
 event.notification.close();
 event.waitUntil((async()=>{
  const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true});
  const existing=windows.find(client=>new URL(client.url).origin===self.location.origin);
  if(existing){await existing.focus();return;}
  await self.clients.openWindow('/');
 })());
});
