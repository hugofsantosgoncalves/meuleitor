const CACHE='meuleitor-v6.4.0-import-iphone';
const SHELL=[
 './','./index.html','./manifest.webmanifest',
 './css/app.css?v=6.4.0','./js/db.js','./js/app.js?v=6.4.0',
 './icons/icon-192.png','./icons/icon-512.png','./icons/apple-touch-icon.png'
];
const VENDOR=[
 'https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js',
 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js',
 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js',
 'https://cdn.jsdelivr.net/npm/mammoth@1.11.0/mammoth.browser.min.js',
 'https://cdn.jsdelivr.net/npm/epubjs@0.3.93/dist/epub.min.js',
 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js'
];
self.addEventListener('install',event=>{event.waitUntil((async()=>{const c=await caches.open(CACHE);await c.addAll(SHELL);for(const url of VENDOR){try{await c.add(url);}catch(e){console.warn('vendor cache',url,e);}}await self.skipWaiting();})());});
self.addEventListener('activate',event=>{event.waitUntil((async()=>{for(const k of await caches.keys())if(k!==CACHE)await caches.delete(k);await self.clients.claim();})());});
self.addEventListener('fetch',event=>{
 if(event.request.method!=='GET')return;
 if(event.request.mode==='navigate'){
   event.respondWith((async()=>{try{const fresh=await fetch(event.request,{cache:'no-store'});const c=await caches.open(CACHE);c.put('./index.html',fresh.clone()).catch(()=>{});return fresh;}catch{return (await caches.match('./index.html'))||(await caches.match('./'));}})());
   return;
 }
 event.respondWith((async()=>{const cached=await caches.match(event.request);if(cached)return cached;try{const r=await fetch(event.request);if(r&&(['basic','cors','opaque'].includes(r.type)||r.ok)){const c=await caches.open(CACHE);c.put(event.request,r.clone()).catch(()=>{});}return r;}catch(e){throw e;}})());
});
