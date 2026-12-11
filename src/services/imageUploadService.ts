import {MAX_IMAGE_SIZE} from '../constants';
const backendUrl=(import.meta.env.VITE_SOCKET_URL||'http://localhost:4000').replace(/\/$/,'');
const ALLOWED_TYPES=new Set(['image/jpeg','image/png','image/webp','image/gif']);
export function validateImageFile(file:File){
 if(!ALLOWED_TYPES.has(file.type))throw new Error('Choose a JPEG, PNG, WebP, or GIF image.');
 if(!file.size)throw new Error('Choose a non-empty image.');
 if(file.size>MAX_IMAGE_SIZE)throw new Error('Images must be 5 MB or smaller.');
}
export async function uploadImage(file:File):Promise<{url:string;publicId:string;attachmentToken:string}>{
 validateImageFile(file);
 const response=await fetch(backendUrl+'/api/upload/image',{method:'POST',headers:{'Content-Type':file.type},body:file,signal:AbortSignal.timeout(45000)});
 if(!response.ok)throw new Error(response.status===413?'Images must be 5 MB or smaller.':response.status===415?'Choose a valid JPEG, PNG, WebP, or GIF image.':'Image upload failed. Try again.');
 const data=await response.json();
 if(typeof data.url!=='string'||typeof data.publicId!=='string'||typeof data.attachmentToken!=='string')throw new Error('Invalid image upload response.');
 const url=new URL(data.url);
 if(url.protocol!=='https:'||url.hostname!=='res.cloudinary.com'||url.port||url.username||url.password)throw new Error('Invalid image upload response.');
 return {url:data.url,publicId:data.publicId,attachmentToken:data.attachmentToken};
}
