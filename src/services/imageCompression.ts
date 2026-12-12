import {MAX_IMAGE_SIZE} from '../constants';

const types=new Set(['image/jpeg','image/png','image/webp','image/gif']);
const maxEdge=1920;
const maxPixels=32_000_000;
export function validateImageFile(file:Blob){
 if(!types.has(file.type))throw new Error('Choose a JPEG, PNG, WebP, or GIF image.');
 if(!file.size)throw new Error('Choose a non-empty image.');
 if(file.size>MAX_IMAGE_SIZE)throw new Error('Images must be 5 MB or smaller.');
}
function encode(canvas:HTMLCanvasElement,type:string,quality?:number):Promise<Blob|null>{
 return new Promise(resolve=>canvas.toBlob(resolve,type,quality));
}
// GIF and animated PNG/WebP must not be flattened by canvas.
async function animated(file:Blob){
 if(file.type==='image/gif')return true;
 if(file.type!=='image/png'&&file.type!=='image/webp')return false;
 const view=new DataView(await file.arrayBuffer());
 const tag=(offset:number)=>String.fromCharCode(...new Uint8Array(view.buffer,offset,4));
 if(file.type==='image/png'){
  for(let p=8;p+12<=view.byteLength;){
   const n=view.getUint32(p),kind=tag(p+4);if(kind==='acTL')return true;
   if(n>view.byteLength-p-12)break;p+=n+12;
  }
 }else{
  for(let p=12;p+8<=view.byteLength;){
   const kind=tag(p),n=view.getUint32(p+4,true);
   if(kind==='ANIM'||kind==='ANMF'||(kind==='VP8X'&&n>=1&&p+8<view.byteLength&&(view.getUint8(p+8)&2)))return true;
   if(n>view.byteLength-p-8)break;p+=8+n+(n%2);
  }
 }
 return false;
}
export async function optimizeImage(file:File):Promise<Blob>{
 validateImageFile(file);
 if(await animated(file))return file;
 const url=URL.createObjectURL(file),image=new Image();
 try{
  image.src=url;
  await image.decode();
  const w=image.naturalWidth,h=image.naturalHeight;
  if(!w||!h||w*h>maxPixels)throw new Error('Image dimensions are too large. Resize the image and try again.');
  const ratio=Math.min(1,maxEdge/Math.max(w,h)),canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(w*ratio));canvas.height=Math.max(1,Math.round(h*ratio));
  try{
   const ctx=canvas.getContext('2d');if(!ctx)throw new Error('Image compression unavailable.');
   ctx.imageSmoothingQuality='high';ctx.drawImage(image,0,0,canvas.width,canvas.height);
   const webp=await encode(canvas,'image/webp',0.90);
   // Unsupported WebP encoders can silently produce PNG. Keep alpha for non-JPEG inputs.
   const candidate=webp?.type==='image/webp'?webp:await encode(canvas,file.type==='image/jpeg'?'image/jpeg':'image/png',0.92);
   if(!candidate||!candidate.size||candidate.size>MAX_IMAGE_SIZE||candidate.size>=file.size)return file;
   validateImageFile(candidate);return candidate;
  }finally{canvas.width=0;canvas.height=0;}
 }finally{URL.revokeObjectURL(url);}
}
