# Codex Prism for macOS · R6

## v0.3.8 · R6 · 2026-12-26

**Independent derivative / 独立修改版** · [GPL-3.0-only](LICENSE) · [Full notices](NOTICE)

Based on [YZLSHAKE/codex-prism-mac v0.3.8](https://github.com/YZLSHAKE/codex-prism-mac/tree/2d6e6327102c82c37f78f7dcd5dcfc035284259f), [XiGuaOhh/codex-prism](https://github.com/XiGuaOhh/codex-prism/tree/8f3d274271ccafbf7032c648c96abb7355f7b30b) and [RMvdesi/obsidian-prism](https://github.com/RMvdesi/obsidian-prism). R6 retains the numeric base version for the first release of this independent channel. Its source and signed update packages are distinct from the macOS upstream.

### 主要改动

- 为浅色、深色、代码块、流式输出、预填和菜单分别调整可读性。自动和增强模式兼顾宽屏、分栏和侧聊。
- 支持移动、键盘微调和复位棱镜入口。侧聊可以复用当前壁纸。
- 新增滚动和输入期间保持动效的选项，默认开启，保留原有单独开关。
- 调整光标定位和帧复用、玻璃更新、桌宠调度、视频传输与多窗口配置同步。
- 移除赞助入口、收款图片和推广按钮。在系统面板展示三代作者、许可及第三方署名。
- 使用独立的 GitHub 发布源、签名公钥和更新缓存。构建只复制明确列出的文件。
- 重写双语文档，使用离线示例图，补充回归测试和发行检查。

### Highlights

- Improved contrast for light and dark palettes, code, streamed replies, placeholders and menus. Extended reading protection to wide and split layouts.
- Added a draggable, keyboard-adjustable and resettable Dock button, plus shared wallpaper in Side Chat.
- Added continuous motion while typing and scrolling. Existing pause controls remain available.
- Revised caret positioning and frame reuse, glass updates, companion scheduling, media transfer and multi-window synchronization.
- Removed payment images, the donation panel and promotional buttons while retaining visible upstream credits and license notices.
- Separated the GitHub release feed, publisher pin and update cache from upstream. Restricted packaging to a named file list.
- Added bilingual documentation, offline examples and release regressions.

**First installation** requires the complete source or the R6 application. The UI asset alone cannot migrate an upstream launcher to this distribution. R6 uses the shared appearance and wallpaper directory, but leaves the upstream UI cache untouched.
