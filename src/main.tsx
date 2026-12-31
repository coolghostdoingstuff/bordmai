import { createRoot } from 'react-dom/client'
import { App } from './App.tsx'
import { sprite } from './art.ts'
import { cardCamera } from './cardCamera.ts'
import type { Reader } from './reader.ts'
import './style.css'

document.body.insertAdjacentHTML('afterbegin', sprite())

/** How the camera went the last time: yes or no; null = never opened. Then it waits for a tap, and none of its 5 MB are fetched before. */
const CAMERA = 'bordmai.camera'
const went = () => {
  try { return localStorage.getItem(CAMERA) } catch { return null }
}
const opened = (works: boolean) => {
  try { localStorage.setItem(CAMERA, works ? 'yes' : 'no') } catch { /* asked again next time */ }
  // From now on the camera also works without a connection.
  if (works) void navigator.serviceWorker?.ready.then((r) => r.active?.postMessage('keep the card reader'))
}

let reader: Reader = cardCamera({
  // Not part of the bundle: its folder carries its own version (vite.config.ts), so its files always fit each other.
  load: () => import(/* @vite-ignore */ new URL(`${import.meta.env.CARD_READER}/reader.mjs`, location.href).href),
  opensItself: went() === 'yes',
  refused: went() === 'no',
  onOpened: opened,
})
const pretend = import.meta.env.DEV && new URLSearchParams(location.search).get('camera')
if (pretend) {
  const { fakeReader } = await import('./fakeReader.ts')
  const fake = fakeReader(pretend === 'fake')
  reader = Object.assign(window, { fake }).fake
}

createRoot(document.getElementById('root')!).render(<App reader={reader} />)

// Opens without a connection, and a new version is taken when no hand is in play: src/sw.js, src/useUpdate.ts.
if (import.meta.env.PROD) void navigator.serviceWorker?.register('/sw.js').catch(() => undefined)
