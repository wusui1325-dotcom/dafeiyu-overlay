# Wusper ETA 宣傳片

30.0 秒、2560×1440、60 fps。介面以 HTML 重繪，每一格只由影格編號決定。

成片在 `out/wusper-eta-promo-2560x1440.mp4`。分鏡、示例站名與音效表在 `PLAN.md`。檢查紀錄在 `REPORT.md`。

## 重渲

```bash
npm install
npx playwright install chromium   # 若本機 Chrome 不可用再安裝
npm run stills                    # 關鍵靜態格 → out/stills/
npm run render                    # 1800 格 JPEG → frames/
npm run audio                     # out/bed.wav
```

合成（響度數值以當次 `loudnorm` 測量為準）：

```bash
ffmpeg -y -framerate 60 -i frames/f%05d.jpg -i out/bed.wav \
  -filter_complex "[1:a]loudnorm=I=-14:TP=-1.5:LRA=11[a]" \
  -map 0:v -map "[a]" \
  -c:v libx264 -pix_fmt yuv420p -crf 18 -preset medium -tune animation \
  -c:a aac -b:a 192k -ar 48000 -ac 2 \
  -movflags +faststart \
  out/wusper-eta-promo-2560x1440.mp4
```

半尺寸草稿：`npm run draft`（`--scale 0.5`）。單格：`node render.mjs --frame 600`。

預覽可開 `index.html`，底部滑桿呼叫同一個 `seek()`。加 `?render=1` 會藏起滑桿。

字體是 Noto Sans 與 Noto Sans TC（OFL），由 `@fontsource` 以檔案引入，不在播放時連網。
