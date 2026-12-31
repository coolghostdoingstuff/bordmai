// The camera trial (docs/system.md section 5): read, right or wrong, a list to copy. Nothing is sent anywhere.
import { RANKS, SUITS, SURE } from "/card-reader/core.mjs";
import { openCardCamera } from "/card-reader/reader.mjs";

const $ = (id) => document.getElementById(id), video = document.querySelector("video"), frame = document.querySelector(".frame");
const SIGN = { S: "♠", H: "♥", D: "♦", C: "♣" };
const MODES = [[2, "ไพ่ 2 ใบ"], [3, "ไพ่ 3 ใบ"]];
const LIGHTS = ["ไฟเพดาน", "โคมข้าง", "กลางวัน"];
const KEY = "bordmai-trial";
const name = (c) => c.rank + SIGN[c.suit], ids = (cards) => cards.map((c) => c.rank + c.suit).sort().join();

let mode = MODES[0], light = LIGHTS[0], reader, hand = null, last = "", times = [], typing = null, picked = [], rank = null;
let rows = JSON.parse(localStorage.getItem(KEY) ?? "[]"); // stays on this phone

function choice(box, items, label, take) {
  items.forEach((it, i) => {
    const b = document.createElement("button");
    b.textContent = label(it);
    b.className = i ? "" : "on";
    b.onclick = () => { box.querySelectorAll("button").forEach((x) => (x.className = x === b ? "on" : "")); take(it); };
    box.append(b);
  });
}
choice($("modes"), MODES, (m) => m[1], (m) => { mode = m; last = ""; next(); });
choice($("lights"), LIGHTS, (l) => l, (l) => (light = l));

function say(text) { $("say").textContent = text; }

/** An outline and a tag per card, left to right; a tag that would cover the last one goes above it. */
function draw(cards) {
  let last = null;
  $("outlines").innerHTML = cards.map((c) => `<polygon points="${c.outline.map(([x, y]) => `${x * 300},${y * 400}`).join(" ")}" class="${c.sure >= SURE ? "sure" : ""}"/>`).join("");
  $("tags").replaceChildren(...cards.map((c) => {
    const y = last && c.x - last.x < 0.22 && Math.abs(c.y - last.y) < 0.11 ? last.y - 0.11 : c.y, t = document.createElement("div");
    last = { x: c.x, y };
    t.className = `tag${c.sure >= SURE ? " sure" : ""}${"HD".includes(c.suit) ? " red" : ""}`;
    t.textContent = name(c);
    t.style.left = `${Math.min(90, Math.max(10, c.x * 100))}%`;
    t.style.top = `${Math.max(12, y * 100)}%`;
    return t;
  }));
}

/** Ready for the next hand. */
function next() {
  hand = null;
  typing = null;
  closePicker();
  $("right").disabled = true;
  $("wrong").disabled = !reader; // also for a hand it does not read at all
  frame.classList.remove("read");
  draw([]);
  reader?.ask({ expected: mode[0] });
  if (reader) say(`ยกไพ่ ${mode[0]} ใบให้กล้องดู`);
}

const CLOSED = { refused: "ไม่ได้รับอนุญาต", none: "ไม่มีกล้อง", failed: "ระบบอ่านไม่ขึ้น", ended: "กล้องหยุด", asked: "" };
$("open").onclick = () => {
  $("open").hidden = true;
  reader = openCardCamera(video, { expected: mode[0], onState });
};

function onState(s) {
  if (s.kind === "opening") return say("กำลังเปิด");
  if (s.kind === "closed") {
    reader = null;
    $("open").hidden = false;
    $("speed").hidden = true;
    return say(`เปิดกล้องไม่ได้ ${CLOSED[s.why]}`);
  }
  if ($("speed").hidden) { $("speed").hidden = false; next(); }
  times.push(performance.now());
  if (times.length > 20) times.shift();
  if (times.length > 3) $("speed").textContent = `${fps()} ภาพ/วิ · ${Math.round(s.pictureMs)} ms`;
  if (hand || typing) return;
  const cards = s.cards ?? [];
  if (cards.length && ids(cards) === last) return; // the last hand still lies there
  draw(cards);
  if (s.kind === "sure") {
    hand = { cards, ms: s.ms };
    frame.classList.add("read");
    say(`${cards.map(name).join("  ")} · ${(s.ms / 1000).toFixed(1)} วิ`);
    $("right").disabled = false;
  } else if (s.kind === "unsure" && s.ms > 5000) {
    hand = { cards, ms: null };
    say("ไม่แน่ใจ ไพ่อะไร");
    openPicker(mode[0], (truth) => save("อ่านไม่ออก", truth));
  }
}

