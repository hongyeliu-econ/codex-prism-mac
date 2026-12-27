# Codex Prism R7 for macOS

[简体中文](README.md) · **English** · [Releases](https://github.com/hongyeliu-econ/codex-prism-mac/releases) · [Changelog](CHANGELOG.md) · [GPL-3.0-only](LICENSE)

Personalize a compatible ChatGPT or Codex desktop client with live wallpapers, adjustable reading contrast, a glass composer and pixel companions. Press **Option + Shift + P** to open the Dock. Prism starts the client through a separate launcher and leaves the official app bundle intact.

**R7 (v0.3.10) is an independent fork, modified on 2026-12-27.** It is based on [YZLSHAKE’s macOS port v0.3.8](https://github.com/YZLSHAKE/codex-prism-mac/tree/2d6e6327102c82c37f78f7dcd5dcfc035284259f), derived from [XiGuaOhh’s Codex Prism](https://github.com/XiGuaOhh/codex-prism) and [RMvdesi’s Obsidian Prism](https://github.com/RMvdesi/obsidian-prism). Neither OpenAI nor the upstream authors endorse this edition.

![Obsidian, syntax highlighting, the glass composer and the appearance panel](docs/images/r7-dark.png)

## Start here

You need an Apple Silicon Mac, macOS 13 or later, Node.js 22 or later, and a supported official desktop client. Place `ChatGPT.app` or `Codex.app` in `/Applications` or `~/Applications`. The launcher checks the client’s code signature and bundle identifier. Not every app with the same name uses a compatible web renderer.

1. Review the permissions below. Download the [R7 app](https://github.com/hongyeliu-econ/codex-prism-mac/releases/download/v0.3.10/Codex-Prism-R7-macOS-arm64.zip) and verify its SHA-256 against the [release checksums](https://github.com/hongyeliu-econ/codex-prism-mac/releases/download/v0.3.10/SHA256SUMS.txt). Extract **Codex Prism.app** into Applications. The app requires Node.js too.
2. Save your work, wait for active tasks to finish and quit the official client with **⌘Q**.
3. Launch **Codex Prism**. Press **⌥⇧P** or select the prism in the title bar. On a fresh installation, open **系统 → 界面语言 → EN** to switch to English.
4. To return to the original interface, quit the client and reopen it from its official icon.

The launcher is ad hoc signed and has no Apple notarization. If macOS blocks it, review the source and build locally. To run the source directly, keep all files together, start a terminal in the directory containing `launch.mjs` and run `node launch.mjs`. No npm installation is needed at runtime.

## Using R7

| Goal | Setting |
| --- | --- |
| Read text, code and tables on a busy background | In **Look → Reading contrast**, try **Auto** or **High**. **Manual** keeps your transparency settings. Suggestions stay gray until accepted. |
| Extend the wallpaper into a side conversation | Use **Look → Side Chat background**. The two conversations share one video. Pointer lighting follows the active composer. Companions stay in the main chat. |
| See separate conversation metrics | Use **Look → Conversation usage**. The main and side composers share switches and show their own context, cache and output speed. The native context ring has a separate switch. |
| See recent usage | **Look → Usage heatmap** starts off. Turn on tracking to see local totals for the last 7, 30 or 365 days on the new chat page. |
| Keep portrait images and videos in view | In the wallpaper panel, turn on **Fit portrait wallpapers**. The palette fills the margins. |
| Move the Dock button | Drag it, press Esc to cancel, or focus it and use the arrow keys. Hold Shift for ten-pixel steps. Reset in **System → Button position**. |
| Keep the scene moving while typing | Turn continuous motion on or off under **Motion**. It starts on. Turning it off restores the individual pause preferences and can save power. |
| Use only the palette | Open [native-themes.html](native-themes.html) locally to create a theme code. Save your existing theme first. |

![Alabaster, a sample conversation and the reading settings](docs/images/r7-light.png)

![Independent usage bars in the main and side conversations](docs/images/r7-side-dark.png)

R7 also improves caret placement at different zoom levels and during IME input, per-chat timers, and companion placement near queued actions. With a Prism palette and wallpaper enabled, [Settings](docs/images/r7-settings-dark.png) and Profile share one backdrop. This includes standalone profiles, previews and right-hand profile tabs. Edit fields and confirmation dialogs retain their own surfaces. These offline examples use the R7 renderer and bundled wallpaper. All projects, conversations and usage figures are fictional. The actual appearance varies with window size and client version.

## Permissions, storage and updates

- The launcher attaches through a private parent–child debugging pipe. It opens no TCP debugging port. **The UI code can read page content.** Only use builds and updates from sources you trust. macOS may attribute a client request such as microphone access to Prism.
- Settings, logs and imported wallpaper copies live under `~/.codex-prism`. Some presentation preferences live in the client’s local storage. When reporting problems, omit account details, real chats, config files and raw logs.
- **System → Live UI updates** checks this fork’s GitHub releases on demand. Confirm to download a UI and verify its signature. One offline rollback is available after a successful update. Launcher, service, bundled asset and publisher-key changes require a full installation. The upstream UI cache is ignored. A build without a configured release channel uses the bundled interface.
- See [the channel configuration](src/updates/channel.mjs). Check and download requests contact GitHub without storing a GitHub token in Prism.

### Optional local usage history

[Daily usage](docs/images/r7-home-light.png) starts with new reports after opt-in. The first opt-in also shows the home card. Hide the card and pause collection separately. Pause and clear history before uninstalling if you wish to remove it. The client stores preferences and numeric daily totals locally. Accounts using the same storage area may share totals. It trims older entries to 365 days when the data is in use. It does not backfill past conversations. Unconfirmed requests may be missed, and restarting or resuming may count a session twice. Use the provider’s billing records for charges.

## Build and test

Install the Xcode Command Line Tools. From the repository root run

```sh
npm test
npm run build
```

The archive is written to `outputs/Codex-Prism-R7-macOS-arm64.zip`. The optional offline renderer suite uses `playwright-core` and a compatible Chrome executable. Set `PRISM_BROWSER_PATH` to select a non-default browser.

```sh
npm install --no-save --package-lock=false --ignore-scripts playwright-core
npm run test:renderer
```

See [release tooling](tools/README.md) before maintaining a separate distribution. The `private` package flag prevents accidental publication on npm.

## Credits and license

[License](LICENSE) · [Upstream and modification notices](NOTICE) · [Third-party notices](THIRD_PARTY_NOTICES.md) · [In-app credits](docs/images/r7-system.png)

Original work © 2026 RMvdesi. Thanks to YZLSHAKE, XiGuaOhh, RMvdesi and the upstream contributors. Distributed under the **GNU General Public License version 3 only**, without warranty. Keep attribution, license and modification notices with redistributed copies and make the corresponding source available. Product names and trademarks belong to their respective owners.
