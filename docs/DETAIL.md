# dsh-wallpaper

Paints a picture behind the DeepSeek Harness chat interface and adds a **壁纸** entry to the left sidebar menu.

## Behavior

- The wallpaper is fixed to the viewport; scrolling chat content does not move it.
- The interface paints several large opaque surfaces (sidebar, chat pane, footer). The plugin repaints those surfaces with the same fixed artwork and a translucent scrim tinted with the current theme colour, so the window shows one continuous scene while text keeps its contrast in light and dark appearance.
- Small controls keep their own surfaces: buttons, menus, cards, inputs and code blocks are untouched.
- Disabling the plugin removes the menu entry and the panel, and restores every repainted surface to its original background.

## The 壁纸 panel

Open it from the sidebar row under 插件 / 自动化任务 / 更多. It offers:

- **选择图片** — any image file, downscaled to at most 2048 px and stored in this profile's IndexedDB.
- **恢复默认** — returns to the artwork named by `assets/wallpaper-config.svg`.
- **薄纱浓度 / Scrim** — `0` shows the picture at full strength, `100` is almost the plain theme colour; `40`–`70` keeps text comfortable.
- **水平 / 垂直位置** — two sliders move the picture between the left/top edge (`0%`) and the right/bottom edge (`100%`).

Selections are saved locally and survive restarts. Changes apply immediately, without reloading the window.

## Defaults for new profiles

`assets/wallpaper-config.svg` holds the fallback settings. Despite the `.svg` extension it contains plain JSON, because the plugin's asset route only serves image files:

```json
{ "image": "assets/wallpaper.svg", "scrim": 0.58, "x": 50, "y": 50 }
```

`image` may name a file inside `assets/` (`svg`, `png`, `jpg`, `webp`) or a full `http(s)` URL. `x` and `y` are picture positions in percent. Per-user choices made in the panel take priority over this file.
