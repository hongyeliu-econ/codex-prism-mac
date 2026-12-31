# Codex Prism R10 for macOS

**简体中文** · [English](README.en.md) · [发布记录](https://github.com/hongyeliu-econ/codex-prism-mac/releases) · [使用说明](使用说明.md) · [版本记录](CHANGELOG.md) · [GPL-3.0-only](LICENSE)

给兼容的 ChatGPT / Codex 桌面客户端加上动态壁纸、阅读对比度、液态玻璃和像素伙伴。按 **⌥⇧P** 可以切换配色、调整背景或暂时关闭效果。独立启动器不改写官方应用包。

**[R10（v0.3.13）正式版](https://github.com/hongyeliu-econ/codex-prism-mac/releases/tag/v0.3.13) · 2026-12-31** 基于 [YZLSHAKE 的 macOS 移植版 v0.3.8](https://github.com/YZLSHAKE/codex-prism-mac/tree/2d6e6327102c82c37f78f7dcd5dcfc035284259f)，上游为 [XiGuaOhh / Codex Prism](https://github.com/XiGuaOhh/codex-prism)，原作为 [RMvdesi / Obsidian Prism](https://github.com/RMvdesi/obsidian-prism)。本版由社区独立维护，未获 OpenAI 或上游作者背书。

![暖白主题下的对话、语法高亮、桌宠和阅读对比度开关](docs/images/r7-light.png)

## 快速开始

需要 **Apple Silicon Mac、macOS 13 或更高版本、Node.js 22 或更高版本**，以及兼容的官方桌面客户端。应用包也需要 Node.js。将 `ChatGPT.app` 或 `Codex.app` 放在 `/Applications` 或 `~/Applications`。部分同名客户端采用不同的技术架构，启动器只接受签名和应用标识匹配的版本。

1. 先阅读下方的权限说明。下载 [R10 完整应用](https://github.com/hongyeliu-econ/codex-prism-mac/releases/download/v0.3.13/Codex-Prism-R10-macOS-arm64.zip) 和 [SHA-256 校验清单](https://github.com/hongyeliu-econ/codex-prism-mac/releases/download/v0.3.13/SHA256SUMS.txt)，核对后解压。也可以从源码构建。
2. 保存工作，等待任务完成，按 **⌘Q** 完全退出桌面客户端。
3. 备份原有的 Prism，把新版放入「应用程序」，双击 **Codex Prism.app** 启动客户端。
4. 按 **⌥⇧P**，或点击标题栏的棱镜。要恢复官方界面，完全退出后从官方图标重新启动。

也可从完整源码目录运行 `node launch.mjs`，或双击 `启动 Prism.command`。运行时无需安装 npm 依赖。应用使用本机临时签名，未经 Apple 公证。若系统拦截，请先核实来源，或审阅源码后自行构建。

**从本仓库的 R6 或 R7 升级**　建议安装完整应用，以获得新版启动器和后台的文件保护。只更新界面可在 **系统 → 界面热更新** 中检查并确认安装，现有启动器和后台保持原版本。

## 使用 R10

点侧栏开关旁的定位图标，即可在列表中找到当前对话或项目。也可以打开 **系统 → 定位当前对话或项目**。当侧栏能够确认当前项时，Prism 会按需展开所属分组、滚动到目标附近并短暂高亮。遇到歧义时会提示。

Persistent、分叉、子代理和侧聊按身份区分读数。回答问题或审批时，任务时钟保留原起点。动效偏好、配色和壁纸沿用原设置。静态背景只移动两层小范围高光，视频壁纸沿用原来的流光绘制方式。长对话滚动期间减少重复查询。

| 想做什么 | 在哪里调整 |
| --- | --- |
| 阅读长文和代码 | **外观 → 阅读对比度**。自动模式为文字区补足底色，增强适合明暗变化较大的壁纸，手动保留自选透明度。已输入的文字和灰色预填分开着色。 |
| 给侧聊加背景 | **外观 → 侧聊背景**。主聊天和侧聊共用一段动态壁纸。鼠标移到侧聊输入框时，边光跟随指针。伙伴留在主对话。 |
| 查看各自的用量 | **外观 → 对话用量**。两处输入框共用显示开关，分别显示当前对话的上下文、缓存和输出速度。可单独隐藏原生上下文环。 |
| 单独调整正文和代码块 | **外观 → 对话排版**。拖动时看局部预览，松开后应用。两组设置可分别还原。 |
| 调整输入框流光 | **动效 → 输入框流光**。主聊天和侧聊共用强度、范围和亮度，标准档保留原效果。 |
| 预览桌宠动作 | **伙伴 → 桌宠图鉴**。查看四种伙伴的动作和等级，不改变队伍或经验。 |
| 查看用量趋势和额度 | **外观 → 用量热力图**。默认关闭。开启后首页可按日、周或模型查看用量、平均输出速度和缓存命中率。客户端提供额度时，设置卡片内会显示余量和重置时间。 |
| 完整显示竖幅图片和视频 | 在 **壁纸** 开启「竖屏壁纸完整显示」。留白用配色填充。 |
| 诊断额度缺失 | **外观 → 用量热力图 → Codex 额度**。开启记录后，可查看本窗口的通知状态。点「本地复查」仅核对已有数据与有效期。 |
| 移动棱镜按钮 | 直接拖动，按 Esc 取消。聚焦后用方向键微调，配合 Shift 每次移动 10 像素。到 **系统 → 入口位置** 可复位。 |
| 输入时保持动态 | **动效 → 滚动和打字时保持动效** 默认开启。关闭后可以分别设置滚动、输入时的暂停策略。连续播放通常更耗电。 |
| 只用主题色 | 用浏览器打开 [native-themes.html](native-themes.html)，离线生成导入码。先备份原有配色。 |

![黑曜主题下的代码阅读、壁纸和输入框](docs/images/r7-dark.png)

![主聊天与侧聊的独立用量条](docs/images/r7-side-dark.png)

R10 延续了 R7 对缩放和中文组词后的光标位置、会话切换后的计时与用量、窄窗口内桌宠遮挡排队栏等问题的修复。打开壁纸并使用 Prism 配色时，[客户端设置](docs/images/r7-settings-dark.png)与个人资料（Profile）共用同一层壁纸。支持独立资料页、个人预览和右侧资料标签，编辑框与确认弹窗保留底色。示例来自离线模拟窗口，使用 R7 渲染代码和内置壁纸。项目、对话和用量均为虚构，实际界面随客户端版本和窗口尺寸变化。

## 权限与更新

- 启动器核对客户端签名，通过父子进程的私有调试管道加载界面。**Prism 脚本有能力读取页面内容**，请只运行可信版本。它不开放 TCP 调试端口。macOS 可能把听写等权限请求归到 Prism 名下，按需授权。
- 配置、日志和导入的壁纸副本保存在 `~/.codex-prism`。阅读对比度、入口位置和部分动效偏好保存在客户端本地。提交反馈前请遮盖账户信息，勿附上原始聊天、配置或日志。
- [用量热力图](docs/images/r7-home-light.png)仅在开启后统计新的用量回报。同一客户端存储区的账号可能共用偏好和每日汇总。统计在本机完成，无需读取历史对话。模型和推理档位仅存预设的数字编号及每日汇总。额度只用本窗口收到的 Codex 通知估算，保存在内存中，不主动请求账号数据。统计可能漏计，费用以服务方账单为准。隐藏、暂停和清空的区别见[使用说明](使用说明.md)。
- 在 **系统 → 界面热更新** 手动查询本分支的 GitHub 正式版。确认后下载并验证签名。界面更新可离线回退一次。启动器、后台、媒体和更新公钥变更需要更换完整应用。R10 沿用 R6 的独立更新源、公钥及缓存文件名，忽略上游的更新缓存。未配置独立更新源的构建只使用随包界面。
- 以源码执行时，更新源配置见 [channel.mjs](src/updates/channel.mjs)。更新检查会向 GitHub 发起请求，不需要在客户端保存 GitHub 凭据。

## 构建与测试

在已安装 Xcode 命令行工具的 Mac 上，从源码根目录运行以下命令。

```sh
npm test
npm run build
```

应用压缩包生成在 `outputs/Codex-Prism-R10-macOS-arm64.zip`。浏览器回归还需要 `playwright-core` 和兼容的 Chrome。默认使用 Chrome，也可以设置 `PRISM_BROWSER_PATH` 指向浏览器可执行文件。

```sh
npm install --no-save --package-lock=false --ignore-scripts playwright-core
npm run test:renderer
```

维护者可参考 [发布说明](tools/README.md)。本项目在 `package.json` 中设置 `private: true` 以防误发到 npm，源代码按下述许可提供。

## 署名与许可

[完整许可证](LICENSE) · [原始声明与历次修改记录](NOTICE) · [第三方许可与贡献者](THIRD_PARTY_NOTICES.md) · [应用内署名](docs/images/r7-system.png)

原作 © 2026 RMvdesi。感谢 YZLSHAKE、XiGuaOhh、RMvdesi 和所有上游贡献者。本项目按 **GNU GPL 第 3 版，仅限该版本** 分发，不提供担保。再分发请保留许可、署名和修改说明，提供对应版本的完整源码。产品名称和商标归各自权利人所有。
