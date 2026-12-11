import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
export default defineConfig({
 plugins:[react(),VitePWA({registerType:'autoUpdate',manifest:false,includeAssets:['icons/*','manifest.json','push-worker.js'],workbox:{importScripts:['badge-worker.js','share-worker.js','push-worker.js'],globPatterns:['**/*.{js,css,html,png,svg,json,ico}'],navigateFallback:'/index.html',cleanupOutdatedCaches:true}})],
 server:{port:5173}
});
