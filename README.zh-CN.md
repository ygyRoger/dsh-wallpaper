# dsh-wallpaper

[English](README.md) | 简体中文

一个 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) 壁纸插件：在聊天界面后方绘制图片或播放视频，并在左侧菜单加入「壁纸 / Wallpaper」入口，支持图片、视频上传，以及薄纱、位置和缩放调节。

![DeepSeek Harness 聊天界面后的壁纸](docs/preview.jpg)

🎬 **演示** — [docs/demo.mp4](docs/demo.mp4)（12 秒）：视频壁纸在聊天界面后方循环播放。

## 功能

- 侧栏、聊天区和底栏后面是一整张连续背景：图片或循环视频。插件用带主题色的半透明薄纱重绘应用的大块不透明表面，浅色、深色主题下文字都能保持对比度。
- 侧栏菜单里的「壁纸 / Wallpaper」入口（位于 插件 / 自动化任务 / 更多 下，英文界面为 More）。点开是一个小面板：
  - 图片 / 视频 — 选择图片（最长边压到 2048 px 以内）或视频（MP4/WebM/MOV…），保存在浏览器的 IndexedDB；视频循环播放并铺满窗口。
  - 全屏壁纸 / Fullscreen — 仅视频：清掉应用的面板、工具栏、输入框和底栏表面，让视频透出整个窗口。
  - 薄纱浓度 / Scrim — 0（图片最强）到 100（几乎是纯主题色）。
  - 水平 / 垂直位置 — 两个滑块移动画面：0% 贴近左/上边缘，100% 贴近右/下边缘。
  - 缩放 / Zoom — 在最小覆盖尺寸之上继续放大，给位置滑块留出上下左右的移动空间。
  - 恢复默认 / Reset — 移除图片，回到纯主题背景。
- 默认不显示图片：在你选择图片或视频之前，插件只添加菜单入口，不改动应用自己的主题背景。
- 菜单文字跟随界面语言（中文为「壁纸」，其他语言为 Wallpaper）。如果以后侧栏改版找不到对应行，会在账号行上方出现一个备用按钮。
- 设置立即生效，并保存在本机。
- 不联网、不上传：图片和视频不会离开本机。

## 安装

### 从本地文件夹安装

1. 克隆本仓库。
2. 在 DeepSeek Harness 里打开 **插件** → **添加插件**，选择仓库文件夹（含 `package.json` 的那一层）。

### 从 npm 安装（发布之后）

```sh
npm publish
```

然后在同一个插件页面里安装包名 `dsh-wallpaper`（或你自己的 scope，例如 `@you/dsh-wallpaper`）。

### 从 GitHub 地址安装

如果你的 DeepSeek Harness 版本在添加插件时接受 git 地址，可以填：

```
github:<your-name>/dsh-wallpaper
```

## 配置

默认完全不显示图片：点「恢复默认」会清掉已选的图片/视频，恢复应用自己的主题背景。默认值放在 `assets/wallpaper-config.svg` 里；这个文件虽然扩展名是 `.svg`，内容其实是纯 JSON，因为插件的资源路由只接受图片文件：

```json
{ "image": "", "scrim": 0.58, "x": 50, "y": 50, "zoom": 110 }
```

把 `image` 设成 `assets/wallpaper.svg`，就可以改用内置的雾谷插画作为默认图：

```json
{ "image": "assets/wallpaper.svg", "scrim": 0.58, "x": 50, "y": 50, "zoom": 110 }
```

- `image` — 留空表示不放图；否则填 `assets/` 里的文件（`svg`、`png`、`jpg`、`webp`）或完整的 `http(s)` 地址。
- `scrim` — `0` 是图片最强，`1` 几乎是纯主题色。
- `x` / `y` — 图片位置百分比，`0` 靠左/上，`100` 靠右/下。
- `zoom` — `100` 是刚好铺满窗口的最小尺寸；数值越大，可平移的空间越多，裁切也越多。

在「壁纸」面板里选过的参数会覆盖这个文件。

## 兼容性

基于 DeepSeek Harness `0.2.2-rc.5`（Windows 桌面端）开发和测试。侧栏入口是克隆应用自身的菜单行实现的，所以侧栏大改版可能会失效；壁纸本身不依赖类名。

## 隐私

上传的图片和视频只保存在当前浏览器配置的 IndexedDB 里，不会发到任何地方。插件不加载任何第三方脚本。

## 开发

- `index.js` 是宿主部分（`apply() {}`）；`client.js` 是注册到 `window.__ModuleLoader__.load` 的浏览器模块。
- `assets/` 会挂载在 `/plugins/dsh-wallpaper/assets/<file>`。
- 改完 `client.js` 后刷新 Harness 窗口；改完 `package.json` 或 `cordis.patch.yml` 后需要重新安装插件。

## 许可

MIT — 见 [LICENSE](LICENSE)。
