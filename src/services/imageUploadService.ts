const backendUrl = (import.meta.env.VITE_SOCKET_URL || 'http://localhost:4000').replace(/\/$/, '');
const MAX_IMAGE_SIZE = 10 * 1024 * 1024;
const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

export async function uploadImage(file: File): Promise<{ url: string; publicId: string; attachmentToken?: string }> {
  if (!ALLOWED_TYPES.has(file.type)) throw new Error('Choose a JPEG, PNG, WebP, or GIF image.');
  if (file.size > MAX_IMAGE_SIZE) throw new Error('Images must be 10 MB or smaller.');
  const publicId = `image_${Date.now()}_${Math.random().toString(36).slice(2, 11)}`;
  const timestamp = Math.floor(Date.now() / 1000);
  const signatureResponse = await fetch(`${backendUrl}/api/upload/image-signature`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ publicId, timestamp, noOverwrite: true })
  });
  if (!signatureResponse.ok) throw new Error('Could not prepare image upload. Try again.');
  const signature = await signatureResponse.json();
  const formData = new FormData();
  formData.append('file', file);
  formData.append('api_key', signature.api_key);
  formData.append('timestamp', String(signature.timestamp));
  formData.append('signature', signature.signature);
  formData.append('public_id', signature.public_id);
  if (signature.overwrite === false) formData.append('overwrite', 'false');
  formData.append('folder', 'chat_images');
  formData.append('transformation', signature.transformation);
  const response = await fetch(`https://api.cloudinary.com/v1_1/${signature.cloud_name}/image/upload`, { method: 'POST', body: formData });
  if (!response.ok) throw new Error('Image upload failed. Try again.');
  const uploaded = await response.json();
  if (uploaded.resource_type !== 'image' || !uploaded.secure_url || !uploaded.public_id) throw new Error('Cloudinary returned an invalid image.');
  return { url: uploaded.secure_url as string, publicId: uploaded.public_id as string, attachmentToken: typeof signature.attachmentToken==='string'?signature.attachmentToken:undefined };
}
