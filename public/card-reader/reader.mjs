// Reads the cards in my hand from the rear camera. Pictures go to a worker on this phone and nowhere else.
// Interface and states: reader.d.mts. How it reads: core.mjs. Training and numbers: training/README.md, docs/camera.md.
import { FRAME_H, FRAME_W, Watch } from "./core.mjs";

const MIN_FRAME_MS = 70; // no more than about 14 pictures per second: enough, and the phone stays cool
const SILENT = 5000; // no answer for so long: the worker is dead
const STILL = 1500, FIRST = 3000; // the picture stands still, or the first one has not come, for so long: do something
const STEADY = 10000; // it stops again this soon after the camera was opened again: give up

/** The upright 3:4 middle of the video that is read. */
function region(video) {
  const { videoWidth: w, videoHeight: h } = video, rw = Math.min(w, (h * 3) / 4), rh = (rw * 4) / 3;
  return [(w - rw) / 2, (h - rh) / 2, rw, rh];
}

let worker, loaded, frames = 0; // one worker for the life of the page: a second one costs memory on a phone
let size; // how tall my cards were, also for the next opening
/** The next try starts afresh. */
const drop = () => { worker.terminate(); loaded = undefined; };
export function warmUp() {
  loaded ??= new Promise((ok, no) => {
    worker = new Worker(new URL("./worker.mjs", import.meta.url), { type: "module" });
    worker.onmessage = ({ data }) => (data.ready ? ok() : no(new Error(data.failed)));
    worker.onerror = (e) => no(new Error(e.message));
  });
  loaded.catch(drop);
  return loaded;
}

export function openCardCamera(video, { onState, ...question }) {
  const watch = new Watch(question, size), canvas = document.createElement("canvas");
  canvas.width = FRAME_W;
  canvas.height = FRAME_H;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  let stream, timer, closed = false, resting = false;
  let shown = 0, last, since, time, tried, guarding, again = -Infinity; // pictures that came; the rest is for guard()

  function close(why = "asked") {
    if (closed) return;
    closed = true;
    size = watch.size;
    clearTimeout(timer);
    clearTimeout(guarding);
    stream?.getTracks().forEach((t) => t.stop());
    video.srcObject = null;
    onState({ kind: "closed", why });
  }

  function read() {
    if (closed) return;
    if (resting || !video.videoWidth || video.readyState < 2) { timer = setTimeout(read, 60); return; }
    const t0 = performance.now(), id = ++frames;
    ctx.drawImage(video, ...region(video), 0, 0, FRAME_W, FRAME_H);
    const { data } = ctx.getImageData(0, 0, FRAME_W, FRAME_H);
    let light = 0, n = 0;
    for (let i = 1; i < data.length; i += 1996, n++) light += data[i]; // the green of every 499th point
    light /= n;
    const broken = () => { drop(); close("failed"); };
    timer = setTimeout(broken, SILENT);
    worker.onmessage = ({ data: r }) => {
      if (closed || r.id !== id) return;
      clearTimeout(timer);
      if (r.failed) return broken();
      const now = performance.now();
      if (!resting) onState({ ...watch.frame(r.cards, now), light, pictureMs: now - t0 });
      timer = setTimeout(read, Math.max(0, MIN_FRAME_MS - (now - t0)));
    };
    worker.postMessage({ id, pixels: data }, [data.buffer]);
  }

  /** The camera into the video. true = it is there; else all is closed. */
  async function connect() {
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } } });
    } catch (e) {
      return close({ NotAllowedError: "refused", NotFoundError: "none" }[e.name] ?? "ended");
    }
    if (closed) return stream.getTracks().forEach((t) => t.stop());
    const [track] = stream.getVideoTracks();
    track.onended = () => close("ended");
    // A call or another app holds the camera. Leaving the page mutes it too, a moment before the page hears that it is hidden.
    track.onmute = () => setTimeout(() => track.muted && track.readyState !== "ended" && !document.hidden && close("ended"), 1000);
    video.muted = true;
    video.playsInline = true;
    video.srcObject = stream;
    play();
    shown = 0;
    last = undefined;
    guard();
    return true;
  }
  // Refused or never answered: guard() sees that no picture comes.
  const play = () => video.play().catch(() => {});

  // A phone may stop the picture without a word. The time of a video can run on without new pictures, so they are counted where the browser tells.
  // It tells of them for a video at pause too, which shows none.
  const count = () => { if (!closed) { if (!video.paused) shown++; video.requestVideoFrameCallback(count); } };
  /** While the picture stands still: play again (after a pause at once), then open the camera again, once. */
  async function guard() {
    if (closed) return;
    const now = performance.now(), mark = shown || video.currentTime;
    if (mark !== last) { last = mark; since = now; time = video.currentTime; tried = false; }
    else if (now - since >= (video.paused && !tried ? 0 : mark ? STILL : FIRST)) {
      since = now;
      // The clock goes on, only no new pictures are told of: perhaps the browser does not tell of them. Open it again once, never close for it.
      const runs = video.currentTime !== time;
      time = video.currentTime;
      if (tried && !(runs && again > 0)) {
        if (!runs && now - again < STEADY) return close("failed");
        again = now;
        stream.getTracks().forEach((t) => t.stop());
        return connect();
      }
      tried = true;
      play();
    }
    guarding = setTimeout(guard, 250);
  }

  (async () => {
    onState({ kind: "opening", allowed: false });
    const nets = warmUp();
    nets.catch(() => {}); // reported below
    video.requestVideoFrameCallback?.(count);
    if (!(await connect())) return;
    onState({ kind: "opening", allowed: true });
    try { await nets; } catch { return close("failed"); }
    read();
  })();

  return { close: () => close(), ask: (next) => { resting = !next; if (next) watch.ask(next); } };
}
