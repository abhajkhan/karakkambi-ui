export type SharedDraft={text:string;image?:File};
export async function readSharedDraft():Promise<SharedDraft|null>{
 const url=new URL(location.href),id=url.searchParams.get('share'),at=url.searchParams.get('at'),error=url.searchParams.has('shareError');
 if(!id&&!error)return null;
 url.searchParams.delete('share');url.searchParams.delete('at');url.searchParams.delete('shareError');
 if(error){history.replaceState(null,'',url);throw new Error('Could not receive share. Choose one supported image (up to 5 MB) or text.');}
 if(!id||! /^[a-f0-9-]{36}$/.test(id)||!at||!/^\d{13}$/.test(at)||Date.now()-Number(at)>600000){history.replaceState(null,'',url);throw new Error('Shared content expired. Share it again.');}
 const cache=await caches.open('karakkambi-share-v1'),key=new URL('/__shared/'+id,location.origin);key.searchParams.set('at',at);
 const response=await cache.match(key.href);if(!response){history.replaceState(null,'',url);throw new Error('Shared content unavailable. Share it again.');}
 const data=await response.formData();const consumed=await cache.delete(key.href);history.replaceState(null,'',url);if(!consumed)throw new Error('Shared content already opened. Share it again.');
 const image=data.get('image');if(image instanceof File&&image.size>5*1024*1024)throw new Error('Images must be 5 MB or smaller.');return {text:String(data.get('text')||'').replace(/\r\n/g,'\n'),image:image instanceof File?image:undefined};
}
// A single consumer promise prevents React StrictMode from consuming twice.
let pending:Promise<SharedDraft|null>|undefined;
export function consumeShare(){return pending??=(readSharedDraft());}
