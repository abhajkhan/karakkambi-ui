import {defineConfig} from '@playwright/test';
const qa='https://qa-karakkambi-backend.onrender.com';
if(process.env.VITE_SOCKET_URL!==qa)throw new Error('Browser tests must target the approved QA backend, never production. Build with VITE_SOCKET_URL='+qa);
export default defineConfig({testDir:'./tests/browser',timeout:120000,expect:{timeout:20000},workers:1,retries:0,reporter:'list',use:{baseURL:'http://localhost:5173',browserName:'chromium',channel:'chromium',launchOptions:{args:['--disable-dev-shm-usage']},trace:'retain-on-failure'},webServer:{command:'pnpm preview --host localhost --port 5173 --strictPort',url:'http://localhost:5173',reuseExistingServer:false,timeout:30000}});
