/* Wallpaper plugin: paints the backdrop and adds a "壁纸" row under "更多" in the sidebar menu. */
window.__ModuleLoader__.load({
  id: 'dsh-wallpaper',
  factory(require) {
    const bundleUrl = '/plugins/dsh-wallpaper/';
    const prefsKey = 'dsh-wallpaper:v2';
    const legacyKey = 'dsh-wallpaper:v1';
    const paintKey = 'dshWallpaperPainted';
    const entryId = 'dsh-wallpaper-entry';
    const paintedProps = ['background-color', 'background-image', 'background-size', 'background-position', 'background-repeat', 'background-attachment'];
    const defaults = { image: '', scrim: 0.58, posX: 50, posY: 50, zoom: 110 };
    const icon = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="8.5" cy="9.5" r="1.6"/><path d="m4 17 5-5 4 4 3-3 4 4"/></svg>';

    const database = new Promise((resolve) => {
      try {
        const request = indexedDB.open('dsh-wallpaper', 1);
        request.onupgradeneeded = () => { request.result.createObjectStore('kv'); };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => resolve(null);
      } catch (error) { resolve(null); }
    });

    async function storePut(key, value) {
      const db = await database;
      if (!db) return false;
      return new Promise((resolve) => {
        try {
          const tx = db.transaction('kv', 'readwrite');
          tx.objectStore('kv').put(value, key);
          tx.oncomplete = () => resolve(true);
          tx.onerror = () => resolve(false);
          tx.onabort = () => resolve(false);
        } catch (error) { resolve(false); }
      });
    }

    async function storeGet(key) {
      const db = await database;
      if (!db) return null;
      return new Promise((resolve) => {
        try {
          const request = db.transaction('kv', 'readonly').objectStore('kv').get(key);
          request.onsuccess = () => resolve(request.result || null);
          request.onerror = () => resolve(null);
        } catch (error) { resolve(null); }
      });
    }

    async function storeDelete(key) {
      const db = await database;
      if (!db) return;
      try { db.transaction('kv', 'readwrite').objectStore('kv').delete(key); } catch (error) { /* ignore */ }
    }

    function readPrefs() {
      try { return JSON.parse(localStorage.getItem(prefsKey) || 'null') || {}; } catch (error) { return {}; }
    }
    function writePrefs(value) {
      try { localStorage.setItem(prefsKey, JSON.stringify(value)); return true; } catch (error) { return false; }
    }
    function clearLegacy() {
      try { if (localStorage.getItem(legacyKey)) localStorage.removeItem(legacyKey); } catch (error) { /* ignore */ }
    }

    async function readFileSettings() {
      try {
        const response = await fetch(`${bundleUrl}assets/wallpaper-config.svg?t=${Date.now()}`, { cache: 'no-store' });
        if (!response.ok) return defaults;
        const saved = await response.json();
        const scrim = Number(saved.scrim);
        const posX = Number(saved.x);
        const posY = Number(saved.y);
        const zoom = Number(saved.zoom);
        return {
          image: typeof saved.image === 'string' && saved.image.trim() ? saved.image.trim() : defaults.image,
          scrim: Number.isFinite(scrim) ? Math.min(1, Math.max(0, scrim)) : defaults.scrim,
          posX: Number.isFinite(posX) ? Math.min(100, Math.max(0, posX)) : defaults.posX,
          posY: Number.isFinite(posY) ? Math.min(100, Math.max(0, posY)) : defaults.posY,
          zoom: Number.isFinite(zoom) ? Math.min(250, Math.max(100, zoom)) : defaults.zoom,
        };
      } catch (error) { return defaults; }
    }

    function resolveAsset(image) {
      if (!image) return '';
      if (/^(https?:|data:|blob:|dsh-app:)/.test(image)) return image;
      return `${bundleUrl}${image.replace(/^\.?\//, '')}?t=${Date.now()}`;
    }

    function normalizeUpload(file) {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('读取失败 / Read failed'));
        reader.onload = () => {
          const image = new Image();
          image.onerror = () => reject(new Error('图片无法解码 / Cannot decode this image'));
          image.onload = () => {
            const limit = 2048;
            const scale = Math.min(1, limit / Math.max(image.naturalWidth, image.naturalHeight));
            const canvas = document.createElement('canvas');
            canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
            canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
            const context = canvas.getContext('2d');
            context.fillStyle = '#111';
            context.fillRect(0, 0, canvas.width, canvas.height);
            context.drawImage(image, 0, 0, canvas.width, canvas.height);
            resolve(canvas.toDataURL('image/jpeg', 0.82));
          };
          image.src = String(reader.result);
        };
        reader.readAsDataURL(file);
      });
    }

    return {
      apply(ctx) {
        let disposed = false;
        let painted = [];
        let pseudoPainted = [];
        let timers = [];
        let style = null;
        let panel = null;
        let entry = null;
        let fallback = null;
        let onPointerDown = null;
        let onKey = null;
        let imageValue = resolveAsset(defaults.image);
        let scrimValue = defaults.scrim;
        let posXValue = defaults.posX;
        let posYValue = defaults.posY;
        let zoomValue = 110;
        let imageAspect = 1.6;
        let assetImage = defaults.image;
        let observer = null;
        let videoMode = false;
        let videoEl = null;
        let videoUrl = null;
        let scrimEl = null;
        let fullMode = true;

        /* Keep the picture covering the window while zoom adds room for panning. */
        const backgroundSize = () => {
          const cover = Math.max(innerWidth, innerHeight * imageAspect);
          return `${((cover * (zoomValue / 100)) / innerWidth * 100).toFixed(2)}% auto`;
        };

        /* Make a surface see-through only. The picture lives on <body> (or the video layer),
           so no second copy can be scaled or offset differently on a nested surface. */
        const paint = (element) => {
          element.dataset[paintKey] = '1';
          element.style.setProperty('background-color', 'transparent', 'important');
          element.style.setProperty('background-image', 'none', 'important');
          element.style.setProperty('background-size', 'auto', 'important');
          element.style.setProperty('background-position', '0 0', 'important');
          element.style.setProperty('background-repeat', 'no-repeat', 'important');
          element.style.setProperty('background-attachment', 'scroll', 'important');
        };

        const isNearWhite = (bg) => {
          const m = /^rgba?\(([^)]+)\)$/.exec((bg || '').trim());
          if (!m) return false;
          const p = m[1].split(',').map(Number);
          return p.length >= 3 && p[0] > 200 && p[1] > 200 && p[2] > 200;
        };

        const paintSurfaces = () => {
          if (!videoMode && !imageValue) {
            if (painted.length || pseudoPainted.length) clearPaint();
            return;
          }
          const next = [];
          const nextPseudo = [];
          if (videoMode && fullMode) {
            const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
            while (walker.nextNode()) {
              const node = walker.currentNode;
              if (!/^(退出登录|log out|sign out)$/i.test((node.nodeValue || '').trim())) continue;
              let target = node.parentElement;
              for (let depth = 0; target && depth < 5; depth++, target = target.parentElement) {
                const rect = target.getBoundingClientRect();
                const row = rect.left <= innerWidth * 0.32 && rect.top >= innerHeight * 0.72 && rect.width >= innerWidth * 0.12 && rect.width <= innerWidth * 0.36 && rect.height >= 12 && rect.height <= 64;
                if (!row) continue;
                target.dataset.dshWallpaperClearPseudo = '1';
                nextPseudo.push(target);
                break;
              }
            }
            for (const element of document.body.querySelectorAll('*')) {
              const rect = element.getBoundingClientRect();
              const lowerLeftStrip = rect.left <= innerWidth * 0.02 && rect.top >= innerHeight * 0.85 && rect.width >= innerWidth * 0.15 && rect.width <= innerWidth * 0.24 && rect.height >= 12 && rect.height <= 36;
              if (!lowerLeftStrip) continue;
              element.dataset.dshWallpaperClearPseudo = '1';
              nextPseudo.push(element);
            }
          }
          for (const element of document.body.querySelectorAll('div, section, main, aside, header, footer, nav, form, button, textarea, input, ul, li, table, label, code, pre, mark')) {
            if (element.closest('[data-dsh-wallpaper-panel]') || element.id === entryId) continue;
            if (!element.dataset[paintKey]) {
              const styles = getComputedStyle(element);
              const rect = element.getBoundingClientRect();
              const opaque = !!styles.backgroundColor && !/^rgba\(0, 0, 0, 0\)$|transparent/.test(styles.backgroundColor);
              const big = opaque && rect.width >= innerWidth * 0.7 && rect.height >= innerHeight * 0.7;
              const bgi = styles.backgroundImage || '';
              const aggressive = videoMode && (fullMode || rect.left >= innerWidth * 0.2 || rect.width >= innerWidth * 0.85);
              const whiteGrad = aggressive && bgi.includes('gradient') && /255,\s*255,\s*255|255,\s*250,\s*250|#fff|white/i.test(bgi) && rect.top >= innerHeight * 0.45 && rect.width >= 20 && rect.height >= 12;
              const bar = aggressive && opaque && rect.width >= innerWidth * 0.85 && rect.height >= 24 && rect.height < innerHeight * 0.5;
              const light = aggressive && opaque && isNearWhite(styles.backgroundColor) && rect.width >= 30 && rect.height >= 12;
              const dock = aggressive && opaque && rect.top >= innerHeight * 0.72 && rect.width >= 20 && rect.height >= 12;
              const leftDock = videoMode && fullMode && rect.left <= innerWidth * 0.32 && rect.top >= innerHeight * 0.72 && rect.width >= innerWidth * 0.12 && rect.width <= innerWidth * 0.36 && rect.height >= 12 && rect.height <= 64;
              const pseudoIsWhite = (pseudo) => {
                const bg = pseudo.backgroundColor || '';
                const alpha = /rgba\([^)]*,\s*([\d.]+)\s*\)$/.exec(bg);
                const visible = !/^rgba\(0, 0, 0, 0\)$|transparent/.test(bg) && (!alpha || Number(alpha[1]) > 0.05);
                return (visible && isNearWhite(bg)) || (/gradient/i.test(pseudo.backgroundImage || '') && /255,\s*255,\s*255|#fff|white/i.test(pseudo.backgroundImage || ''));
              };
              const pseudoWhite = leftDock && (pseudoIsWhite(getComputedStyle(element, '::before')) || pseudoIsWhite(getComputedStyle(element, '::after')));
              if (pseudoWhite) {
                element.dataset.dshWallpaperClearPseudo = '1';
                nextPseudo.push(element);
              }
              if (!big && !whiteGrad && !bar && !light && !dock && !pseudoWhite) continue;
            }
            paint(element);
            next.push(element);
          }
          painted = next;
          for (const element of pseudoPainted) {
            if (!nextPseudo.includes(element)) delete element.dataset.dshWallpaperClearPseudo;
          }
          pseudoPainted = nextPseudo;
        };

        /* Remove every paint we applied so a mode switch restores the app's own styling. */
        const clearPaint = () => {
          for (const element of painted) {
            delete element.dataset[paintKey];
            for (const property of paintedProps) element.style.removeProperty(property);
          }
          painted = [];
          for (const element of pseudoPainted) delete element.dataset.dshWallpaperClearPseudo;
          pseudoPainted = [];
        };

        const render = () => {
          if (disposed) return;
          if (style) { style.remove(); style = null; }
          if (!videoMode && !imageValue) {
            /* Default mode: no picture at all, leave the app's own theme background alone. */
            clearPaint();
            removeVideo();
            return;
          }
          style = document.createElement('style');
          style.dataset.dshWallpaper = 'mist-valley';
          if (videoMode) {
            if (fullMode) {
              style.textContent = `
body {
  background-color: transparent !important;
}
* {
  box-shadow: none !important;
  backdrop-filter: none !important;
  -webkit-backdrop-filter: none !important;
}
[class*="_panel"], [class*="_composer"], [class*="_toolbar"], [class*="_footer"], [class*="_input"], [class*="_bar"], [class*="_dock"] {
  background: transparent !important;
  box-shadow: none !important;
  backdrop-filter: none !important;
}
[class*="_panel"]::before, [class*="_panel"]::after,
[class*="_composer"]::before, [class*="_composer"]::after,
[class*="_toolbar"]::before, [class*="_toolbar"]::after,
[class*="_footer"]::before, [class*="_footer"]::after,
[class*="_input"]::before, [class*="_input"]::after,
[class*="_bar"]::before, [class*="_bar"]::after,
 [class*="_dock"]::before, [class*="_dock"]::after,
 [data-dsh-wallpaper-clear-pseudo],
 [data-dsh-wallpaper-clear-pseudo]::before,
 [data-dsh-wallpaper-clear-pseudo]::after {
   background: none !important;
   background-color: transparent !important;
  background-image: none !important;
  box-shadow: none !important;
   backdrop-filter: none !important;
   filter: none !important;
}
`;
            } else {
              style.textContent = `
body {
  background-color: transparent !important;
}
`;
            }
          } else {
            style.textContent = `
body {
  background-color: var(--dsw-alias-bg-base, #0f1115) !important;
  background-image:
    linear-gradient(180deg,
      color-mix(in srgb, var(--dsw-alias-bg-base, #0f1115) ${Math.round(scrimValue * 72)}%, transparent) 0%,
      color-mix(in srgb, var(--dsw-alias-bg-base, #0f1115) ${Math.round(scrimValue * 100)}%, transparent) 50%,
      color-mix(in srgb, var(--dsw-alias-bg-base, #0f1115) ${Math.round(Math.min(1, scrimValue + 0.14) * 100)}%, transparent) 100%),
    url("${imageValue}") !important;
  background-repeat: no-repeat !important;
  background-position: ${posXValue}% ${posYValue}% !important;
  background-size: ${backgroundSize()} !important;
  background-attachment: fixed !important;
}
`;
          }
          document.head.append(style);
          ensureVideo();
          ensureScrim();
          paintSurfaces();
        };

        /* Learn the picture's aspect ratio so zoom can always keep it covering the window. */
        const measureImage = (source) => {
          if (!source) return;
          const probe = new Image();
          probe.onload = () => {
            if (disposed) return;
            imageAspect = probe.naturalWidth / probe.naturalHeight || 1.6;
            render();
          };
          probe.src = source;
        };

        /* Fixed full-window <video> that sits behind the UI and is tinted by the surface scrim. */
        function ensureVideo() {
          if (!videoMode || !videoUrl) { removeVideo(); return; }
          if (!videoEl) {
            videoEl = document.createElement('video');
            videoEl.autoplay = true;
            videoEl.loop = true;
            videoEl.muted = true;
            videoEl.defaultMuted = true;
            videoEl.playsInline = true;
            videoEl.setAttribute('playsinline', '');
            videoEl.setAttribute('muted', '');
            videoEl.dataset.dshWallpaperVideo = '1';
          }
          if (videoEl.src !== videoUrl) videoEl.src = videoUrl;
          videoEl.style.cssText = [
            'position:fixed', 'inset:0', 'width:100%', 'height:100%',
            'object-fit:cover',
            `object-position:${posXValue}% ${posYValue}%`,
            `transform:scale(${zoomValue / 100})`,
            'transform-origin:center center',
            `z-index:${fullMode ? -2 : -2147483648}`, 'pointer-events:none', 'background:transparent',
          ].join(';');
          if (!videoEl.isConnected) document.body.prepend(videoEl);
          const promise = videoEl.play && videoEl.play();
          if (promise && promise.catch) promise.catch(() => {});
        }

        function removeVideo() {
          if (videoEl && videoEl.isConnected) videoEl.remove();
          videoEl = null;
          if (videoUrl) { try { URL.revokeObjectURL(videoUrl); } catch (error) { /* ignore */ } videoUrl = null; }
          removeScrim();
        }

        function removeScrim() {
          if (scrimEl && scrimEl.isConnected) scrimEl.remove();
          scrimEl = null;
        }

        /* Full-window scrim between the video and the UI: dims the whole video evenly. */
        function ensureScrim() {
          if (!videoMode) { removeScrim(); return; }
          if (!scrimEl) {
            scrimEl = document.createElement('div');
            scrimEl.dataset.dshWallpaperScrim = '1';
            scrimEl.style.cssText = 'position:fixed;inset:0;pointer-events:none;';
          }
          scrimEl.style.zIndex = String(fullMode ? -1 : -2147483647);
          const pct = (v) => Math.round(v * 100);
          scrimEl.style.background = `linear-gradient(180deg,
            color-mix(in srgb, var(--dsw-alias-bg-base, #0f1115) ${pct(scrimValue * 0.72)}%, transparent) 0%,
            color-mix(in srgb, var(--dsw-alias-bg-base, #0f1115) ${pct(scrimValue)}%, transparent) 50%,
            color-mix(in srgb, var(--dsw-alias-bg-base, #0f1115) ${pct(Math.min(1, scrimValue + 0.14))}%, transparent) 100%)`;
          if (!scrimEl.isConnected) document.body.append(scrimEl);
        }

        const placePanel = (anchor = entry) => {
          if (!panel || !anchor) return;
          const rect = anchor.getBoundingClientRect();
          const width = 304;
          const left = Math.min(rect.left + 8, innerWidth - width - 16);
          const top = Math.min(Math.max(12, rect.top - 6), innerHeight - 420);
          panel.style.left = `${Math.max(12, left)}px`;
          panel.style.top = `${Math.max(12, top)}px`;
        };

        /* Fallback control for layouts where the sidebar row cannot be located. */
        const buildFallback = () => {
          if (entry || fallback) return;
          const chinese = /^zh/i.test(document.documentElement.lang || navigator.language || '');
          fallback = document.createElement('button');
          fallback.type = 'button';
          fallback.textContent = chinese ? '壁纸' : 'Wallpaper';
          fallback.style.cssText = [
            'position:fixed', 'left:16px', 'bottom:64px', 'z-index:2147483000',
            'padding:8px 14px', 'border-radius:999px', 'cursor:pointer',
            'border:1px solid var(--dsw-alias-border-l2, rgba(255,255,255,.16))',
            'background:var(--dsw-alias-bg-layer-1, rgba(28,28,30,.94))',
            'color:var(--dsw-alias-label-primary, #eee)', 'font:12px/1.4 inherit',
            'box-shadow:0 8px 22px rgba(0,0,0,.22)',
          ].join(';');
          fallback.addEventListener('click', () => {
            panel.style.display = panel.style.display === 'block' ? 'none' : 'block';
            placePanel(fallback);
          });
          document.body.append(fallback);
        };

        const buildPanel = () => {
          panel = document.createElement('section');
          panel.style.cssText = [
            'position:fixed', 'left:300px', 'top:120px', 'z-index:2147483001',
            'width:304px', 'display:none', 'max-height:min(560px, calc(100vh - 40px))', 'overflow:auto',
            'padding:14px', 'border-radius:14px',
            'background:var(--dsw-alias-bg-base, #101216)',
            'color:var(--dsw-alias-label-primary, #eee)',
            'border:1px solid var(--dsw-alias-border-l2, rgba(255,255,255,.12))',
            'box-shadow:0 18px 48px rgba(0,0,0,.35)',
            'font-family:system-ui, "Microsoft YaHei", sans-serif', 'font-size:13px', 'line-height:1.5',
          ].join(';');
          panel.dataset.dshWallpaperPanel = '1';
          panel.style.setProperty('box-shadow', '0 18px 48px rgba(0,0,0,.42)', 'important');
          panel.innerHTML = `
<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px">
  <strong style="font-size:14px">壁纸 · Wallpaper</strong>
  <button type="button" data-close style="border:0;background:transparent;color:inherit;opacity:.6;cursor:pointer;font-size:16px;line-height:1">×</button>
</div>
<div data-preview style="height:88px;border-radius:10px;background-color:rgba(0,0,0,.15);background-position:center;background-size:cover;margin-bottom:12px;border:1px solid var(--dsw-alias-border-l2, rgba(255,255,255,.12))"></div>
<div style="display:flex;gap:8px;margin-bottom:8px">
  <label style="flex:1;text-align:center;padding:7px 10px;border-radius:9px;cursor:pointer;background:var(--dsw-alias-button-primary-fill, #2f6fed);color:var(--dsw-alias-label-primary-foreground, #fff);font-size:12px">
    图片 / 视频<input type="file" accept="image/*,video/*" data-file style="display:none">
  </label>
  <button type="button" data-reset style="flex:0 0 auto;padding:7px 10px;border-radius:9px;cursor:pointer;border:1px solid var(--dsw-alias-border-l2, rgba(255,255,255,.16));background:transparent;color:inherit;font-size:12px">恢复默认 / Reset</button>
</div>
<label style="display:flex;align-items:center;justify-content:space-between;margin:0 0 10px;font-size:12px;opacity:.85;cursor:pointer">
  <span>全屏壁纸 / Fullscreen wallpaper</span>
  <input type="checkbox" data-fullscreen style="accent-color:var(--dsw-alias-brand-primary,#6ea8ff);width:16px;height:16px;cursor:pointer">
</label>
<p data-status style="margin:0 0 10px;min-height:16px;font-size:11px;line-height:1.4;color:var(--dsw-alias-label-secondary, #999)"></p>
<label for="dsh-wallpaper-scrim" style="display:block;font-size:12px;opacity:.75;margin-bottom:6px">
  薄纱浓度 / Scrim <span data-value style="float:right;opacity:.9"></span>
</label>
<input id="dsh-wallpaper-scrim" type="range" min="0" max="100" step="1" data-scrim style="width:100%;accent-color:var(--dsw-alias-brand-primary, #6ea8ff)">
<p style="margin:8px 0 0;font-size:11px;line-height:1.5;opacity:.55">数值越大，壁纸越淡、文字越清楚；设置保存在本机。Higher means a fainter picture and clearer text; saved on this device.</p>
<div style="display:flex;gap:10px;margin-top:12px">
  <label for="dsh-wallpaper-x" style="flex:1;font-size:12px;opacity:.75">
    水平 / Horizontal <span data-x-value style="float:right;opacity:.9"></span>
    <input id="dsh-wallpaper-x" type="range" min="0" max="100" step="1" data-x style="width:100%;accent-color:var(--dsw-alias-brand-primary, #6ea8ff)">
  </label>
  <label for="dsh-wallpaper-y" style="flex:1;font-size:12px;opacity:.75">
    垂直 / Vertical <span data-y-value style="float:right;opacity:.9"></span>
    <input id="dsh-wallpaper-y" type="range" min="0" max="100" step="1" data-y style="width:100%;accent-color:var(--dsw-alias-brand-primary, #6ea8ff)">
  </label>
</div>
<p style="margin:6px 0 0;font-size:11px;line-height:1.5;opacity:.55">拖动两个滑块移动图片：0% 靠左/上，100% 靠右/下。Drag to move the picture.</p>
<label for="dsh-wallpaper-zoom" style="display:block;font-size:12px;opacity:.75;margin:12px 0 6px">
  缩放 / Zoom <span data-zoom-value style="float:right;opacity:.9"></span>
</label>
<input id="dsh-wallpaper-zoom" type="range" min="100" max="250" step="5" data-zoom style="width:100%;accent-color:var(--dsw-alias-brand-primary, #6ea8ff)">
<p style="margin:6px 0 0;font-size:11px;line-height:1.5;opacity:.55">放大图片后，上下左右才有更多可移动空间。Zoom in to pan freely.</p>
<p data-debug style="margin:6px 0 0;font-size:10px;line-height:1.4;opacity:.5;word-break:break-all"></p>
`;
          document.body.append(panel);

          const preview = panel.querySelector('[data-preview]');
          const range = panel.querySelector('[data-scrim]');
          const value = panel.querySelector('[data-value]');
          const xRange = panel.querySelector('[data-x]');
          const yRange = panel.querySelector('[data-y]');
          const xValue = panel.querySelector('[data-x-value]');
          const yValue = panel.querySelector('[data-y-value]');
          const zoomRange = panel.querySelector('[data-zoom]');
          const zoomLabel = panel.querySelector('[data-zoom-value]');
          const status = panel.querySelector('[data-status]');
          const debug = panel.querySelector('[data-debug]');
          const fullToggle = panel.querySelector('[data-fullscreen]');

          const sync = () => {
            if (videoMode || !imageValue) {
              preview.style.backgroundImage = '';
              preview.style.backgroundColor = 'rgba(0,0,0,.28)';
            } else {
              preview.style.backgroundImage = `url("${imageValue}")`;
              preview.style.backgroundColor = '';
            }
            preview.style.backgroundPosition = `${posXValue}% ${posYValue}%`;
            range.value = String(Math.round(scrimValue * 100));
            value.textContent = `${Math.round(scrimValue * 100)}%`;
            xRange.value = String(Math.round(posXValue));
            yRange.value = String(Math.round(posYValue));
            xValue.textContent = `${Math.round(posXValue)}%`;
            yValue.textContent = `${Math.round(posYValue)}%`;
            zoomRange.value = String(Math.round(zoomValue));
            zoomLabel.textContent = `${Math.round(zoomValue)}%`;
            fullToggle.checked = fullMode;
          };
          panel.__sync = sync;
          const setStatus = (message, isError = false) => {
            status.textContent = message;
            status.style.color = isError ? 'var(--dsw-alias-state-error-primary, #f07178)' : 'var(--dsw-alias-label-secondary, #999)';
          };

          panel.querySelector('[data-close]').addEventListener('click', () => { panel.style.display = 'none'; });
          panel.querySelector('[data-reset]').addEventListener('click', () => {
            storeDelete('image');
            storeDelete('video');
            videoMode = false;
            removeVideo();
            clearPaint();
            imageValue = resolveAsset(assetImage);
            scrimValue = defaults.scrim;
            posXValue = defaults.posX;
            posYValue = defaults.posY;
            zoomValue = defaults.zoom;
            measureImage(imageValue);
            writePrefs({ ...readPrefs(), kind: 'asset', asset: assetImage, scrim: scrimValue, posX: posXValue, posY: posYValue, zoom: zoomValue });
            setStatus(imageValue ? '' : '已恢复默认：主题背景 / Default: plain background');
            sync();
            render();
          });

          panel.querySelector('[data-file]').addEventListener('change', async (event) => {
            const file = event.target.files && event.target.files[0];
            if (!file) return;
            setStatus('处理中… / Processing…');
            try {
              const isVideo = /^video\//.test(file.type || '') || /\.(mp4|webm|mkv|mov|m4v|ogv)$/i.test(file.name || '');
              if (isVideo) {
                if (!await storePut('video', file)) throw new Error('存储不可用，无法保存 / Storage unavailable');
                await storeDelete('image');
                if (!videoMode) clearPaint();
                videoMode = true;
                if (videoUrl) { try { URL.revokeObjectURL(videoUrl); } catch (error) { /* ignore */ } }
                videoUrl = URL.createObjectURL(file);
                ensureVideo();
                writePrefs({ ...readPrefs(), kind: 'video', scrim: scrimValue, posX: posXValue, posY: posYValue, zoom: zoomValue });
                setStatus('视频已应用 / Video applied');
              } else {
                const dataUrl = await normalizeUpload(file);
                if (!await storePut('image', dataUrl)) throw new Error('存储不可用，无法保存 / Storage unavailable');
                await storeDelete('video');
                if (videoMode) clearPaint();
                videoMode = false;
                removeVideo();
                imageValue = dataUrl;
                measureImage(imageValue);
                writePrefs({ ...readPrefs(), kind: 'stored', scrim: scrimValue, posX: posXValue, posY: posYValue, zoom: zoomValue });
                setStatus('已应用 / Picture applied');
              }
              sync();
              render();
            } catch (error) {
              setStatus(String((error && error.message) || error), true);
            } finally {
              event.target.value = '';
            }
          });

          fullToggle.addEventListener('change', () => {
            fullMode = fullToggle.checked;
            writePrefs({ ...readPrefs(), fullMode });
            clearPaint();
            render();
          });

          let frame = 0;
          range.addEventListener('input', () => {
            scrimValue = Number(range.value) / 100;
            value.textContent = `${range.value}%`;
            if (!frame) frame = requestAnimationFrame(() => { frame = 0; render(); });
          });
          range.addEventListener('change', () => {
            writePrefs({ ...readPrefs(), scrim: scrimValue });
          });

          let posFrame = 0;
          const refreshPosition = () => {
            xValue.textContent = `${xRange.value}%`;
            yValue.textContent = `${yRange.value}%`;
            preview.style.backgroundPosition = `${xRange.value}% ${yRange.value}%`;
            if (!posFrame) posFrame = requestAnimationFrame(() => { posFrame = 0; render(); reportPosition(); });
          };
          xRange.addEventListener('input', () => { posXValue = Number(xRange.value); refreshPosition(); });
          yRange.addEventListener('input', () => { posYValue = Number(yRange.value); refreshPosition(); });
          const savePosition = () => writePrefs({ ...readPrefs(), posX: posXValue, posY: posYValue });
          const reportPosition = () => setTimeout(() => {
            const painted = document.querySelector('div[data-dsh-wallpaper-painted]');
            const rect = painted ? painted.getBoundingClientRect() : null;
            debug.textContent = `body ${getComputedStyle(document.body).backgroundPosition} · layer ${painted ? getComputedStyle(painted).backgroundPosition : '-'} · ${rect ? Math.round(rect.width) + 'x' + Math.round(rect.height) : ''} · vp ${innerWidth}x${innerHeight}`;
          }, 120);
          xRange.addEventListener('change', savePosition);
          yRange.addEventListener('change', savePosition);

          let zoomFrame = 0;
          zoomRange.addEventListener('input', () => {
            zoomValue = Number(zoomRange.value);
            zoomLabel.textContent = `${zoomRange.value}%`;
            if (!zoomFrame) zoomFrame = requestAnimationFrame(() => { zoomFrame = 0; render(); reportPosition(); });
          });
          zoomRange.addEventListener('change', () => writePrefs({ ...readPrefs(), zoom: zoomValue }));

          onKey = (event) => { if (event.key === 'Escape' && panel.style.display === 'block') panel.style.display = 'none'; };
          document.addEventListener('keydown', onKey);
          onPointerDown = (event) => {
            if (panel.style.display !== 'block') return;
            if (panel.contains(event.target) || (entry && entry.contains(event.target))) return;
            panel.style.display = 'none';
          };
          document.addEventListener('pointerdown', onPointerDown, true);
        };

        /* Find the sidebar's "更多 / More" row: label first, then its menu attributes. */
        const menuRows = () => [...document.querySelectorAll('button, [role="button"], a')]
          .filter((element) => {
            const rect = element.getBoundingClientRect();
            return rect.width > 40 && rect.height > 20 && rect.top < innerHeight * 0.6 && rect.left < Math.min(340, innerWidth * 0.4);
          });
        const findMoreRow = () => {
          const rows = menuRows();
          const labels = ['更多', 'More', 'Weitere', 'その他'];
          return rows.find((element) => labels.includes(element.textContent.trim()))
            || rows.find((element) => element.hasAttribute('aria-haspopup') && element.hasAttribute('aria-expanded'));
        };

        /* Clone the menu row so the new entry uses the app's own styling. */
        const buildEntry = () => {
          if (entry && document.contains(entry)) return true;
          const more = findMoreRow();
          if (!more) return false;
          const chinese = /^zh/i.test(document.documentElement.lang || navigator.language || '');
          const label = chinese ? '壁纸' : 'Wallpaper';

          const row = more.cloneNode(true);
          row.id = entryId;
          row.removeAttribute('aria-controls');
          row.removeAttribute('aria-expanded');
          row.removeAttribute('aria-haspopup');
          row.setAttribute('title', chinese ? '壁纸设置' : 'Wallpaper settings');

          const walker = document.createTreeWalker(row, NodeFilter.SHOW_TEXT);
          let renamed = false;
          while (walker.nextNode()) {
            const node = walker.currentNode;
            if (/^(更多|More|Weitere|その他)$/.test(node.nodeValue.trim())) {
              node.nodeValue = node.nodeValue.replace(/(更多|More|Weitere|その他)/, label);
              renamed = true;
            }
          }
          if (!renamed) { row.textContent = label; row.insertAdjacentHTML('afterbegin', icon); }

          const svg = row.querySelector('svg');
          if (svg) svg.outerHTML = icon;

          row.addEventListener('click', (event) => {
            event.preventDefault();
            event.stopPropagation();
            panel.style.display = panel.style.display === 'block' ? 'none' : 'block';
            placePanel();
            if (panel.__sync) panel.__sync();
          });
          more.insertAdjacentElement('afterend', row);
          entry = row;
          if (fallback) { fallback.remove(); fallback = null; }
          return true;
        };

        const mount = () => {
          clearLegacy();
          buildPanel();
          const prefs = readPrefs();

          let waited = 0;
          const waitForMenu = setInterval(() => {
            waited += 250;
            if (buildEntry() || waited > 20000) clearInterval(waitForMenu);
            if (!entry && waited > 8000) buildFallback();
          }, 250);

          let repaintTimer = 0;
          const scheduleRepaint = () => {
            if (disposed || repaintTimer) return;
            repaintTimer = setTimeout(() => {
              repaintTimer = 0;
              if (!disposed) { if (videoMode) { ensureVideo(); ensureScrim(); } paintSurfaces(); }
            }, 220);
          };

          observer = new MutationObserver(() => {
            if (!entry || !document.contains(entry)) buildEntry();
            scheduleRepaint();
          });
          observer.observe(document.body, { childList: true, subtree: true });

          /* Theme switches restyle the surfaces, so recolour the scrim as well. */
          const themeObserver = new MutationObserver(scheduleRepaint);
          themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'style', 'data-theme'] });

          /* The interface replaces whole panels when sessions change; repaint any that went missing. */
          const watchdog = setInterval(() => {
            if (disposed) return;
            if (videoMode) {
              if (!videoEl || !videoEl.isConnected) ensureVideo();
              if (!scrimEl || !scrimEl.isConnected) ensureScrim();
            }
            const lost = painted.length === 0 || painted.some((element) => !document.contains(element));
            if (lost) paintSurfaces();
          }, 2000);

          const onResize = () => render();
          addEventListener('resize', onResize);

          readFileSettings().then(async (fileSettings) => {
            if (disposed) return;
            assetImage = fileSettings.image;
            scrimValue = Number.isFinite(Number(prefs.scrim)) ? Math.min(1, Math.max(0, Number(prefs.scrim))) : fileSettings.scrim;
            posXValue = Number.isFinite(Number(prefs.posX)) ? Math.min(100, Math.max(0, Number(prefs.posX))) : fileSettings.posX;
            posYValue = Number.isFinite(Number(prefs.posY)) ? Math.min(100, Math.max(0, Number(prefs.posY))) : fileSettings.posY;
            zoomValue = Number.isFinite(Number(prefs.zoom)) ? Math.min(250, Math.max(100, Number(prefs.zoom))) : fileSettings.zoom;
            fullMode = prefs.fullMode === undefined ? true : !!prefs.fullMode;
            if (prefs.kind === 'video') {
              const blob = await storeGet('video');
              if (disposed) return;
              if (blob) {
                videoMode = true;
                if (videoUrl) { try { URL.revokeObjectURL(videoUrl); } catch (error) { /* ignore */ } }
                videoUrl = URL.createObjectURL(blob);
                ensureVideo();
                render();
                timers = [600, 1800].map((delay) => setTimeout(() => { if (!disposed) paintSurfaces(); }, delay));
                return;
              }
            }
            let stored = null;
            if (prefs.kind === 'stored') stored = await storeGet('image');
            if (disposed) return;
            imageValue = stored || resolveAsset(assetImage);
            measureImage(imageValue);
            render();
            timers = [600, 1800].map((delay) => setTimeout(() => { if (!disposed) paintSurfaces(); }, delay));
          });

          return () => {
            disposed = true;
            clearInterval(waitForMenu);
            clearInterval(watchdog);
            clearTimeout(repaintTimer);
            if (themeObserver) themeObserver.disconnect();
            timers.forEach(clearTimeout);
            if (observer) observer.disconnect();
            removeEventListener('resize', onResize);
            if (onPointerDown) document.removeEventListener('pointerdown', onPointerDown, true);
            if (onKey) document.removeEventListener('keydown', onKey);
            if (panel) panel.remove();
            removeVideo();
            if (entry) entry.remove();
            if (fallback) fallback.remove();
            for (const element of painted) {
              delete element.dataset[paintKey];
              for (const property of paintedProps) element.style.removeProperty(property);
            }
            if (style) style.remove();
          };
        };

        if (typeof ctx.effect === 'function') ctx.effect(mount);
        else mount();
      },
    };
  },
});
