# Codex Prism for macOS · R10

## v0.3.13 · R10 · 2026-12-31

R10 正式版包含 R8 和 R9 的改进。由 R6 或 R7 升级时，安装完整应用可同时获得启动器和后台的更新。签名界面包仅更新界面。

- 新增侧栏定位按钮和系统页备用入口，可按需展开能确认归属的分组并高亮当前对话或项目。
- 修复 Persistent 标识差异导致用量缺失的问题。分开处理同轮分叉、分离窗口、不同主机、侧聊和有明确来源的子代理。保留原有热力图总量口径。
- 任务计时器避开菜单、标签和棱镜入口，等待回答或审批时延续同一计时。改进文件数识别和桌宠对新版滚动按钮的避让。
- 额度面板解释客户端报告的连接状态和过期原因，支持本地复查。沿用可选记录，未增加账号请求。
- 调整深浅主题同步、推理滑块、壁纸上的用户文字和语音按钮。静态背景只移动两层高光，视频壁纸保留原流光绘制方式。减少滚动与菜单引发的整页扫描，保留原有动效速度。

This stable release includes the R8 and R9 changes below. Install the full app for launcher and service improvements. R10 adds an optional sidebar locator with a System fallback, handles Persistent thread IDs and separates related conversations. Task timing survives question and approval cards. The task indicator and pets avoid more native controls. Quota diagnostics recheck local samples only. Theme, picker, prompt and voice styles, long-chat scrolling and compositor highlights have been updated. R9 storage and the update channel remain in place.

## v0.3.12 · R9 · 2026-12-30

本机构建。启动器和后台有改动，需安装完整应用。保留 R8 现有设置和动效速度。

- 修复分叉和父对话共用历史时的用量归属。回答问题期间收起对应输入框的统计条。符合连续条件时保留缺档额度的原始时间，标为「上次读数」。客户端报告受限时暂停预测。
- 启用本地记录后，首页可按模型展开推理档位，显示 Token、时段占比、平均 TPS 和缓存命中率。依据通知估算，旧数据和不确定的增量保留在「未归类」。
- 区分深浅主题下的推理档位颜色。统一工具页和插件栏的底色，修复图片预览退出和加载失败时残留的界面。
- 输入框边缘与高光共用一次绘制调度，减少纯滚动、侧栏切换和任务空闲时的整页查询。保留 Side Chat 独立流光和主对话桌宠。
- 串行检查重复启动，收紧个人配置、日志、壁纸和界面缓存的读写检查。调试管道中断时释放会话和传输缓冲区。

Local build. Use the full application to install the launcher and service changes. R9 separates fork usage, hides indicators during questions, labels carried quota readings, and adds optional model and effort estimates. It improves effort colors, preview cleanup and tool surfaces. Pointer highlights share a callback and long chats skip redundant scans. Startup, private file handling and pipe disconnects have tighter safeguards.

## v0.3.11 · R8 · 2026-12-28

本机构建，保留 v0.3.10 的配色、连续动效、侧聊背景和默认排版。

- 跨缓存会话复用桌宠舞台、时钟和用量文字。减少流式进度更新、玻璃高光和光标的重复工作，及时释放卸载的任务进度。
- 主聊天和侧聊共用可调的流光强度、范围与亮度。正文与代码块可独立设置和还原。面板切换时保留编辑状态，图片预览期间保留磨砂底色。
- 新增四种桌宠的图鉴与动作预览，不改变经验或队伍。
- 选择记录用量后可查看按日或周汇总的趋势、平均输出速度、缓存命中率。若收到有效的本机 Codex 额度更新，可显示余量、重置时间及基于近期变化的估算。额度数据仅留在窗口内存中。

Local R8 build. Cached chat switches reuse the companion stage and update timer and usage text in place. This version adds composer lighting controls, independent message and code block typography, a pet gallery and more stable glass during image previews. Opt-in history includes daily and weekly trends, sampled speed and cache hits. Recent local Codex reports can provide in-memory estimates for each quota period. Existing defaults and the update channel are preserved.

## v0.3.10 · R7 · 2026-12-27

首个公开 R7 版本，包含下文 v0.3.9 的所有更新。使用本分支的 R6 或 R7 可以从「系统 → 界面热更新」检查并安装。来自其他分支的用户请使用完整应用包。

- 独立 Profile 页、个人资料预览和右侧资料标签沿用客户端设置的壁纸与阅读对比度，保留滚动标题、编辑表单和确认框的背景。
- 切换到文件等其他标签时恢复原有面板。右侧打开资料不改变主对话背景，也不增加视频实例。
- 补充主题切换、标签恢复、缓存页面、无障碍偏好及配色不一致时的测试。说明热力图的本地保留和清理方式。

This first public R7 release includes the changes listed under v0.3.9. Standalone profiles, previews and right-hand profile tabs share the Settings wallpaper and reading contrast. Editing controls and confirmation dialogs keep their own backgrounds. This fork’s R6 and R7 builds can install the signed UI update. Use the full app to switch from another fork.

## v0.3.9 · R7 本机预览版 · 2026-12-27

沿用 R6 的 macOS 启动器和独立更新源。部分界面改动参考 [XiGuaOhh/codex-prism v0.4.7](https://github.com/XiGuaOhh/codex-prism/tree/981e8f1d9e65c40e9e31cce9c1a133fc2cbfb372)。完整署名及修改记录见 [NOTICE](NOTICE)。

- Side Chat 输入框跟随指针显示流光，在下方显示本对话的用量，伙伴留在主对话。客户端设置页可以透出同一壁纸。
- 修复缩放、输入法组词、嵌套滚动后的光标位置。调整窄窗口用量条、排队操作、图片预览、末条消息和桌宠的避让。
- 按主机、会话和轮次维护计时与用量，处理延迟回报、切换会话、休眠与唤醒。新增独立的原生上下文环开关。
- 新增可选的本机用量热力图。默认关闭，可隐藏、暂停和清空。支持近 7、30 和 365 天。
- 增加静态配色预览、竖幅壁纸完整显示和对话字符漂移选项。修复分栏波纹宽度和部分弹出菜单、宽屏文字的对比度。
- 复用壁纸参数与指针几何信息，减少重复样式写入，零模糊时跳过滤镜。保留滚动和打字期间持续播放的偏好。
- 让打字雪花跳过侧聊和排队栏检查，动画直接使用原轨迹，保留雪花的数量、颜色和时长。
- 保留原更新通道和签名公钥。补充构建一致性、清理、可访问性、分栏与多窗口测试。

### Changes in English

Side Chat gains pointer lighting and independent metrics. Companions remain in the main chat. Supported client settings show the active wallpaper. R7 fixes zoomed caret placement, per-turn timing, delayed usage reports, narrow toolbar layouts, preview and queue overlap, split-pane effects and contrast. It adds optional local daily totals, palette previews, portrait fitting, a separate context-ring switch and slow ripple drift. Typing snow skips redundant panel and queue checks while keeping the same animation. The R6 update channel and publisher pin are unchanged.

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
