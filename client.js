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
    const defaults = { image: 'assets/wallpaper.svg', scrim: 0.58, posX: 50, posY: 50 };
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
        return {
          image: typeof saved.image === 'string' && saved.image.trim() ? saved.image.trim() : defaults.image,
          scrim: Number.isFinite(scrim) ? Math.min(1, Math.max(0, scrim)) : defaults.scrim,
          posX: Number.isFinite(posX) ? Math.min(100, Math.max(0, posX)) : defaults.posX,
          posY: Number.isFinite(posY) ? Math.min(100, Math.max(0, posY)) : defaults.posY,
        };
      } catch (error) { return defaults; }
    }

    function resolveAsset(image) {
      if (/^(https?:|data:|blob:|dsh-app:)/.test(image)) return image;
      return `${bundleUrl}${image.replace(/^\.?\//, '')}?t=${Date.now()}`;
    }

    function scrimTint() {
      const channels = getComputedStyle(document.body).backgroundColor.match(/[\d.]+/g);
      const [r, g, b] = channels || [15, 17, 21];
      return (alpha) => `rgba(${r}, ${g}, ${b}, ${alpha})`;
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
        let assetImage = defaults.image;
        let observer = null;

        const paint = (element, tint, scrim) => {
          element.dataset[paintKey] = '1';
          element.style.setProperty('background-color', 'transparent', 'important');
          element.style.setProperty('background-image',
            `linear-gradient(180deg, ${tint(scrim * 0.72)} 0%, ${tint(scrim)} 50%, ${tint(Math.min(1, scrim + 0.14))} 100%), url("${imageValue}")`,
            'important');
          element.style.setProperty('background-size', 'cover', 'important');
          element.style.setProperty('background-position', `${posXValue}% ${posYValue}%`, 'important');
          element.style.setProperty('background-repeat', 'no-repeat', 'important');
          element.style.setProperty('background-attachment', 'fixed', 'important');
        };

        const paintSurfaces = () => {
          const tint = scrimTint();
          const next = [];
          for (const element of document.body.querySelectorAll('div, section, main, aside')) {
            if (!element.dataset[paintKey]) {
              const styles = getComputedStyle(element);
              if (!styles.backgroundColor || /^rgba\(0, 0, 0, 0\)$|transparent/.test(styles.backgroundColor)) continue;
              const rect = element.getBoundingClientRect();
              if (rect.width < innerWidth * 0.7 || rect.height < innerHeight * 0.7) continue;
            }
            paint(element, tint, scrimValue);
            next.push(element);
          }
          painted = next;
        };

        const render = () => {
          if (disposed) return;
          if (style) style.remove();
          style = document.createElement('style');
          style.dataset.dshWallpaper = 'mist-valley';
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
  background-size: cover !important;
  background-attachment: fixed !important;
}
`;
          document.head.append(style);
          paintSurfaces();
        };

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
            'background:var(--dsw-alias-bg-layer-1, rgba(24,24,26,.97))',
            'color:var(--dsw-alias-label-primary, #eee)',
            'border:1px solid var(--dsw-alias-border-l2, rgba(255,255,255,.12))',
            'box-shadow:0 18px 48px rgba(0,0,0,.35)',
            'font-family:system-ui, "Microsoft YaHei", sans-serif', 'font-size:13px', 'line-height:1.5',
          ].join(';');
          panel.innerHTML = `
<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px">
  <strong style="font-size:14px">壁纸 · Wallpaper</strong>
  <button type="button" data-close style="border:0;background:transparent;color:inherit;opacity:.6;cursor:pointer;font-size:16px;line-height:1">×</button>
</div>
<div data-preview style="height:88px;border-radius:10px;background-color:rgba(0,0,0,.15);background-position:center;background-size:cover;margin-bottom:12px;border:1px solid var(--dsw-alias-border-l2, rgba(255,255,255,.12))"></div>
<div style="display:flex;gap:8px;margin-bottom:8px">
  <label style="flex:1;text-align:center;padding:7px 10px;border-radius:9px;cursor:pointer;background:var(--dsw-alias-button-primary-fill, #2f6fed);color:var(--dsw-alias-label-primary-foreground, #fff);font-size:12px">
    选择图片 / Choose<input type="file" accept="image/*" data-file style="display:none">
  </label>
  <button type="button" data-reset style="flex:0 0 auto;padding:7px 10px;border-radius:9px;cursor:pointer;border:1px solid var(--dsw-alias-border-l2, rgba(255,255,255,.16));background:transparent;color:inherit;font-size:12px">恢复默认 / Reset</button>
</div>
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
`;
          document.body.append(panel);

          const preview = panel.querySelector('[data-preview]');
          const range = panel.querySelector('[data-scrim]');
          const value = panel.querySelector('[data-value]');
          const xRange = panel.querySelector('[data-x]');
          const yRange = panel.querySelector('[data-y]');
          const xValue = panel.querySelector('[data-x-value]');
          const yValue = panel.querySelector('[data-y-value]');
          const status = panel.querySelector('[data-status]');

          const sync = () => {
            preview.style.backgroundImage = `url("${imageValue}")`;
            preview.style.backgroundPosition = `${posXValue}% ${posYValue}%`;
            range.value = String(Math.round(scrimValue * 100));
            value.textContent = `${Math.round(scrimValue * 100)}%`;
            xRange.value = String(Math.round(posXValue));
            yRange.value = String(Math.round(posYValue));
            xValue.textContent = `${Math.round(posXValue)}%`;
            yValue.textContent = `${Math.round(posYValue)}%`;
          };
          panel.__sync = sync;
          const setStatus = (message, isError = false) => {
            status.textContent = message;
            status.style.color = isError ? 'var(--dsw-alias-state-error-primary, #f07178)' : 'var(--dsw-alias-label-secondary, #999)';
          };

          panel.querySelector('[data-close]').addEventListener('click', () => { panel.style.display = 'none'; });
          panel.querySelector('[data-reset]').addEventListener('click', () => {
            storeDelete('image');
            imageValue = resolveAsset(assetImage);
            scrimValue = defaults.scrim;
            posXValue = defaults.posX;
            posYValue = defaults.posY;
            writePrefs({ kind: 'asset', asset: assetImage, scrim: scrimValue, posX: posXValue, posY: posYValue });
            setStatus('');
            sync();
            render();
          });

          panel.querySelector('[data-file]').addEventListener('change', async (event) => {
            const file = event.target.files && event.target.files[0];
            if (!file) return;
            setStatus('处理中… / Processing…');
            try {
              const dataUrl = await normalizeUpload(file);
              if (!await storePut('image', dataUrl)) throw new Error('存储不可用，无法保存 / Storage unavailable');
              imageValue = dataUrl;
              writePrefs({ kind: 'stored', scrim: scrimValue, posX: posXValue, posY: posYValue });
              setStatus('已应用 / Picture applied');
              sync();
              render();
            } catch (error) {
              setStatus(String((error && error.message) || error), true);
            } finally {
              event.target.value = '';
            }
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
            if (!posFrame) posFrame = requestAnimationFrame(() => { posFrame = 0; render(); });
          };
          xRange.addEventListener('input', () => { posXValue = Number(xRange.value); refreshPosition(); });
          yRange.addEventListener('input', () => { posYValue = Number(yRange.value); refreshPosition(); });
          const savePosition = () => writePrefs({ ...readPrefs(), posX: posXValue, posY: posYValue });
          xRange.addEventListener('change', savePosition);
          yRange.addEventListener('change', savePosition);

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

          observer = new MutationObserver(() => {
            if (!entry || !document.contains(entry)) buildEntry();
          });
          observer.observe(document.body, { childList: true, subtree: true });

          readFileSettings().then(async (fileSettings) => {
            if (disposed) return;
            assetImage = fileSettings.image;
            scrimValue = Number.isFinite(Number(prefs.scrim)) ? Math.min(1, Math.max(0, Number(prefs.scrim))) : fileSettings.scrim;
            posXValue = Number.isFinite(Number(prefs.posX)) ? Math.min(100, Math.max(0, Number(prefs.posX))) : fileSettings.posX;
            posYValue = Number.isFinite(Number(prefs.posY)) ? Math.min(100, Math.max(0, Number(prefs.posY))) : fileSettings.posY;
            let stored = null;
            if (prefs.kind === 'stored') stored = await storeGet('image');
            if (disposed) return;
            imageValue = stored || resolveAsset(assetImage);
            render();
            timers = [600, 1800].map((delay) => setTimeout(() => { if (!disposed) paintSurfaces(); }, delay));
          });

          return () => {
            disposed = true;
            clearInterval(waitForMenu);
            timers.forEach(clearTimeout);
            if (observer) observer.disconnect();
            if (onPointerDown) document.removeEventListener('pointerdown', onPointerDown, true);
            if (onKey) document.removeEventListener('keydown', onKey);
            if (panel) panel.remove();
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
