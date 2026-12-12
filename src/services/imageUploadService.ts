import {optimizeImage} from './imageCompression';
export {validateImageFile} from './imageCompression';
const backendUrl=(import.meta.env.VITE_SOCKET_URL||'http://localhost:4000').replace(/\/$/,'');
export async function uploadImage(file:File):Promise<{url:string;publicId:string;attachmentToken:string}>{
 const optimized=await optimizeImage(file);
 const response=await fetch(backendUrl+'/api/upload/image',{method:'POST',headers:{'Content-Type':optimized.type},body:optimized,signal:AbortSignal.timeout(45000)});
 if(!response.ok)throw new Error(response.status===413?'Images must be 5 MB or smaller.':response.status===415?'Choose a valid JPEG, PNG, WebP, or GIF image.':response.status===429?'Too many uploads. Try again later.':response.status===503?'Image service busy or unavailable. Try again shortly.':response.status===502?'Image storage failed. Try again.':response.status===404||response.status===410?'Image upload service needs an update.':'Image upload failed. Try again.');
 const data=await response.json();
 if(typeof data.url!=='string'||typeof data.publicId!=='string'||typeof data.attachmentToken!=='string')throw new Error('Invalid image upload response.');
 const url=new URL(data.url);
 if(url.protocol!=='https:'||url.hostname!=='res.cloudinary.com'||url.port||url.username||url.password)throw new Error('Invalid image upload response.');
 return {url:data.url,publicId:data.publicId,attachmentToken:data.attachmentToken};
}
