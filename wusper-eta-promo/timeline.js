/** Single clock for picture, events, and sound. 120 BPM, 30.0s, 60 fps. */

export const FPS = 60;
export const DURATION = 30;
export const FRAMES = 1800;
export const BPM = 120;

/** On-screen routes and places are 示例, not official statistics. */
export const ROUTES = [
  {
    id: "72X",
    dir: "大埔中心",
    dirAlt: "旺角（柏景灣）",
    stop: "廣福邨",
    eta: 3,
    flipAt: 10.0,
  },
  { id: "74X", dir: "觀塘碼頭", stop: "廣福邨", eta: 6 },
  { id: "271", dir: "尖沙咀", stop: "廣福邨", eta: 9 },
  { id: "73X", dir: "荃灣（如心廣場）", stop: "廣福邨", eta: 12 },
  {
    id: "272X",
    dir: "大埔中心",
    dirAlt: "旺角（柏景灣）",
    stop: "大埔中心",
    eta: null,
    flipAt: 11.5,
  },
];

export const STOPS = [
  { name: "廣福邨", eta: "3′", n: "1", expand: true },
  { name: "廣福道轉車站", eta: "6′", n: "2" },
  { name: "大埔中心", eta: "9′", n: "3" },
  { name: "大埔墟站", eta: "12′", n: "4" },
];

export const RAIL_STOPS = [
  { name: "大埔墟", eta: "4′", y: 150 },
  { name: "太和", eta: "7′", y: 310 },
  { name: "粉嶺", eta: "11′", y: 520 },
  { name: "上水", eta: "16′", y: 700 },
];

export const TABS = [
  { id: "fav", label: "收藏" },
  { id: "bus", label: "巴士" },
  { id: "rail", label: "鐵路" },
  { id: "search", label: "搜索" },
  { id: "nav", label: "導航" },
];

export const TOOLS = ["轉向", "頂端", "底端", "最近", "站號"];

export const CAPTIONS = [
  { t0: 2.2, t1: 5.05, html: "資訊過載" },
  { t0: 5.9, t1: 7.45, html: "Wusper ETA" },
  { t0: 7.75, t1: 12.2, html: "附近路線<br>一目了然" },
  { t0: 12.85, t1: 17.15, html: "到站時間<br>即時更新" },
  { t0: 17.6, t1: 21.15, html: "巴士、鐵路、導航" },
  { t0: 21.7, t1: 25.25, html: "桌面組件<br>抬頭即見" },
];

/** Sound events. Types are synthesized in audio.mjs. Family A before 5.5s, family B after. */
export const SFX = [
  { t: 0.06, type: "grain", amp: 0.22 },
  { t: 0.28, type: "grain", amp: 0.16 },
  { t: 0.47, type: "tick", freq: 880, amp: 0.1 },
  { t: 0.71, type: "grain", amp: 0.18 },
  { t: 1.0, type: "glass", amp: 0.34 },
  { t: 2.0, type: "grain", amp: 0.2 },
  { t: 2.18, type: "tick", freq: 740, amp: 0.11 },
  { t: 2.48, type: "tick", freq: 990, amp: 0.1 },
  { t: 2.78, type: "grain", amp: 0.16 },
  { t: 3.12, type: "tick", freq: 820, amp: 0.1 },
  { t: 3.55, type: "tick", freq: 1110, amp: 0.09 },
  { t: 4.25, type: "tick", freq: 660, amp: 0.12 },
  { t: 5.5, type: "whoosh", amp: 0.28 },
  { t: 5.5, type: "chord", amp: 0.26 },
  { t: 6.15, type: "tick", freq: 1568, amp: 0.12 },
  { t: 6.2, type: "tick", freq: 1760, amp: 0.1 },
  { t: 6.26, type: "tick", freq: 1568, amp: 0.08 },
  { t: 6.31, type: "tick", freq: 1976, amp: 0.08 },
  { t: 6.37, type: "tick", freq: 1568, amp: 0.07 },
  { t: 6.42, type: "tick", freq: 1760, amp: 0.07 },
  { t: 8.0, type: "tick", freq: 1176, amp: 0.08 },
  { t: 10.0, type: "glass", amp: 0.22 },
  { t: 11.5, type: "tick", freq: 1568, amp: 0.12 },
  { t: 12.5, type: "tick", freq: 1318, amp: 0.16 },
  { t: 13.35, type: "tick", freq: 1760, amp: 0.08 },
  { t: 13.43, type: "tick", freq: 1976, amp: 0.07 },
  { t: 13.51, type: "tick", freq: 1568, amp: 0.07 },
  { t: 13.59, type: "tick", freq: 1760, amp: 0.06 },
  { t: 15.5, type: "glass", amp: 0.2 },
  { t: 17.5, type: "tick", freq: 1176, amp: 0.16 },
  { t: 19.5, type: "tick", freq: 1568, amp: 0.14 },
  { t: 20.0, type: "glass", amp: 0.16 },
  { t: 20.5, type: "glass", amp: 0.16 },
  { t: 20.78, type: "tick", freq: 1760, amp: 0.1 },
  { t: 20.86, type: "tick", freq: 1976, amp: 0.09 },
  { t: 21.5, type: "glass", amp: 0.22 },
  { t: 23.5, type: "tick", freq: 2093, amp: 0.14 },
  { t: 26.5, type: "chord", amp: 0.3 },
  { t: 28.5, type: "tick", freq: 1568, amp: 0.08 },
];
