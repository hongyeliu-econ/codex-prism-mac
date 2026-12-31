# Codex Prism R10 for macOS

[简体中文](README.md) · **English** · [Releases](https://github.com/hongyeliu-econ/codex-prism-mac/releases) · [Changelog](CHANGELOG.md) · [GPL-3.0-only](LICENSE)

Personalize a compatible ChatGPT or Codex desktop client with live wallpapers, adjustable reading contrast, a glass composer and pixel companions. Press **Option + Shift + P** to open the Dock. Prism starts the client through a separate launcher and leaves the official app bundle intact.

**[R10 (v0.3.13) stable release](https://github.com/hongyeliu-econ/codex-prism-mac/releases/tag/v0.3.13) · 2026-12-31** This independent fork is based on [YZLSHAKE’s macOS port v0.3.8](https://github.com/YZLSHAKE/codex-prism-mac/tree/2d6e6327102c82c37f78f7dcd5dcfc035284259f), derived from [XiGuaOhh’s Codex Prism](https://github.com/XiGuaOhh/codex-prism) and [RMvdesi’s Obsidian Prism](https://github.com/RMvdesi/obsidian-prism). Neither OpenAI nor the upstream authors endorse this edition.

![Obsidian, syntax highlighting, the glass composer and the appearance panel](docs/images/r7-dark.png)

## Start here

You need an Apple Silicon Mac, macOS 13 or later, Node.js 22 or later, and a supported official desktop client. Place `ChatGPT.app` or `Codex.app` in `/Applications` or `~/Applications`. The launcher checks the client’s code signature and bundle identifier. Not every app with the same name uses a compatible web renderer.

1. Review the permissions below. Download the [R10 application](https://github.com/hongyeliu-econ/codex-prism-mac/releases/download/v0.3.13/Codex-Prism-R10-macOS-arm64.zip) and [SHA-256 checksums](https://github.com/hongyeliu-econ/codex-prism-mac/releases/download/v0.3.13/SHA256SUMS.txt), verify the ZIP and extract it. You can also build from source.
2. Save your work, wait for active tasks to finish and quit the official client with **⌘Q**.
3. Back up the previous copy of Prism, put the new app in Applications and launch **Codex Prism**. Press **⌥⇧P** or select the prism in the title bar. On a fresh installation, open **系统 → 界面语言 → EN** to switch to English.
4. To return to the original interface, quit the client and reopen it from its official icon.

**Upgrading from R6 or R7 in this fork**　Install the full app to get the new launcher and file handling safeguards. For just the interface, choose **System → Live UI updates** and confirm the update. This keeps your existing launcher and service.

The launcher is ad hoc signed and has no Apple notarization. If macOS blocks it, review the source and build locally. To run the source directly, keep all files together, start a terminal in the directory containing `launch.mjs` and run `node launch.mjs`. No npm installation is needed at runtime.

## Using R10

Click the locator beside the native sidebar control, or choose **System → Find chat or project**. Prism can open a collapsed sidebar, expand a confirmed group and highlight the current entry. Ambiguous or missing targets produce a short message. You can hide the toolbar shortcut and use the Dock instead.

Persistent sessions, forks, side chats and identifiable subagents have separate usage indicators. Questions and approvals keep the original timer. R10 preserves wallpaper and motion preferences and avoids repeated work during long chat scrolling. Static backgrounds use two small moving highlights. Video wallpapers keep the original lighting path.

| Goal | Setting |
| --- | --- |
| Read text, code and tables on a busy background | In **Look → Reading contrast**, try **Auto** or **High**. **Manual** keeps your transparency settings. Suggestions stay gray until accepted. |
| Extend the wallpaper into a side conversation | Use **Look → Side Chat background**. The two conversations share one video. Pointer lighting follows the active composer. Companions stay in the main chat. |
| See separate conversation metrics | Use **Look → Conversation usage**. The main and side composers share switches and show their own context, cache and output speed. The native context ring has a separate switch. |
| Adjust reading size | **Look → Chat typography** has separate controls for messages and code blocks. Preview the change and release the slider to apply it. |
| Tune the composer glow | **Motion → Composer lighting** adjusts strength, range and brightness for both composers. Standard keeps the original settings. |
| Browse the companions | **Pets → Pet gallery** previews actions without changing your team or XP. |
| Review activity | **Look → Usage heatmap** starts off. Enable it to view daily, weekly or model totals, speed and cache hits on the new chat page. Codex limits appear in the same settings card when reported by the client. |
| Keep portrait images and videos in view | In the wallpaper panel, turn on **Fit portrait wallpapers**. The palette fills the margins. |
| Move the Dock button | Drag it, press Esc to cancel, or focus it and use the arrow keys. Hold Shift for ten-pixel steps. Reset in **System → Button position**. |
| Keep the scene moving while typing | Turn continuous motion on or off under **Motion**. It starts on. Turning it off restores the individual pause preferences and can save power. |
| Use only the palette | Open [native-themes.html](native-themes.html) locally to create a theme code. Save your existing theme first. |

![Alabaster, a sample conversation and the reading settings](docs/images/r7-light.png)

![Independent usage bars in the main and side conversations](docs/images/r7-side-dark.png)

R10 retains the R7 improvements to caret placement at different zoom levels and during IME input, per-chat timers, and companion placement near queued actions. With a Prism palette and wallpaper enabled, [Settings](docs/images/r7-settings-dark.png) and Profile share one backdrop. This includes standalone profiles, previews and right-hand profile tabs. Edit fields and confirmation dialogs retain their own surfaces. These offline examples use the R7 renderer and bundled wallpaper. All projects, conversations and usage figures are fictional. The actual appearance varies with window size and client version.

## Permissions, storage and updates

- The launcher attaches through a private parent–child debugging pipe. It opens no TCP debugging port. **The UI code can read page content.** Only use builds and updates from sources you trust. macOS may attribute a client request such as microphone access to Prism.
- Settings, logs and imported wallpaper copies live under `~/.codex-prism`. Some presentation preferences live in the client’s local storage. When reporting problems, omit account details, real chats, config files and raw logs.
- **System → Live UI updates** checks this fork’s GitHub releases on demand. Confirm to download a UI and verify its signature. One offline rollback is available after a successful update. Launcher, service, bundled asset and publisher-key changes require a full installation. The upstream UI cache is ignored. A build without a configured release channel uses the bundled interface.
- See [the channel configuration](src/updates/channel.mjs). Check and download requests contact GitHub without storing a GitHub token in Prism.

### Optional local usage history

[Daily usage](docs/images/r7-home-light.png) starts with new reports after opt-in. The first opt-in also shows the home card. Hide the card and pause collection separately. Pause and clear history before uninstalling if you wish to remove it. The client stores preferences and numeric daily totals locally. Accounts using the same storage area may share totals. It trims older entries to 365 days when the data is in use. It does not backfill past conversations. Unconfirmed requests may be missed, and restarting or resuming may count a session twice. Use the provider’s billing records for charges.

Daily, weekly and model views use the same 7, 30 or 365 day range. Weeks start on Monday and are clipped to that range. Speed divides observed output by sampled time including waits. Cache hit rate uses input tokens with known cache counts. Older R7 totals remain usable. Missing samples show a dash.

Model history stores numeric catalog entries and daily aggregates only. Each day supports 32 model and effort combinations. Shares use the total for the selected period. Unidentified models, private aliases and additional combinations contribute to Unclassified. Clear history to remove this breakdown along with daily totals.

If a matching update covers only one limit, a missing period can retain its original timestamp and expiry. A “Last read” label marks that period. A reported spending restriction suspends estimates. Recheck locally validates the current window’s readings and expiry without contacting an account service. Where available, the card explains connection, authentication mode and stale samples. Limit readings come from local Codex notifications in this window. They stay in memory and expire after 30 minutes without fresh data or when the period resets. Estimates require three samples spanning at least five minutes and two increases totaling at least two percentage points. Pausing collection or clearing history drops these samples. Prism makes no additional account requests.

## Build and test

Install the Xcode Command Line Tools. From the repository root run

```sh
npm test
npm run build
```

The archive is written to `outputs/Codex-Prism-R10-macOS-arm64.zip`. The optional offline renderer suite uses `playwright-core` and a compatible Chrome executable. Set `PRISM_BROWSER_PATH` to select a non-default browser.

```sh
npm install --no-save --package-lock=false --ignore-scripts playwright-core
npm run test:renderer
```

See [release tooling](tools/README.md) before maintaining a separate distribution. The `private` package flag prevents accidental publication on npm.

## Credits and license

[License](LICENSE) · [Upstream and modification notices](NOTICE) · [Third-party notices](THIRD_PARTY_NOTICES.md) · [In-app credits](docs/images/r7-system.png)

Original work © 2026 RMvdesi. Thanks to YZLSHAKE, XiGuaOhh, RMvdesi and the upstream contributors. Distributed under the **GNU General Public License version 3 only**, without warranty. Keep attribution, license and modification notices with redistributed copies and make the corresponding source available. Product names and trademarks belong to their respective owners.
