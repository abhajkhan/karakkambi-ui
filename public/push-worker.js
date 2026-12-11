/* Loaded by the existing Workbox-generated service worker. */
self.addEventListener('push',event=>{
 event.waitUntil((async()=>{
  // No previews: anonymous chat text never appears on a lock screen.
  await self.registration.showNotification('Karakkambi 👻',{
   body:'Dhe, kambi active aayi! New messages in the chatroom.',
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
