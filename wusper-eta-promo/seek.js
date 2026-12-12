import {
  camera,
  clamp,
  lerp,
  remap,
  easeOutExpo,
  easeOutQuart,
  easeInCubic,
  easeInOutCubic,
  easeInOutSine,
  spring01,
  springTrack,
  keyed,
  arcPoint,
  worldToScreen,
  screenToWorld,
  scrambleDigit,
} from "./motion.js";
import { ROUTES, STOPS, RAIL_STOPS, TABS, TOOLS, CAPTIONS } from "./timeline.js";

const SW = 1000;
const TABW = SW / 5;
const DAY = {
  paper: "#FFFFFF",
  ink: "#0B0B0C",
  mute: "#6E6E73",
  line: "#E4E4E7",
  wash: "#F5F5F7",
  surface: "#ECECF0",
  bar: "#FFFFFF",
  barInk: "#0B0B0C",
  onInk: "#FFFFFF",
};
const NIGHT = {
  paper: "#0B0B0C",
  ink: "#FFFFFF",
  mute: "#A1A1A6",
  line: "#2C2C30",
  wash: "#161618",
  surface: "#1C1C1F",
  bar: "#0B0B0C",
  barInk: "#FFFFFF",
  onInk: "#0B0B0C",
};

const FRAGS = [
  { label: "72X", sub: "廣福邨", eta: "3′", from: [1480, -260], rest: [980, 230], t0: 2.02, bend: 90 },
  { label: "74X", sub: "觀塘碼頭", eta: "6′", from: [2100, -80], rest: [1540, 200], t0: 2.16, bend: 110 },
  { label: "東鐵綫", sub: "太和", eta: "7′", from: [2300, 120], rest: [1680, 250], t0: 2.32, bend: 70 },
  { label: "轉乘", sub: "大埔墟", eta: "4′", from: [420, -160], rest: [860, 470], t0: 2.48, bend: 120 },
  { label: "粉嶺", sub: "東鐵綫", eta: "11′", from: [2360, 640], rest: [1620, 520], t0: 2.64, bend: 100, cover: true },
  { label: "上水", sub: "東鐵綫", eta: "16′", from: [1100, 1580], rest: [1180, 900], t0: 2.8, bend: 130 },
  { label: "73X", sub: "荃灣", eta: "12′", from: [-260, 520], rest: [780, 760], t0: 2.96, bend: 80 },
  { label: "12～18 分鐘", sub: "全程", eta: "", from: [2500, 980], rest: [1760, 820], t0: 3.12, bend: 140 },
];

const MPOS = [
  [150, 330],
  [340, 250],
  [520, 190],
  [700, 130],
];

const WIDGETS = [
  { id: "widget-11", w: 320, h: 300, x: 620, y: 430, z: 120, kind: "11" },
  { id: "widget-21", w: 640, h: 200, x: 680, y: 980, z: 40, kind: "21" },
  { id: "widget-22", w: 580, h: 440, x: 1580, y: 300, z: 170, kind: "22" },
];

const WAY = [
  { t: 0.16, x: 720, y: 1040 },
  { t: 1.15, x: 1020, y: 1000 },
  { t: 2.8, x: 1500, y: 340 },
  { t: 4.25, x: 2060, y: 560 },
  { t: 6.4, x: 1760, y: 640 },
  { t: 7.55, id: "toggle-0" },
  { t: 10.0, id: "toggle-0" },
  { t: 12.2, id: "row-0" },
  { t: 12.5, id: "row-0" },
  { t: 15.15, id: "stop-hit-0" },
  { t: 15.5, id: "stop-hit-0" },
  { t: 17.35, id: "stop-hit-0" },
  { t: 18.35, id: "rail-tai-wo" },
  { t: 19.85, id: "origin-value" },
  { t: 20.0, id: "pick-o-0" },
  { t: 20.32, id: "dest-value" },
  { t: 20.5, id: "pick-d-0" },
  { t: 21.15, id: "plan-foot" },
  { t: 21.5, id: "btn-widget" },
  { t: 23.15, id: "widget-11" },
  { t: 23.5, id: "widget-11" },
  { t: 27.0, x: 1540, y: 1020 },
  { t: 29.5, x: 1680, y: 1080 },
];

const TAPS = [4.25, 10, 12.5, 15.5, 20, 20.5, 21.5, 23.5];

const ICONS = {
  fav: `<path d="M7 4.5h10a1 1 0 0 1 1 1V20l-6-3.2L6 20V5.5a1 1 0 0 1 1-1z"/>`,
  bus: `<rect x="5" y="4.5" width="14" height="11" rx="2"/><path d="M5 10h14M7 15.5v2.2M17 15.5v2.2"/><circle cx="8.2" cy="12.6" r="0.8" fill="currentColor" stroke="none"/><circle cx="15.8" cy="12.6" r="0.8" fill="currentColor" stroke="none"/>`,
  rail: `<rect x="6.5" y="3.5" width="11" height="12" rx="2"/><path d="M6.5 9h11M8.5 19.5l1.8-4h3.4l1.8 4"/><circle cx="9.5" cy="12" r="0.7" fill="currentColor" stroke="none"/><circle cx="14.5" cy="12" r="0.7" fill="currentColor" stroke="none"/>`,
  search: `<circle cx="11" cy="11" r="5.5"/><path d="M15.5 15.5L20 20"/>`,
  nav: `<path d="M12 3.2l6.8 16.2L12 16.2 5.2 19.4 12 3.2z"/>`,
  swap: `<path d="M7 8h11l-3.2-3"/><path d="M17 16H6l3.2 3"/>`,
  back: `<path d="M14.5 5.5L8 12l6.5 6.5"/>`,
  up: `<path d="M6 5.5h12M12 19V7.5M8 11l4-4 4 4"/>`,
  down: `<path d="M6 18.5h12M12 5v11.5M8 13l4 4 4-4"/>`,
  near: `<circle cx="12" cy="12" r="3"/><path d="M12 3.5v3.2M12 17.3v3.2M3.5 12h3.2M17.3 12h3.2"/>`,
  hash: `<path d="M9 4.5L7.6 19.5M16.4 4.5L15 19.5M5 9.2h14.2M4.4 14.8H18.6"/>`,
  widget: `<rect x="4" y="4" width="6.5" height="6.5" rx="1.2"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.2"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.2"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.2"/>`,
  chev: `<path d="M7 10l5 5 5-5"/>`,
};

