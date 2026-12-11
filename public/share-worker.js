/* Same-origin, local-only inbox; never forwards a share to the network. */
const shareCache='karakkambi-share-v1';
self.addEventListener('fetch',event=>{
 const url=new URL(event.request.url);
 if(url.origin!==self.location.origin||url.pathname!=='/share-target'||event.request.method!=='POST')return;
 event.respondWith((async()=>{
  try{
   const size=Number(event.request.headers.get('content-length')||0);
   if(size>11*1024*1024)throw Error('Too large');
   const form=await event.request.formData();
   const text=[...new Set(['title','text','url'].map(k=>form.get(k)).filter(v=>typeof v==='string'&&v.trim()).map(v=>v.trim()))].join('\n');
   const images=form.getAll('image').filter(v=>v instanceof File&&v.size);
   if(text.length>10000||images.length>1||images.some(v=>v.size>10*1024*1024||!['image/jpeg','image/png','image/webp','image/gif'].includes(v.type))||(!text&&!images.length))throw Error('Unsupported share');
   const cache=await caches.open(shareCache);
   for(const key of await cache.keys())if(Number(new URL(key.url).searchParams.get('at'))<Date.now()-600000)await cache.delete(key);
   const keys=await cache.keys();if(keys.length>=5)throw Error('Inbox full');
   const id=crypto.randomUUID();
   const inbox=new URL('/__shared/'+id,self.location.origin);inbox.searchParams.set('at',String(Date.now()));
   const data=new FormData();data.set('text',text);if(images.length)data.set('image',images[0]);
   await cache.put(inbox.href,new Response(data));
   return Response.redirect('/?share='+id+'&at='+inbox.searchParams.get('at'),303);
  }catch{return Response.redirect('/?shareError=1',303);}
 })());
});
