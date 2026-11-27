# dsh-wallpaper

English | [简体中文](README.zh-CN.md)

A wallpaper plugin for [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness): it paints a picture or plays a video behind the chat interface and adds a **壁纸 / Wallpaper** entry in the left sidebar menu, with picture/video upload, scrim, position and zoom controls.

![Wallpaper behind the DeepSeek Harness chat interface](docs/preview.jpg)

🎬 **Demo** — [docs/demo.mp4](docs/demo.mp4) (12 s): a video wallpaper playing behind the chat interface.

## Features

- One continuous background behind the sidebar, chat area and footer: a picture or a looping video. The plugin repaints the app's large opaque surfaces with a translucent scrim tinted with the current theme colour, so text keeps its contrast in both light and dark appearance.
- **壁纸 / Wallpaper** entry in the sidebar menu (under 插件 / 自动化任务 / 更多, or under More in English). Opens a small panel with:
  - 图片 / 视频 — pick an image (downscaled to at most 2048 px) or a video (MP4/WebM/MOV…), kept in the browser's IndexedDB; the video loops and covers the window.
  - 全屏壁纸 / Fullscreen — video only: clears the app's panel, toolbar, composer and footer surfaces so the video shows through the whole window.
  - 薄纱浓度 / Scrim — scrim strength from 0 (picture at full strength) to 100 (almost plain theme colour).
  - 水平 / 垂直位置 — two sliders that move the picture: 0% pins it to the left/top edge, 100% to the right/bottom edge.
  - 缩放 / Zoom — enlarges the picture above the minimum cover size, which gives the position sliders room to move on both axes.
  - 恢复默认 / Reset — removes the picture and returns to the plain theme background.
- No picture by default: the plugin adds the menu entry and leaves the app's own theme background untouched until you choose an image or video.
- The menu entry follows the interface language (壁纸 for Chinese, Wallpaper otherwise). If a future layout cannot be located, a small fallback button appears above the account row.
- Settings apply immediately and are remembered on this device.
- No network access, no uploads: pictures and videos never leave the machine.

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

By default the plugin shows no picture at all: 恢复默认 clears the chosen image/video and restores the app's own theme background. The defaults live in `assets/wallpaper-config.svg`; despite the `.svg` extension that file contains plain JSON, because the plugin asset route only serves image files:

```json
{ "image": "", "scrim": 0.58, "x": 50, "y": 50, "zoom": 110 }
```

Set `image` to `assets/wallpaper.svg` to use the bundled mist-valley artwork as the default instead:

```json
{ "image": "assets/wallpaper.svg", "scrim": 0.58, "x": 50, "y": 50, "zoom": 110 }
```

- `image` — empty for no picture; otherwise a file inside `assets/` (`svg`, `png`, `jpg`, `webp`) or a full `http(s)` URL.
- `scrim` — `0` shows the picture at full strength, `1` is almost the plain theme colour.
- `x` / `y` — picture position in percent, `0` left/top, `100` right/bottom.
- `zoom` — `100` is the smallest size that still covers the window; larger values add panning room and crop more.

Per-device choices made in the 壁纸 panel take priority over this file.

## Compatibility

Built and tested against DeepSeek Harness `0.2.2-rc.5` (Windows desktop shell). The sidebar entry is created by cloning the app's own menu row, so a large redesign of the sidebar may break it; the wallpaper itself does not depend on class names.

## Privacy

Uploaded pictures and videos are stored only in this browser profile's IndexedDB. Nothing is sent anywhere. The plugin loads no third-party scripts.

## Development

- `index.js` is the host half (`apply() {}`); `client.js` is the browser module registered with `window.__ModuleLoader__.load`.
- `assets/` is served at `/plugins/dsh-wallpaper/assets/<file>`.
- After editing `client.js`, reload the Harness window. After editing `package.json` or `cordis.patch.yml`, reinstall the plugin.

## License

MIT — see [LICENSE](LICENSE).
