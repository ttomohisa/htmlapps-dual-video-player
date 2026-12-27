# Offline verification

Start with **Try sample videos**, play both clips by tapping either one, then close the sample. Confirm that the file picker returns and the practice settings are cleared. For custom alignment, use two local videos with a recognizable common event. The small clips in [tests/media](tests/media) also work for transport checks. Use the same format for both videos.

1. On a clean checkout run `python scripts/package-template-source.py --check` before the build changes the generated HTML timestamp. Run `scripts/check-powershell-syntax.ps1` and `scripts/check-repository.ps1` in PowerShell. Confirm that `dual-video-player.html` matches `dist/index.html`.
2. Disconnect from the network. Open `dist/index.html` directly, then repeat with `dist/index.self-extract.html`. Verify that extraction completes, the favicon matches the header icon and Help includes the full MIT license.
3. Watch requests and console errors in developer tools. Local files and `blob:` resources are expected. The player should issue no HTTP requests. When testing a hosted build, clear the request log after the HTML loads. The GitHub link is an explicit external navigation.
4. Load one clip and play it alone. Load a second clip. Start and pause both, tap each speaker to switch audio and tap the active speaker again to mute, seek while playing, and change speed. Open Help during playback and close it. Both videos should stay paused at the same moment. Resume, hide the tab and confirm that both stay paused on return.
5. With the 18s clip in A and the 7.2s clip in B, tap the times above the videos and enter `12.4` for A and `00:03.20` for B. Select **Align here**. The shared range is −3.20s to +4.00s. Check that the lead-in starts at 10.40s and 1.20s. The common end should hold 16.40s and 7.20s.
6. Set the start and end of a range at least 0.3s long. Check that repeat activates and the videos stay in place. Seek outside that range. Check that the marks remain. Change alignment, undo, then replace only B with an invalid file. A should remain available at its first frame. Recover by choosing a valid file for B.
7. Switch languages mid-adjustment. Check automatic and manual layouts, keyboard focus and both sources in expanded view. Repeat on iPhone Safari and Android Chrome using the library and file pickers, screen rotation, app switching and device lock.
8. Pin A after aligning. Move the common timeline, then replace B. Check that A returns to its sync point, B starts at zero and both play together. A direct drop onto A or a two-file drop must preserve the pinned clip. Unpin A to replace both.
9. Check that the sample button fits a 568 × 320 landscape screen. Play both three-second clips. At about 0.44s, A shows the underside of the board while B keeps the grip tape up. At 1.87s the same action appears close up. Mirror B so both skaters travel right. Switch to Overlay. Set a mix, show each video alone, return to the previous mix and try Alternate. Drag and pinch B. Confirm that A stays in place. Use the percentage button to reset. Check that About this app shows Medvedev, both sources and the full CC BY-SA 3.0 license offline. Test portrait plus landscape sources and rotate the device.
10. Save a comparison in each layout, including a swapped and mirrored pair. Check the preview and dimensions, then enter `trial:1.PNG`. Verify that `trial-1.png` contains only the visible frames, in the right order and at the chosen mix. The player briefly reports that the download started. Cancel another export and confirm that nothing is downloaded.
11. At 320, 390, 820, 821 and 1360 CSS pixels, switch between Japanese and English. Check the footer is visible only above 820px. In Help, expand About, scroll to the last line of the license and copy version details. Verify the HTML variant and the absence of filenames. Block clipboard access and check manual selection. Press Escape, confirm focus returns to Help and reopen it to check the first step is visible and About is collapsed.
12. Reload and verify that no video, name, position, loop, pin or view adjustment is restored. Only the language preference can persist.

## Measuring drift

Run `node tests/starter-behavior.browser.cjs` with `BK_BROWSER` set to each of `chromium`, `firefox` and `webkit`. Check both HTML variants.

1. Delay B’s start by 180 ms. Both clips should reach their 1.5 s offset with a single call to `play()` each and no pauses.
2. Shift the silent video by 480 ms in both directions, then switch audio and repeat the correction. The pair must recover its offset without restarting both videos. If the silent video stalls during a seek for more than 180 ms and falls over 100 ms behind, only the leading video may pause. It should resume once when the other catches up.
3. Hold B’s start until A pauses. Let B start and verify that only A resumes. Then freeze B’s clock and frame feedback during a rate adjustment. Check that A waits, B catches up without restarting and a manual stop prevents automatic resumption. A regular buffering event should still pause both.

The component tests also model a decoder that loses 75 ms each time its speed changes. A single adjustment should settle both clocks. Check that a small gap left by a seek can close with a rate change and that an ineffective rate change still falls back to a seek.

For a longer test, use two seekable 720p, 30 fps videos with over 60 seconds of overlap and visible timestamps. In a foreground tab, align the recordings at `a` and `b`, then play at 1× for 60 seconds. Sample both `currentTime` values together every 100 ms, excluding the first second. Check that both clocks advanced and that at least 95% of samples satisfy `abs((A − a) − (B − b)) ≤ 0.100` seconds. Inspect the visible timestamps separately. A matching player clock alone does not guarantee a matching decoded frame.

See [APP_SPEC.md](APP_SPEC.md) for the Japanese acceptance criteria.
