// The app opens without a connection. vite.config.ts fills in the version and the lists of our own files.
const NAME = 'bordmai-VERSION'
const OURS = FILES
// The card reader, about 16 MB: kept only once the camera has worked. Its folder has its own version in the name.
const READER = CAMERA
const READER_NAME = READER[0].split('/')[1]

// All files or none.
const keep = (name, files, cache) => caches.open(name).then((c) => c.addAll(files.map((f) => new Request(f, { cache }))))
const hasReader = () => caches.match(READER[0], { cacheName: READER_NAME })
const isReader = (name) => name.startsWith('card-reader-')

// Then the new version takes over at once: a page in play has all it runs on already, and opens again when the hand is
// over (useUpdate.ts). Who uses the camera gets a new card reader together with the app that asks for it.
self.addEventListener('install', (e) => {
  const camera = async () => {
    if ((await caches.keys()).some(isReader) && !(await hasReader())) await keep(READER_NAME, READER, 'reload')
  }
  e.waitUntil(Promise.all([keep(NAME, OURS, 'reload'), camera()]).then(() => self.skipWaiting()))
})
// The version before stays, for a page that is still open and asks for one of its files. The old card reader goes.
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((names) => {
    const others = names.filter((name) => name.startsWith('bordmai-') && name !== NAME)
    return Promise.all([...others.slice(0, -1), ...names.filter((name) => isReader(name) && name !== READER_NAME)].map((name) => caches.delete(name)))
  }))
})
// The camera has worked (main.tsx). The browser has just fetched the files itself, so they mostly come from its own store.
self.addEventListener('message', (e) => {
  if (e.data === 'keep the card reader') e.waitUntil(hasReader().then((has) => has || keep(READER_NAME, READER, 'default')))
})
self.addEventListener('fetch', (e) => {
  const { method, mode, url } = e.request, { origin, pathname } = new URL(url)
  if (method !== 'GET' || origin !== self.location.origin) return
  const file = mode === 'navigate' && (pathname === '/' || pathname === '/index.html') ? '/index.html' : pathname
  const ours = async () => (await caches.match(file, { cacheName: NAME })) ?? (await caches.match(file)) ?? fetch(e.request)
  if (OURS.includes(file) || pathname.startsWith('/assets/') || pathname.startsWith('/card-reader-')) e.respondWith(ours())
})
