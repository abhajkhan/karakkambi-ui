/* Same-origin, local-only inbox; never forwards a share to the network. */
const shareCache='karakkambi-share-v1';
let shareQueue=Promise.resolve();
const shareRedirect=path=>Response.redirect(new URL(path,self.location.origin).href,303);
self.addEventListener('fetch',event=>{
 const url=new URL(event.request.url);
 if(url.origin!==self.location.origin||url.pathname!=='/share-target'||event.request.method!=='POST')return;
 const task=shareQueue.catch(()=>{}).then(async()=>{
  try{
   const size=Number(event.request.headers.get('content-length')||0);
   if(size>11*1024*1024)throw Error('Too large');
   const type=event.request.headers.get('content-type')||'';
   if(!type.startsWith('multipart/form-data;'))throw Error('Invalid share');
   const reader=event.request.body?.getReader();if(!reader)throw Error('Empty share');
   const chunks=[];let bytes=0;
   try{while(true){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>11*1024*1024){await reader.cancel();throw Error('Too large');}chunks.push(value);}}finally{reader.releaseLock();}
   const form=await new Response(new Blob(chunks),{headers:{'Content-Type':type}}).formData();
   const text=[...new Set(['title','text','url'].map(k=>form.get(k)).filter(v=>typeof v==='string'&&v.trim()).map(v=>v.trim()))].join('\n');
   const images=form.getAll('image');
   if(text.length>10000||images.length>1||images.some(v=>!(v instanceof File)||!v.size||v.size>10*1024*1024||!['image/jpeg','image/png','image/webp','image/gif'].includes(v.type))||(!text&&!images.length))throw Error('Unsupported share');
   const cache=await caches.open(shareCache);
   for(const key of await cache.keys())if(Number(new URL(key.url).searchParams.get('at'))<Date.now()-600000)await cache.delete(key);
   const keys=await cache.keys();if(keys.length>=5)throw Error('Inbox full');
   const id=crypto.randomUUID();
   const inbox=new URL('/__shared/'+id,self.location.origin);inbox.searchParams.set('at',String(Date.now()));
   const data=new FormData();data.set('text',text);if(images.length)data.set('image',images[0]);
   await cache.put(inbox.href,new Response(data));
   return shareRedirect('/?share='+id+'&at='+inbox.searchParams.get('at'));
  }catch{return shareRedirect('/?shareError=1');}
 });
 shareQueue=task;event.respondWith(task);
});