function save(result, truth) {
  rows.push({ mode: mode[1], light, read: hand.cards.map(name).join(" ") || "-", truth: truth?.map(name).join(" "), result, s: hand.ms === null ? null : +(hand.ms / 1000).toFixed(1), fps: fps() });
  last = ids(hand.cards);
  store();
  next();
}
/** Frames read per second, by the middle one of the last gaps. */
const fps = () => { const gaps = times.slice(1).map((t, i) => t - times[i]).sort((a, b) => a - b); return gaps.length ? +(1000 / gaps[gaps.length >> 1]).toFixed(1) : 0; };
$("right").onclick = () => save("ถูก");
$("wrong").onclick = () => { hand ??= { cards: [], ms: null }; say("ไพ่จริงคืออะไร"); openPicker(mode[0], (cards) => save(hand.ms === null ? "อ่านไม่ออก" : "ผิด", cards)); };

// ---- tapping the cards: the real hand after a wrong read, and the time it takes without a camera
function openPicker(n, done) {
  picked = [];
  rank = null;
  const box = $("picker");
  box.hidden = false;
  box.replaceChildren(...[...RANKS, ...SUITS].map((k) => {
    const b = document.createElement("button");
    b.textContent = SIGN[k] ?? k;
    if (k === "H" || k === "D") b.className = "red";
    b.onclick = () => {
      if (RANKS.includes(k)) {
        rank = k;
        box.querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b));
      } else if (rank) {
        picked.push({ rank, suit: k });
        rank = null;
        box.querySelectorAll("button").forEach((x) => x.classList.remove("on"));
        say(picked.map(name).join("  "));
        if (picked.length === n) { const got = picked; closePicker(); done(got); }
      }
    };
    return b;
  }));
}
function closePicker() { $("picker").hidden = true; picked = []; }

$("type").onclick = () => {
  next();
  typing = performance.now();
  say(`แตะไพ่ ${mode[0]} ใบ`);
  openPicker(mode[0], (cards) => {
    rows.push({ mode: mode[1], light, read: cards.map(name).join(" "), result: "แตะเอง", s: +((performance.now() - typing) / 1000).toFixed(1) });
    store();
    next();
  });
};

// ---- the list
function summary() {
  const at = (l, p) => l.length ? l.toSorted((a, b) => a - b)[Math.min(l.length - 1, Math.floor(l.length * p))] : "-";
  const out = MODES.map(([, m]) => {
    const r = rows.filter((x) => x.mode === m && x.result !== "แตะเอง");
    if (!r.length) return null;
    const ok = r.filter((x) => x.result === "ถูก").length, t = r.filter((x) => x.s !== null).map((x) => x.s);
    return `${m}: ถูก ${ok}/${r.length} (${Math.round((ok / r.length) * 100)}%) · ผิด ${r.filter((x) => x.result === "ผิด").length} · อ่านไม่ออก ${r.filter((x) => x.result === "อ่านไม่ออก").length} · กลาง ${at(t, 0.5)} วิ · 95% ใน ${at(t, 0.95)} วิ`;
  }).filter(Boolean);
  const typed = rows.filter((x) => x.result === "แตะเอง").map((x) => x.s), speeds = rows.filter((x) => x.fps).map((x) => x.fps);
  if (typed.length) out.push(`แตะเอง ${typed.length} มือ · กลาง ${at(typed, 0.5)} วิ`);
  if (speeds.length) out.push(`ความเร็ว ${at(speeds, 0.5)} ภาพ/วิ`);
  return out;
}
function text() {
  return [...summary(), "", ...rows.map((r, i) => `${i + 1}. ${r.mode} · ${r.light} · ${r.read}${r.truth ? ` (จริง ${r.truth})` : ""} · ${r.result}${r.s === null ? "" : ` · ${r.s} วิ`}`).reverse()].join("\n");
}
function store() { localStorage.setItem(KEY, JSON.stringify(rows)); show(); }
function show() { $("list").textContent = rows.length ? text() : "ยังไม่มีผล"; $("copy").disabled = $("clear").disabled = !rows.length; }
$("copy").onclick = async () => {
  try { await navigator.clipboard.writeText(`${text()}\n${navigator.userAgent}`); say("คัดลอกแล้ว"); }
  catch { getSelection().selectAllChildren($("list")); say("กดค้างที่ข้อความเพื่อคัดลอก"); }
};
$("clear").onclick = () => {
  if ($("clear").textContent !== "ล้างแน่นะ") { $("clear").textContent = "ล้างแน่นะ"; return setTimeout(() => ($("clear").textContent = "ล้าง"), 3000); }
  $("clear").textContent = "ล้าง";
  rows = [];
  store();
};
show();
