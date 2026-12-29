# Dual Video Player

Play two local videos together and line up the moments you want to compare in this Browser Kitty app.

[日本語](README.ja.md) · [Standalone HTML](dual-video-player.html) · [Phone view](assets/screenshot-mobile.png) · [Overlay view](assets/screenshot-overlay.png)

![A kickflip and an ollie paused in midair to compare the positions of the boards and feet](assets/screenshot-en.png)

## Features

- Tap either video to play or pause both. The curved arrows move the pair by one second.
- Tap a speaker to listen to that video. Tap it again to mute. Choose 0.25×, 0.5×, 1× or 2× playback.
- If playback drifts, the muted video adjusts to match the one with sound. When both are muted, B follows A. If one video stalls, the other waits and resumes once they are in sync.
- Fit both videos automatically, place them side by side, stack them or overlay them. Swap their order or expand both together.
- Pin a reference, match the direction and size of the other clip, and save the comparison as one PNG.

## How to compare two clips

Save and open [the HTML](dual-video-player.html). Select **Try sample videos** and **Play both**. Watch the board flip under the skater in A (kickflip) and stay grip-side up in B (ollie). After the first second, both clips replay the footwork in slow motion.

1. Select two files with **Choose videos** or pick one and choose **Add another video**. On desktop, you can drop both together. On a phone, try **Choose from files** if a video is missing.
2. Select **Play both** or tap either video. Use the shared timeline to move both together. Both stop when either ends.
3. If the recordings start at different times, choose **Align** and pause each at the same event. Tap or hold the 0.05 s buttons to fine-tune. You can also select the time above a video and enter seconds or a timestamp such as `1:02.5`.
4. Select **Align here**. For example, if you match 12.40s in A to 3.20s in B, **Play from 2s before** starts at 10.40s and 1.20s. **Go to sync point** pauses on the aligned moment.
5. Open **Loop range**. Choose **Set start** and **Set end** at the two positions. A range of at least 0.3 seconds enables **Repeat** automatically. Seeking outside turns it off and keeps your marks.

Use **Undo** immediately after aligning to restore your previous settings. Ctrl+Z (⌘Z on Mac) also works while the button is visible.

### Comparing the two views

- **Keep a reference.** Open its **…** menu and select **Pin this video**. Replace the other clip from its own menu. Its first frame lines up with the reference’s sync point, or the position where you pinned it if you haven’t aligned the clips. A successful replacement or removal clears the loop.
- **Try another file.** While the new file opens, you can choose **Cancel** or press Esc. If a file won’t open, your videos stay paused at the same positions with your settings intact. If you pick two new files, both must open before either changes.
- **Match direction and size.** In the sample, choose **Mirror** in B’s **…** menu so both skaters move to the right. Select **Overlay** and line up the boards just before takeoff. Drag to move a clip, pinch or use **+** and **−** to zoom, and tap the percentage to reset both size and position.
- **See the difference.** Set the mix under the overlay. Tap **A** or **B** for a solo view and tap again to restore your mix. **Alternate** switches every second.
- **Save one picture.** Choose **Save comparison image** from either **…** menu. Check the preview and filename, then select **Save PNG**. The picture omits controls and source filenames.

Space plays or pauses. Left and Right move one second, or 0.05 seconds on each slider in Align. Esc closes a menu, cancels alignment or exits the expanded view.

## Privacy

Your videos and filenames stay on your device. The app leaves the original files untouched. Only the language preference is saved automatically. The app writes a PNG to your device when you choose to save it. Reloading clears the selected files, playback position, sync point, view adjustments and loop.

## Browsers and limitations

- Comparisons are limited to 3,840 pixels on the longer edge and about 8.3 megapixels in total. Side-by-side and stacked images omit outer margins common to both clips.
- Use a current browser and seekable videos with a known duration. MP4, MOV and WebM support depends on the codecs and device. Try H.264 MP4 if a file will not open.
- If your device struggles with two decoders, try muted playback or lower-resolution clips. The player expands within the page when native fullscreen is unavailable. Opening Help or leaving the tab pauses playback. Tap a video to resume.
- Precise frame locking is not guaranteed. If the recordings differ in speed or editing, align them again at another event. This player does not combine or export videos.

## Offline use

Download [dual-video-player.html](dual-video-player.html) and open the saved file in your browser. It needs no installation or server. In a Windows checkout or extracted source ZIP you can also double-click `start-local.bat`. The smaller self-extracting version requires `DecompressionStream`. Use the regular HTML if extraction is unavailable.

## Development

[Specification](APP_SPEC.md) · [Offline checks](VERIFY_OFFLINE.md) · [Releasing](docs/RELEASING.md)

Edit `src/index.template.html` and `app.config.json`. The build embeds the practice videos and preview from `assets/sample/`. Run `build-standalone.bat` on Windows or use PowerShell.

```powershell
./scripts/check-powershell-syntax.ps1
./scripts/check-repository.ps1
```

The build produces `dist/index.html`, an identical root copy named `dual-video-player.html` and `dist/index.self-extract.html`. Tests require Node.js and Playwright.

```powershell
node --test tests/*.test.*
npm install --no-save --no-package-lock --ignore-scripts playwright@1.58.2
npx playwright install chromium firefox webkit
foreach ($engine in 'chromium','firefox','webkit') {
  $env:BK_BROWSER = $engine
  node tests/starter-layout.browser.cjs
  node tests/starter-behavior.browser.cjs
  node tests/components.browser.cjs
}
```

CI runs Chromium and Firefox on Windows and tests the same builds with WebKit on Ubuntu. On Linux, install the media dependencies with `npx playwright install --with-deps webkit`. Windows WebKit cannot decode the local Blob URL test clips.

To refresh the [source ZIP](htmlapps-template.zip), stage new source files and screenshots after building, run `python scripts/package-template-source.py` and then run the same command with `--check`. CI checks the ZIP before the build updates the timestamp in the root HTML.

## License

The app uses the [MIT License](LICENSE). The samples and screenshots use edited footage from [Kickflip](https://commons.wikimedia.org/wiki/File:Kickflip.ogv) and [Ollie 1](https://commons.wikimedia.org/wiki/File:Ollie_1.ogv) by Medvedev, licensed under [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/). See [credits and terms](THIRD_PARTY_NOTICES.md) before sharing comparisons that include the sample footage.

## Version and licensing

In Help, open **About this app** for the version, UTC build time, full app license and source address. This works even in a saved HTML file with no connection. **Copy version info** includes the app name, version, build time, HTML variant and commit when known. It excludes filenames and user input. If clipboard access is blocked, copy the selected text manually.
