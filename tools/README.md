# R10 发布与复核

2026-12-31 修改 · [English summary](#release-checklist) · [GPL-3.0-only](../LICENSE)

普通用户无需运行此目录下的命令。R10 的更新客户端只查询构建时固定的公开仓库。登录 GitHub 用于发布的凭据、界面签名密钥和 macOS 应用签名各自独立。

## 发布一个版本

1. 选定递增的三段数字版本，如 `0.3.13`。同步修改 `package.json`、`mac/Info.plist`，递增构建号，更新 `CHANGELOG.md`、`NOTICE` 和受影响文件中的修改日期。保留所有署名和许可。
2. 在干净源码树上核对 `src/updates/channel.mjs` 中的项目地址和 `src/updates/publisher.pub`。运行 `npm test` 和 `npm run test:renderer`。浏览器测试依赖和使用方式见[主页](../README.md)。
3. 运行 `npm run build` 生成 `outputs/Codex-Prism-R10-macOS-arm64.zip`。`mac/stage.mjs` 列出所有应用输入。新增运行时文件或文档时请同步维护清单。
4. 只有在新界面兼容已发布的 R6 后台时，才运行 `npm run update:pack`。签名工具读取 UI 清单，调用本机钥匙串签名，验签并检查脚本能否编译，最后写出 `outputs/v版本号/codex-prism-r6-ui.json`。已存在同名文件时拒绝覆盖。运行 `npm run update:verify` 重新核对签名和每个文件。所有命令均不上传文件。
5. 用同一个提交创建标签和正式 Release。标签采用 `v主版本.次版本.补丁版本`，例如 `v0.3.13`。附上完整对应源码、应用包、同版校验清单和兼容的界面包。若需要完整安装，省略界面包并在发行说明中明确写出原因。首次从其他渠道切换到本分支必须完整安装。不要覆盖已发布版本的文件。
6. 发布后核对 GitHub 的最新正式 Release、下载后的 SHA-256、干净克隆和安装包。缓存只使用 `~/.codex-prism/ui-r6-update.json`。完全退出后可运行 `npm run update:reset` 备份缓存并恢复内置界面。

R10 沿用 R6 渠道、公钥、30 项界面清单、缓存与更新包文件名。`src/runtime/bundle-compiler.mjs` 中的 `modules` 清单将 14 个独立源码文件合入 5 个现有条目，覆盖定位、用量、模型与推理档位、额度、图鉴、流光、排版和界面样式。发布源码时保留全部独立模块，核对构建前后 30 个界面条目的字节和版本标识。不要手工拼接或从应用包反向提取源码。运行浏览器回归时将 `PRISM_PREVIOUS_DIR` 设为经核验的 R6 源码目录，可额外验证旧版兼容路径。

R10 保留 R9 的启动互斥、配置读写和后台清理。由更早的后台版本升级时，应安装完整应用才能获得这些改进。正式版提供兼容本分支 R6 和 R7 的签名界面包，文件名沿用 `codex-prism-r6-ui.json`。

界面升级只替换清单内的 JS 与 CSS。若变更涉及后台协议，先更新双方协议号并重新分发完整应用，避免旧客户端接受不兼容的脚本。应用使用本机临时签名，未获 Apple 公证。界面更新签名不覆盖完整应用。

## 建立自己的分支

- 在自己的副本里，将 `src/updates/channel.mjs` 的 `PROJECT` 设为空字符串并移走旧的 `publisher.pub`，即可仅使用随包界面。未配置项目或公钥无效时，客户端不读取更新缓存，也不连接其他更新源。配置项目但缺少有效公钥时，打包会终止。
- 启用新源时使用自己的 `owner/repository`。不要沿用其他项目的发布公钥。在自己的源码副本里移走旧公钥后，运行一次 `npm run update:init`。它从 macOS 钥匙串查找该项目的密钥，缺失时生成独立 P-256 密钥。工具只导出公钥。核对并提交新的 `src/updates/publisher.pub`，不要提交任何私钥、访问令牌、钥匙串或个人配置。
- 公钥与仓库地址必须随首次完整安装一同分发。签名需要能访问相应密钥的受信任 Mac。若私钥丢失或仓库迁移，请用新配置重新分发完整应用。
- 同时检查文档、包名、缓存文件名、应用标识和打包文件名，避免两个发行渠道互相覆盖。遵守 [NOTICE](../NOTICE) 与[第三方声明](../THIRD_PARTY_NOTICES.md)。

## Release checklist

Use a clean checkout. Check the pinned repository, public key, three-part numeric version and dated notices. Run the Node and isolated browser suites. Build the full application with `npm run build`. For a compatible UI release, run `npm run update:pack` on the signing Mac and `npm run update:verify` to compare the signed files against source.

Publish the exact source, application, checksums and compatible UI asset on the same stable GitHub Release. If the service, launcher, protocol, bundled media or trust configuration must change, publish a full-install release. Do not include an incompatible UI asset. Test the download from a clean checkout. A fork needs its own repository configuration, Keychain identity and public pin. No signing command uploads anything.
