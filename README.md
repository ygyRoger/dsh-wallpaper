# dsh-wallpaper

A wallpaper plugin for [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness): it paints a picture behind the chat interface and adds a **壁纸** entry in the left sidebar menu, with picture upload and a scrim slider.

![Mist valley wallpaper](docs/preview.png)

## Features

- One continuous picture behind the sidebar, chat area and footer. The plugin repaints the app's large opaque surfaces with the same fixed artwork plus a translucent scrim tinted with the current theme colour, so text keeps its contrast in both light and dark appearance.
- **壁纸 / Wallpaper** entry in the sidebar menu (under 插件 / 自动化任务 / 更多, or under More in English). Opens a small panel with:
  - 选择图片 / Choose — pick any image; it is downscaled to at most 2048 px and kept in the browser's IndexedDB.
  - 薄纱浓度 / Scrim — scrim strength from 0 (picture at full strength) to 100 (almost plain theme colour).
  - 水平 / 垂直位置 — two sliders that move the picture: 0% pins it to the left/top edge, 100% to the right/bottom edge.
  - 恢复默认 / Reset — back to the bundled artwork.
- The menu entry follows the interface language (壁纸 for Chinese, Wallpaper otherwise). If a future layout cannot be located, a small fallback button appears above the account row.
- Settings apply immediately and are remembered on this device.
- No network access, no uploads: pictures never leave the machine.

## Install

### From a local folder

1. Clone this repository.
2. In DeepSeek Harness open **插件** → **添加插件** and choose the repository folder (the folder containing `package.json`).

### From npm (after publishing)

```sh
npm publish
```

Then install the package name `dsh-wallpaper` (or your scope, e.g. `@you/dsh-wallpaper`) from the same plugin page.

### From a GitHub URL

If your DeepSeek Harness version accepts git specifications when adding a plugin, use:

```
github:<your-name>/dsh-wallpaper
```

## Configuration

The bundled default is `assets/wallpaper.svg`, described in `assets/wallpaper-config.svg`. Despite the `.svg` extension that file contains plain JSON, because the plugin asset route only serves image files:

```json
{ "image": "assets/wallpaper.svg", "scrim": 0.58, "x": 50, "y": 50 }
```

- `image` — a file inside `assets/` (`svg`, `png`, `jpg`, `webp`) or a full `http(s)` URL.
- `scrim` — `0` shows the picture at full strength, `1` is almost the plain theme colour.
- `x` / `y` — picture position in percent, `0` left/top, `100` right/bottom.

Per-device choices made in the 壁纸 panel take priority over this file.

## Compatibility

Built and tested against DeepSeek Harness `0.2.2-rc.5` (Windows desktop shell). The sidebar entry is created by cloning the app's own menu row, so a large redesign of the sidebar may break it; the wallpaper itself does not depend on class names.

## Privacy

Uploaded pictures are stored only in this browser profile's IndexedDB. Nothing is sent anywhere. The plugin loads no third-party scripts.

## Development

- `index.js` is the host half (`apply() {}`); `client.js` is the browser module registered with `window.__ModuleLoader__.load`.
- `assets/` is served at `/plugins/dsh-wallpaper/assets/<file>`.
- After editing `client.js`, reload the Harness window. After editing `package.json` or `cordis.patch.yml`, reinstall the plugin.

## License

MIT — see [LICENSE](LICENSE).
