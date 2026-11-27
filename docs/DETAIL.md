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
- **恢复默认** — removes the picture and returns to the app's plain theme background.
- **薄纱浓度 / Scrim** — `0` shows the picture at full strength, `100` is almost the plain theme colour; `40`–`70` keeps text comfortable.
- **水平 / 垂直位置** — two sliders move the picture between the left/top edge (`0%`) and the right/bottom edge (`100%`).
- **缩放 / Zoom** — enlarges the picture above its minimum cover size so the position sliders have room to move on both axes.

Selections are saved locally and survive restarts. Changes apply immediately, without reloading the window.

## Defaults for new profiles

`assets/wallpaper-config.svg` holds the fallback settings. Despite the `.svg` extension it contains plain JSON, because the plugin's asset route only serves image files:

```json
{ "image": "", "scrim": 0.58, "x": 50, "y": 50, "zoom": 110 }
```

`image` is empty by default, meaning no picture: the plugin adds only the menu entry and leaves the app's own theme background untouched. Set it to a file inside `assets/` (`svg`, `png`, `jpg`, `webp`), such as the bundled `assets/wallpaper.svg`, or a full `http(s)` URL to start users with a picture. `x` and `y` are picture positions in percent. Per-user choices made in the panel take priority over this file.
