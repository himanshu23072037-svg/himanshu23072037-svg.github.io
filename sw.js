self.addEventListener('install',()=>self.skipWaiting())
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()))
self.addEventListener('fetch',e=>{if(e.request.mode==='navigate')e.respondWith(fetch(e.request).catch(()=>new Response('<h2>StudyOrbit</h2>Reconnect to load your timer. Your saved start time is kept.<p><a href="./">Retry</a></p>',{headers:{'Content-Type':'text/html'}})))})