function icon(name) {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${ICONS[name]}</svg>`;
}

function rollerHTML(value) {
  if (value == null) return `<span class="eta-empty">—</span>`;
  const cells = String(value)
    .split("")
    .map((d) => {
      let strip = "";
      for (let c = 0; c < 3; c++) {
        for (let n = 0; n < 10; n++) strip += `<i>${n}</i>`;
      }
      return `<span class="win" data-digit="${d}"><span class="strip">${strip}</span></span>`;
    })
    .join("");
  return `<span class="eta-roll">${cells}<span class="prime">′</span></span>`;
}

function chipInner(f) {
  return `<div><b>${f.label}</b><em>${f.sub}</em></div><div class="fe">${f.eta}</div>`;
}

let built = false;
const node = {};

function build() {
  built = true;
  const screen = document.getElementById("screen");
  const tabIcons = ["fav", "bus", "rail", "search", "nav"];
  const toolIcons = ["swap", "up", "down", "near", "hash"];

  const rows = ROUTES.map((r, i) => {
    const alt = r.dirAlt
      ? `<div class="dir d1">（往 ${r.dirAlt}）</div>`
      : "";
    return `<div class="row" id="row-${i}" style="top:${16 + i * 176}px">
      <div class="rule"></div>
      <div class="row-body">
        <div class="route-line">
          <div class="route-name">${r.id}</div>
          ${rollerHTML(r.eta)}
        </div>
        <div class="dir-line">
          <div class="dir-swap">
            <div class="dir d0">（往 ${r.dir}）</div>
            ${alt}
          </div>
          <div class="toggle" id="toggle-${i}">${icon("swap")}</div>
        </div>
        <div class="stop-name">${r.stop}</div>
      </div>
    </div>`;
  }).join("");

  const tabs = TABS.map(
    (t, i) => `<div class="tab" id="tab-${i}">${icon(tabIcons[i])}<span>${t.label}</span></div>`
  ).join("");

  const tools = TOOLS.map(
    (label, i) => `<div class="tool" id="tool-${i}">${icon(toolIcons[i])}<span>${label}</span></div>`
  ).join("");

  const stops = STOPS.map((s, i) => {
    const extra = s.expand
      ? `<div class="extra" id="stop-extra">
          <div class="times"><b>3′</b><b>8′</b><b>14′</b></div>
          <div class="xfer"><span>轉乘</span><span>太和</span><b>7′</b><b>14′</b><b>21′</b></div>
        </div>`
      : "";
    return `    <div class="stop" id="stop-${i}">
      <div class="stop-main" id="stop-hit-${i}">
        <div class="sn">${s.n}</div>
        <div class="snm">${s.name}</div>
        <div class="se">${s.eta}</div>
        <div class="chev">${icon("chev")}</div>
      </div>
      ${extra}
    </div>`;
  }).join("");

  const railStations = RAIL_STOPS.map((s, i) => {
    const id = s.name === "太和" ? `id="rail-tai-wo"` : "";
    return `<g ${id}>
      <circle cx="250" cy="${s.y}" r="11" fill="#fff" stroke="#1B6CA8" stroke-width="4"/>
      <text x="280" y="${s.y + 8}" fill="#0B0B0C" font-size="28" font-weight="600" font-family="Noto Sans TC, Noto Sans">${s.name}</text>
      <text x="470" y="${s.y + 8}" fill="#0B0B0C" font-size="28" font-weight="700" font-family="Noto Sans, Noto Sans TC">${s.eta}</text>
    </g>`;
  }).join("");

  screen.innerHTML = `
    <div id="status"><span id="clock">08:12</span><div id="battery"><i></i></div></div>
    <div id="header">
      <div id="title">Wusper ETA</div>
      <button id="btn-widget">${icon("widget")}<span>新增桌面組件</span></button>
    </div>
    <div id="track">
      <section class="page" id="page-fav">
        <div id="fav-note"><div class="route-name" style="font-size:40px">72X</div><div class="stop-name">廣福邨</div></div>
      </section>
      <section class="page" id="page-bus"><div class="list" id="bus-list">${rows}</div></section>
      <section class="page" id="page-rail">
        <div class="seg">
          <button class="on" id="seg-mtr">港鐵/輕鐵</button>
          <button id="seg-nat">全國地鐵</button>
        </div>
        <svg id="rail-svg" viewBox="0 0 900 900">
          <g id="rail-zoom">
            <line id="rail-line" x1="250" y1="70" x2="250" y2="790" stroke="#1B6CA8" stroke-width="8" stroke-linecap="round"/>
            ${railStations}
            <circle id="rail-dot" cx="250" cy="150" r="6" fill="#0B0B0C"/>
          </g>
        </svg>
        <div id="light-chip">輕鐵</div>
      </section>
      <section class="page" id="page-search">
        <div id="search-box"><div class="route-name" style="font-size:32px">搜索</div><div id="search-line"></div></div>
      </section>
      <section class="page" id="page-nav">
        <div style="height:108px"></div>
        <div class="field" id="field-origin">
          <div class="field-label">起點</div>
          <div class="field-box" id="origin-value"></div>
          <div class="drop" id="drop-o">
            <div class="pick" id="pick-o-0">廣福邨</div>
            <div class="pick">廣福道轉車站</div>
            <div class="pick">大埔中心</div>
          </div>
        </div>
        <div class="field" id="field-dest">
          <div class="field-label">終點</div>
          <div class="field-box" id="dest-value"></div>
          <div class="drop" id="drop-d">
            <div class="pick" id="pick-d-0">粉嶺站</div>
            <div class="pick">太和站</div>
            <div class="pick">大埔墟站</div>
          </div>
        </div>
        <div id="plan">
          <div class="leg" id="leg-0">
            <div class="leg-k"><span class="pill">巴士</span>72X</div>
            <div class="leg-route">廣福邨 → 廣福道轉車站</div>
            <div class="leg-time">8 分鐘</div>
          </div>
          <div class="leg" id="leg-1">
            <div class="leg-k"><span class="pill">鐵路</span>東鐵綫</div>
            <div class="leg-route">大埔墟 → 粉嶺</div>
            <div class="leg-time">6 分鐘</div>
          </div>
          <div class="plan-foot" id="plan-foot">
            <div class="range">12～18 分鐘</div>
            <div class="fare"><span>預計總車資</span><b>$11.2</b></div>
          </div>
        </div>
      </section>
    </div>
    <div id="tabbar">
      <div id="capsule"></div>
      <div id="tabs">${tabs}</div>
    </div>
    <div id="detail">
      <div id="d-head">
        <div id="d-back">${icon("back")}</div>
        <div id="d-title">72X</div>
        <div id="d-star">${icon("fav")}</div>
      </div>
      <div id="map">
        <svg id="map-svg" viewBox="0 0 900 430" preserveAspectRatio="xMidYMid slice">
          <rect width="900" height="430" fill="#F1F1F4"/>
          <path d="M620,-20 C720,30 800,10 920,90 L920,-20 Z" fill="#E3E6EA"/>
          <g fill="#E6E6EB">
            <rect x="36" y="28" width="150" height="70" rx="6"/>
            <rect x="220" y="36" width="86" height="100" rx="6"/>
            <rect x="36" y="150" width="110" height="58" rx="6"/>
            <rect x="400" y="36" width="130" height="64" rx="6"/>
            <rect x="560" y="160" width="96" height="80" rx="6"/>
            <rect x="250" y="300" width="150" height="64" rx="6"/>
            <rect x="690" y="230" width="140" height="86" rx="6"/>
            <rect x="70" y="300" width="100" height="72" rx="6"/>
          </g>
          <g stroke="#FFFFFF" stroke-width="16" fill="none" stroke-linecap="round">
            <path d="M0 248 H900"/>
            <path d="M0 150 H440"/>
            <path d="M180 0 V430"/>
            <path d="M470 40 V430"/>
            <path d="M690 0 V360"/>
          </g>
          <path id="route-line" d="M150 330 C230 300 290 270 340 250 S450 205 520 190 S630 150 700 130" fill="none" stroke="#C6A15A" stroke-width="5" stroke-linecap="round"/>
          ${MPOS.map(
            ([x, y], i) => `<g class="mk" data-i="${i}">
              <circle cx="${x}" cy="${y}" r="15" fill="#0B0B0C"/>
              <text x="${x}" y="${y + 5}" text-anchor="middle" fill="#fff" font-size="14" font-weight="700" font-family="Noto Sans">${i + 1}</text>
              <text class="mk-label" x="${x + 20}" y="${y - 18}" fill="#0B0B0C" font-size="18" font-weight="600" font-family="Noto Sans TC, Noto Sans">${STOPS[i].name}</text>
            </g>`
          ).join("")}
        </svg>
      </div>
      <div id="stops">${stops}</div>
      <div id="tools"><div id="tool-pill"></div>${tools}</div>
    </div>
  `;

  const frags = document.getElementById("frags");
  frags.style.cssText = "position:absolute;inset:0;pointer-events:none;";
  frags.innerHTML = FRAGS.map((f, i) => `<div class="frag" id="frag-${i}">${chipInner(f)}</div>`).join("");
  document.getElementById("occluder").innerHTML = chipInner(FRAGS.find((f) => f.cover));
  document.getElementById("occluder").style.zIndex = "35";

  const mid = document.getElementById("midlist");
  mid.innerHTML = `<div id="mid-inner">${[0, 1, 2, 3, 4, 5, 6, 7]
    .map(
      (i) =>
        `<div class="midrow"><b>${["72X", "74X", "271", "73X", "東鐵", "72X", "74X", "271"][i]}</b><span>${["3′", "6′", "9′", "12′", "4′", "8′", "11′", "—"][i]}</span></div>`
    )
    .join("")}</div>`;

  document.getElementById("hero-dot").innerHTML = icon("swap");

  const widgets = document.getElementById("widgets");
  widgets.style.cssText = "position:absolute;inset:0;transform-style:preserve-3d;pointer-events:none;";
  widgets.innerHTML = `
    <div class="widget" id="widget-11" style="width:320px;height:300px">
      <div class="w11">
        <div class="w-top"><div class="rn">72X</div><div class="tag">最近</div></div>
        <div class="w-bot"><div class="wd" id="w11-dir">（往 大埔中心）</div><div class="we" id="w11-eta">3′</div></div>
      </div>
    </div>
    <div class="widget" id="widget-21" style="width:640px;height:200px">
      <div class="wrow" style="height:100%">
        <div class="w-top"><div class="rn">72X</div><b id="w21-eta" style="font-size:36px">3′</b></div>
        <div class="meta"><span>（往 大埔中心） · 廣福邨</span><span>最近</span></div>
      </div>
    </div>
    <div class="widget" id="widget-22" style="width:580px;height:440px">
      <div class="wrow">
        <div class="w-top"><div class="rn">72X</div><b style="font-size:32px">3′</b></div>
        <div class="meta"><span>（往 大埔中心）</span><span>廣福邨</span></div>
      </div>
      <div class="wrow">
        <div class="w-top"><div class="rn">74X</div><b style="font-size:32px" id="w22-eta">6′</b></div>
        <div class="meta"><span>（往 觀塘碼頭）</span><span>廣福邨</span></div>
      </div>
    </div>
  `;

  const word = document.getElementById("word");
  word.innerHTML = "WUSPER ETA".split("").map((ch, i) => `<span data-i="${i}">${ch === " " ? "&nbsp;" : ch}</span>`).join("");

  node.route = document.getElementById("route-line");
  node.rail = document.getElementById("rail-line");
  node.markLine = document.getElementById("mark-line");
  for (const el of [node.route, node.rail, node.markLine]) {
    if (!el) continue;
    const len = el.getTotalLength();
    el.dataset.len = String(len);
    el.style.strokeDasharray = `${len}`;
  }
}

function mixHex(a, b, u) {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  const c = pa.map((v, i) => Math.round(v + (pb[i] - v) * u));
  return `rgb(${c[0]}, ${c[1]}, ${c[2]})`;
}

function nightAmount(t) {
  const inn = easeInOutCubic(remap(t, 10.65, 10.92));
  const out = easeInOutCubic(remap(t, 11.22, 11.5));
  return inn * (1 - out);
}

function pageAt(t) {
  return keyed(
    t,
    [
      { t: 0, v: 1 },
      { t: 17.5, v: 2, dur: 0.58 },
      { t: 19.5, v: 4, dur: 0.62 },
      { t: 21.42, v: 1, dur: 0.42 },
    ],
    easeInOutCubic
  );
}

function tabEdges(i) {
  const pad = 8;
  return [i * TABW + pad, (i + 1) * TABW - pad];
}

function capsuleAt(t) {
  const e1 = tabEdges(1);
  const mid = (e1[0] + e1[1]) / 2;
  const indexes = [1, 1, 2, 4, 1];
  const times = [0, 5.55, 17.5, 19.5, 21.42];
  const leftK = times.map((tt, i) => ({ t: tt, v: i === 0 ? mid : tabEdges(indexes[i])[0] }));
  const rightK = times.map((tt, i) => ({ t: tt, v: i === 0 ? mid : tabEdges(indexes[i])[1] }));
  leftK[0] = { t: 0, v: mid };
  rightK[0] = { t: 0, v: mid };
  const left = springTrack(t, leftK, 2.05, 0.88);
  const right = springTrack(t, rightK, 3.25, 0.86);
  return [left, Math.max(left, right)];
}

function detailAt(t) {
  if (t < 12.5) return 0;
  if (t < 17.22) return spring01(t - 12.5, 2.15, 0.9);
  return 1 - easeInCubic(remap(t, 17.22, 17.5));
}

function stopAt(t) {
  if (t < 15.5 || t > 17.55) return 0;
  const open = spring01(t - 15.5, 2.4, 0.88);
  const close = easeInCubic(remap(t, 17.22, 17.5));
  return open * (1 - close);
}

function fragPose(t, f, i) {
  if (t < f.t0) return { x: f.from[0], y: f.from[1], o: 0, sc: 0.9 };
  const appear = easeOutQuart(remap(t, f.t0, f.t0 + 0.7));
  let [x, y] = arcPoint(appear, f.from, f.rest, f.bend);
  let o = Math.min(1, appear * 1.35);
  let sc = lerp(0.94, 1, appear);
  if (t >= 5.5) {
    const u = easeInCubic(remap(t, 5.5 + i * 0.028, 5.92 + i * 0.028));
    x = lerp(f.rest[0], 1780, u);
    y = lerp(f.rest[1], 680, u);
    o *= 1 - u;
    sc = lerp(1, 0.72, u);
  }
  return { x, y, o, sc };
}

function pointOf(spec, cam) {
  if (spec.id) {
    const el = document.getElementById(spec.id);
    if (!el) return { x: spec.x || 1280, y: spec.y || 720 };
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }
  return worldToScreen(spec.x, spec.y, cam);
}

function cursorScreen(t, cam) {
  if (t <= WAY[0].t) return pointOf(WAY[0], cam);
  for (let i = 0; i < WAY.length - 1; i++) {
    if (t <= WAY[i + 1].t) {
      const u = easeInOutCubic((t - WAY[i].t) / (WAY[i + 1].t - WAY[i].t));
      const a = pointOf(WAY[i], cam);
      const b = pointOf(WAY[i + 1], cam);
      return { x: lerp(a.x, b.x, u), y: lerp(a.y, b.y, u) };
    }
  }
  return pointOf(WAY[WAY.length - 1], cam);
}

function pressAt(t) {
  let s = 1;
  let ripple = 0;
  for (const tp of TAPS) {
    const dt = t - tp;
    if (dt < 0 || dt > 0.42) continue;
    if (dt < 0.07) s = Math.min(s, lerp(1, 0.86, dt / 0.07));
    else s = Math.min(s, lerp(0.86, 1, spring01(dt - 0.07, 3.2, 0.84)));
    ripple = Math.max(ripple, easeOutQuart(dt / 0.42));
  }
  return { s, ripple };
}

function applyTheme(t) {
  const u = nightAmount(t);
  const device = document.getElementById("device");
  const mixed = {};
  for (const k of Object.keys(DAY)) mixed[k] = mixHex(DAY[k], NIGHT[k], u);
  for (const k of Object.keys(mixed)) device.style.setProperty("--" + k, mixed[k]);
  return mixed;
}

function renderHook(t) {
  const hook = document.getElementById("hook");
  const fade = 1 - easeInCubic(remap(t, 2.2, 2.9));
  hook.style.opacity = String(fade);
  const num = scrambleDigit(t, 1, 3, 11);
  document.getElementById("hook-num").textContent = t >= 1 ? "3′" : `${num}′`;
  const ring = document.querySelector("#hook-ring circle");
  const len = 295;
  const p = easeOutQuart(remap(t, -0.2, 0.9));
  ring.style.strokeDasharray = `${len}`;
  ring.style.strokeDashoffset = `${len * (1 - p)}`;
  const k = document.getElementById("hook-kicker");
  const kp = easeOutExpo(remap(t, 0.25, 0.7));
  k.style.opacity = String(kp * fade);
  k.style.transform = `translateY(${(1 - kp) * 16}px)`;
}

function renderFrags(t, cam) {
  let cover = null;
  FRAGS.forEach((f, i) => {
    const pose = fragPose(t, f, i);
    const el = document.getElementById(`frag-${i}`);
    el.style.left = pose.x + "px";
    el.style.top = pose.y + "px";
    el.style.opacity = String(pose.o);
    el.style.transform = `scale(${pose.sc})`;
    el.style.zIndex = f.cover && t > 3.4 && t < 5.45 ? "2" : "2";
    if (f.cover) cover = pose;
  });
  const oc = document.getElementById("occluder");
  if (cover && t > 3.5 && t < 5.48 && cover.o > 0.4) {
    const p = worldToScreen(cover.x, cover.y, cam);
    oc.style.display = "flex";
    oc.style.left = p.x + "px";
    oc.style.top = p.y + "px";
    oc.style.opacity = String(cover.o);
    oc.style.transform = `scale(${cover.sc * cam.s})`;
    oc.style.transformOrigin = "0 0";
  } else {
    oc.style.display = "none";
  }
}

function renderMid(t) {
  const mid = document.getElementById("midlist");
  const p = easeInOutSine(remap(t, 2.05, 5.35));
  const o = easeOutQuart(remap(t, 2.05, 2.5)) * (1 - easeInCubic(remap(t, 5.2, 5.55)));
  mid.style.opacity = String(o * 0.32);
  document.getElementById("mid-inner").style.transform = `translateY(${-180 * p}px)`;
}

function renderRows(t) {
  ROUTES.forEach((r, i) => {
    const row = document.getElementById(`row-${i}`);
    const body = row.querySelector(".row-body");
    const rule = row.querySelector(".rule");
    const tRule = 5.85 + i * 0.04;
    const rp = easeOutQuart(remap(t, tRule, tRule + 0.36));
    rule.style.transform = `scaleX(${rp})`;
    const tIn = 6.2 + i * 0.055;
    const ip = easeOutExpo(remap(t, tIn, tIn + 0.5));
    body.style.opacity = String(ip);
    body.style.transform = `translateY(${(1 - ip) * 28}px)`;
    row.querySelectorAll(".win").forEach((win) => {
      const digit = Number(win.dataset.digit);
      const end = 10 + digit;
      const start = end + 8;
      const sp = spring01(t - tIn, 2.2, 0.88);
      const pos = lerp(start, end, sp);
      win.querySelector(".strip").style.transform = `translateY(${-pos * 46}px)`;
    });
    if (r.flipAt) {
      const u = easeInOutCubic(remap(t, r.flipAt, r.flipAt + 0.32));
      const d0 = row.querySelector(".d0");
      const d1 = row.querySelector(".d1");
      d0.style.opacity = String(1 - u);
      d0.style.transform = `translateY(${-u * 18}px)`;
      d0.style.filter = u > 0 && u < 1 ? `blur(${u * 5}px)` : "none";
      d1.style.opacity = String(u);
      d1.style.transform = `translateY(${(1 - u) * 18}px)`;
      d1.style.filter = u > 0 && u < 1 ? `blur(${(1 - u) * 5}px)` : "none";
      row.querySelector(".toggle").style.transform = `rotate(${u * 180}deg)`;
    }
    if (i === 0) {
      const flash = 1 - easeOutQuart(remap(t, 12.5, 12.95));
      row.style.background = flash > 0.01 ? `rgba(11,11,12,${0.05 * flash})` : "transparent";
    }
  });
  let shift = 0;
  if (t >= 21.45 && t <= 25.7) shift = -72 * easeInOutSine(remap(t, 21.55, 25.35));
  document.getElementById("bus-list").style.transform = `translateY(${shift}px)`;
}

function renderChrome(t, theme) {
  const device = document.getElementById("device");
  const chrome = spring01(t - 5.42, 2.5, 0.9);
  const leave = easeInCubic(remap(t, 25.62, 26.55));
  device.style.opacity = String(chrome * (1 - leave));
  document.getElementById("clock").textContent = t >= 15 ? "08:13" : "08:12";

  const page = pageAt(t);
  document.getElementById("track").style.transform = `translateX(${-page * SW}px)`;

  const [left, right] = capsuleAt(t);
  const cap = document.getElementById("capsule");
  const breathe = t > 8.4 && t < 12.2 ? 1 + 0.008 * Math.sin((t - 8.4) * Math.PI * 0.9) : 1;
  cap.style.left = left + "px";
  cap.style.width = Math.max(0, right - left) + "px";
  cap.style.transform = `scale(${breathe})`;
  cap.style.opacity = String(easeOutQuart(remap(t, 5.5, 5.85)));
  document.querySelectorAll(".tab").forEach((tab, i) => {
    const c = (i + 0.5) * TABW;
    const on = c > left && c < right;
    tab.style.color = on ? theme.onInk : theme.ink;
  });

  const headerFade = 1 - clamp(detailAt(t) * 1.3, 0, 1);
  document.getElementById("header").style.opacity = String(headerFade);
  document.getElementById("tabbar").style.opacity = String(headerFade);
  document.getElementById("status").style.opacity = String(headerFade);
}

function renderDetail(t) {
  const eRaw = detailAt(t);
  const e = clamp(eRaw, 0, 1);
  const detail = document.getElementById("detail");
  const top = (1 - e) * 210;
  const bot = (1 - e) * 760;
  detail.style.clipPath = `inset(${top}px 0px ${bot}px 0px round ${(1 - e) * 18}px)`;
  detail.style.opacity = String(Math.min(1, eRaw * 1.2));

  const route = node.route;
  const len = Number(route.dataset.len || 800);
  const draw = easeOutQuart(remap(t, 12.75, 13.9));
  route.style.strokeDasharray = `${len}`;
  route.style.strokeDashoffset = `${len * (1 - draw * e)}`;

  const open = stopAt(t);
  document.querySelectorAll(".mk").forEach((g, i) => {
    const [x, y] = MPOS[i];
    const pop = spring01(t - (12.95 + i * 0.08), 2.8, 0.86);
    const sc = clamp(pop, 0, 1.04) * (i === 0 ? 1 + open * 0.32 : 1);
    const c = g.querySelector("circle");
    const tx = g.querySelector("text");
    g.setAttribute("transform", `translate(${x},${y}) scale(${sc}) translate(${-x},${-y})`);
    const lab = g.querySelector(".mk-label");
    if (lab) lab.style.opacity = String(clamp((pop - 0.4) / 0.5, 0, 1));
    if (i === 0 && c) c.setAttribute("r", String(15));
  });
  document.getElementById("map").style.filter = open > 0.05 ? `blur(${open * 1.6}px)` : "none";

  const extra = document.getElementById("stop-extra");
  extra.style.height = 132 * clamp(open, 0, 1) + "px";
  extra.style.opacity = String(clamp((open - 0.18) / 0.45, 0, 1));
  const chev = document.querySelector("#stop-0 .chev");
  chev.style.transform = `rotate(${open * 180}deg)`;
  const flash = 1 - easeOutQuart(remap(t, 15.5, 15.9));
  document.getElementById("stop-0").style.background =
    flash > 0.02 ? `rgba(11,11,12,${0.05 * flash})` : "transparent";

  const tools = document.getElementById("tools");
  const tp = clamp((e - 0.45) / 0.4, 0, 1);
  tools.style.opacity = String(tp);
  tools.style.transform = `translateY(${(1 - tp) * 16}px)`;
  const pill = document.getElementById("tool-pill");
  const [l, r] = tabEdges(3);
  pill.style.left = l + "px";
  pill.style.width = r - l + "px";
  document.querySelectorAll(".tool").forEach((tool, i) => {
    tool.style.color = i === 3 ? "var(--onInk)" : "var(--ink)";
  });
}

function renderRail(t) {
  const line = node.rail;
  const len = Number(line.dataset.len || 700);
  const draw = easeOutQuart(remap(t, 17.65, 18.55));
  line.style.strokeDasharray = `${len}`;
  line.style.strokeDashoffset = `${len * (1 - draw)}`;
  const z = lerp(1, 1.16, easeInOutCubic(remap(t, 17.85, 19.05)));
  const cx = 250;
  const cy = 310;
  document.getElementById("rail-zoom").setAttribute(
    "transform",
    `translate(${cx},${cy}) scale(${z}) translate(${-cx},${-cy})`
  );
  const mv = easeInOutCubic(remap(t, 18.25, 19.15));
  const dot = document.getElementById("rail-dot");
  const y = lerp(150, 310, mv);
  dot.setAttribute("cy", String(y));
  const vis = t > 18.15 && t < 19.25 ? Math.sin(remap(t, 18.15, 19.25) * Math.PI) : 0;
  dot.style.opacity = String(vis);
}

function renderNav(t) {
  const oIn = easeOutExpo(remap(t, 20.0, 20.28));
  const dIn = easeOutExpo(remap(t, 20.5, 20.78));
  const ov = document.getElementById("origin-value");
  const dv = document.getElementById("dest-value");
  ov.textContent = oIn > 0.02 ? "廣福邨" : "";
  dv.textContent = dIn > 0.02 ? "粉嶺站" : "";
  ov.style.opacity = String(oIn);
  dv.style.opacity = String(dIn);
  ov.style.transform = `translateY(${(1 - oIn) * 10}px)`;
  dv.style.transform = `translateY(${(1 - dIn) * 10}px)`;

  const dropO = easeOutQuart(remap(t, 19.72, 19.92)) * (1 - easeInCubic(remap(t, 20.02, 20.2)));
  const dropD = easeOutQuart(remap(t, 20.22, 20.42)) * (1 - easeInCubic(remap(t, 20.52, 20.7)));
  const dO = document.getElementById("drop-o");
  const dD = document.getElementById("drop-d");
  dO.style.opacity = String(clamp(dropO, 0, 1));
  dD.style.opacity = String(clamp(dropD, 0, 1));
  dO.style.visibility = dropO > 0.04 ? "visible" : "hidden";
  dD.style.visibility = dropD > 0.04 ? "visible" : "hidden";
  dO.style.transform = `translateY(${(1 - clamp(dropO, 0, 1)) * 8}px)`;
  dD.style.transform = `translateY(${(1 - clamp(dropD, 0, 1)) * 8}px)`;
  document.getElementById("pick-o-0").classList.toggle("on", t > 19.9 && t < 20.08);
  document.getElementById("pick-d-0").classList.toggle("on", t > 20.4 && t < 20.58);

  [0, 1].forEach((i) => {
    const p = spring01(t - (20.58 + i * 0.08), 2.5, 0.88);
    const leg = document.getElementById(`leg-${i}`);
    leg.style.opacity = String(clamp(p, 0, 1));
    leg.style.transform = `translateY(${(1 - Math.min(p, 1)) * 26}px)`;
  });
  const fp = spring01(t - 20.78, 2.4, 0.9);
  const foot = document.getElementById("plan-foot");
  foot.style.opacity = String(clamp(fp, 0, 1));
  foot.style.transform = `translateY(${(1 - Math.min(fp, 1)) * 16}px)`;
}

function buttonWorld() {
  return { x: 1968, y: 150 };
}

function renderWidgets(t, cam) {
  const origin = buttonWorld();
  WIDGETS.forEach((w, i) => {
    const el = document.getElementById(w.id);
    const p = spring01(t - (21.5 + i * 0.07), 1.9, 0.88);
    const leave = easeInCubic(remap(t, 25.5 + i * 0.04, 26.25 + i * 0.04));
    const k = Math.min(p, 1) * (1 - leave);
    const x = lerp(origin.x - w.w / 2, w.x, Math.min(p, 1));
    const y = lerp(origin.y - w.h / 2, w.y, Math.min(p, 1));
    const zz = lerp(0, w.z, Math.min(p, 1)) * (1 - leave);
    el.style.opacity = String(clamp(k * 1.4, 0, 1));
    el.style.transform = `translate3d(${x}px, ${y}px, ${zz}px) scale(${lerp(0.4, 1, Math.min(p, 1))})`;
    el.style.display = t < 21.35 ? "none" : "block";
  });
  const tap = easeInOutCubic(remap(t, 23.5, 23.78));
  const eta = document.getElementById("w11-eta");
  eta.textContent = tap > 0.5 ? "2′" : "3′";
  eta.style.transform = `translateY(${tap < 0.5 ? -tap * 10 : (1 - tap) * 10}px)`;
  const w22 = document.getElementById("w22-eta");
  const t2 = easeInOutCubic(remap(t, 24.15, 24.4));
  w22.textContent = t2 > 0.5 ? "5′" : "6′";

  const focus = easeInOutCubic(remap(t, 22.15, 23.05)) * (1 - easeInOutCubic(remap(t, 25.15, 25.6)));
  document.getElementById("device").style.filter = focus > 0.03 ? `blur(${(focus * 2.2).toFixed(2)}px)` : "none";
  const push = easeInOutCubic(remap(t, 24.25, 25.25));
  document.getElementById("widget-11").style.filter = push > 0.05 ? `blur(${(push * 1.4).toFixed(2)}px)` : "none";
  document.getElementById("widget-21").style.filter = push > 0.05 ? `blur(${(push * 2.2).toFixed(2)}px)` : "none";
}

function renderHero(t, cam) {
  const dot = document.getElementById("hero-dot");
  const inn = spring01(t - 4.4, 2.6, 0.86);
  const rest = { x: 1760, y: 620 };
  let x = rest.x;
  let y = rest.y;
  const toggle = document.getElementById("toggle-0");
  let tx = rest.x;
  let ty = rest.y;
  if (toggle && Math.abs(cam.ry) < 0.2 && Math.abs(cam.rx) < 0.2) {
    const r = toggle.getBoundingClientRect();
    const w = screenToWorld(r.left + r.width / 2, r.top + r.height / 2, cam);
    tx = w.x;
    ty = w.y;
  }
  const fly = spring01(t - 5.5, 2.1, 0.9);
  if (t >= 5.5) {
    x = lerp(rest.x, tx, fly);
    y = lerp(rest.y, ty, fly);
  }
  const fade = 1 - easeInCubic(remap(t, 7.18, 7.48));
  const o = (t < 4.4 ? 0 : Math.min(1, inn * 1.3)) * (t > 7.5 ? 0 : fade);
  const size = lerp(76, 36, t >= 5.5 ? fly : 0);
  dot.style.left = x + "px";
  dot.style.top = y + "px";
  dot.style.opacity = String(o);
  dot.style.width = size + "px";
  dot.style.height = size + "px";
  dot.style.margin = `${-size / 2}px 0 0 ${-size / 2}px`;
}

function renderCursor(t, cam) {
  const place = (el, tt, alpha, scaleMul) => {
    const p = cursorScreen(tt, cam);
    el.style.left = p.x + "px";
    el.style.top = p.y + "px";
    el.style.opacity = String(alpha);
    if (scaleMul != null) el.style.transform = `scale(${scaleMul})`;
  };
  const pr = pressAt(t);
  const fadeIn = easeOutQuart(remap(t, 0.08, 0.4));
  let alpha = fadeIn;
  if (t > 28.55) {
    const pulse = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin((t - 28.55) * 2.4));
    alpha = fadeIn * pulse;
  }
  place(document.getElementById("ring"), t, alpha, pr.s);
  place(document.getElementById("g0"), t - 0.028, alpha * 0.16, 0.94);
  place(document.getElementById("g1"), t - 0.05, alpha * 0.08, 0.9);
  place(document.getElementById("g2"), t - 0.072, alpha * 0.04, 0.86);
  const rip = document.getElementById("ripple");
  const p = cursorScreen(t, cam);
  rip.style.left = p.x + "px";
  rip.style.top = p.y + "px";
  rip.style.opacity = String((1 - pr.ripple) * (pr.ripple > 0 ? 0.55 : 0) * alpha);
  rip.style.transform = `scale(${1 + pr.ripple * 1.8})`;
}

function renderCaption(t) {
  const cap = document.getElementById("caption");
  let html = "";
  let p = 0;
  for (const c of CAPTIONS) {
    if (t >= c.t0 && t <= c.t1 + 0.25) {
      html = c.html;
      const inn = easeOutExpo(remap(t, c.t0, c.t0 + 0.42));
      const out = easeInCubic(remap(t, c.t1, c.t1 + 0.22));
      p = inn * (1 - out);
      cap.style.transform = `translateY(${(1 - inn) * 18 - out * 10}px)`;
      cap.style.filter = p > 0 && p < 1 ? `blur(${(1 - Math.max(inn, 1 - out)) * 6}px)` : "none";
      break;
    }
  }
  if (cap.dataset.html !== html) {
    cap.innerHTML = html;
    cap.dataset.html = html;
  }
  cap.style.opacity = String(clamp(p, 0, 1));
}

function renderLockup(t) {
  const mp = spring01(t - 26.2, 2.3, 0.88);
  const mark = document.getElementById("mark");
  mark.style.opacity = String(clamp(mp, 0, 1));
  mark.style.transform = `scale(${lerp(0.86, 1, Math.min(mp, 1))})`;
  const len = Number(node.markLine.dataset.len || 40);
  const lp = easeOutQuart(remap(t, 26.35, 27.05));
  node.markLine.style.strokeDasharray = `${len}`;
  node.markLine.style.strokeDashoffset = `${len * (1 - lp)}`;
  const dotPulse = t > 28.6 ? 0.65 + 0.35 * (0.5 + 0.5 * Math.sin((t - 28.6) * 2.2)) : 1;
  document.getElementById("mark-dot").style.opacity = String(lp * dotPulse);
  document.querySelectorAll("#word span").forEach((sp) => {
    const i = Number(sp.dataset.i);
    const u = easeOutExpo(remap(t, 26.48 + i * 0.04, 26.48 + i * 0.04 + 0.38));
    sp.style.opacity = String(u);
    sp.style.transform = `translateY(${(1 - u) * 22}px)`;
    sp.style.filter = u > 0 && u < 1 ? `blur(${(1 - u) * 4}px)` : "none";
  });
  const sub = document.getElementById("sub");
  const su = easeOutQuart(remap(t, 27.35, 27.85));
  sub.style.opacity = String(su);
  sub.style.transform = `translateY(${(1 - su) * 12}px)`;
  const rule = document.getElementById("end-rule");
  const ru = easeOutQuart(remap(t, 27.15, 27.7));
  rule.style.width = "180px";
  rule.style.transform = `scaleX(${ru})`;
  rule.style.opacity = String(ru);
}

function renderSheen(t) {
  const sheen = document.getElementById("sheen");
  let x = -500;
  let y = 200;
  let o = 0;
  if (t >= 6.7 && t <= 8.3) {
    const p = easeInOutCubic(remap(t, 6.7, 8.3));
    x = lerp(-200, 2100, p);
    y = 250;
    o = Math.sin(p * Math.PI) * 0.35;
  } else if (t >= 28.05 && t <= 29.7) {
    const p = easeInOutSine(remap(t, 28.05, 29.7));
    x = lerp(900, 1500, p);
    y = 860;
    o = Math.sin(p * Math.PI) * 0.45;
  }
  sheen.style.opacity = String(o);
  sheen.style.transform = `translate(${x}px, ${y}px)`;
}

function renderGrid(t) {
  const g = easeOutQuart(remap(t, 0.1, 1.35)) * (1 - easeInCubic(remap(t, 26.4, 27.6)));
  document.getElementById("grid").style.opacity = String(g * 0.28);
}

export function seek(frame) {
  if (!built) build();
  const t = frame / 60;
  const cam = camera(t);
  const world = document.getElementById("world");
  world.style.transform = `translate(${cam.x}px, ${cam.y}px) rotateX(${cam.rx}deg) rotateY(${cam.ry}deg) scale(${cam.s})`;
  const theme = applyTheme(t);
  renderHook(t);
  renderMid(t);
  renderFrags(t, cam);
  renderHero(t, cam);
  renderRows(t);
  renderChrome(t, theme);
  renderDetail(t);
  renderRail(t);
  renderNav(t);
  renderWidgets(t, cam);
  renderCursor(t, cam);
  renderCaption(t);
  renderLockup(t);
  renderSheen(t);
  renderGrid(t);
  document.getElementById("stage").dataset.t = t.toFixed(3);
}

async function ready() {
  const sample = "廣福邨太和鐵路搜索導航收藏站號轉乘荃灣尖沙咀";
  if (document.fonts) {
    await Promise.all([
      document.fonts.load(`400 32px "Noto Sans TC"`, sample),
      document.fonts.load(`500 32px "Noto Sans TC"`, sample),
      document.fonts.load(`600 76px "Noto Sans TC"`, "附近路線一目了然到站時間即時更新"),
      document.fonts.load(`700 52px "Noto Sans TC"`, sample),
      document.fonts.load(`700 300px "Noto Sans"`, "0123456789′"),
    ]);
    await document.fonts.ready;
  }
  build();
  const params = new URLSearchParams(location.search);
  if (params.has("render")) document.body.dataset.render = "1";
  const initial = Number(params.get("frame") || 0);
  seek(initial);
  const scrub = document.getElementById("scrub");
  if (scrub && !params.has("render")) {
    scrub.value = String(initial);
    scrub.addEventListener("input", () => seek(Number(scrub.value)));
  }
  window.__fontsOk = document.fonts.check(`700 52px "Noto Sans TC"`, "廣福邨");
}

window.seek = seek;
window.__ready = ready();
