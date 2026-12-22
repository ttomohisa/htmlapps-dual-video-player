# Offline verification

Start with **Try sample videos**, play both clips by tapping either one, then close the sample. Confirm that the file picker returns and the practice settings are cleared. For custom alignment, use two local videos with a recognizable common event. The small clips in [tests/media](tests/media) also work for transport checks. Use the same format for both videos.

1. Run `scripts/check-powershell-syntax.ps1` and `scripts/check-repository.ps1` in PowerShell. Confirm that `dual-video-player.html` matches `dist/index.html`.
2. Disconnect from the network. Open `dist/index.html` directly, then repeat with `dist/index.self-extract.html`. Verify that extraction completes, the favicon matches the header icon and Help includes the full MIT license.
3. Watch requests and console errors in developer tools. Local files and `blob:` resources are expected. The player should issue no HTTP requests. When testing a hosted build, clear the request log after the HTML loads. The GitHub link is an explicit external navigation.
4. Load one clip and play it alone. Load a second clip. Start and pause both, tap each speaker to switch audio and tap the active speaker again to mute, seek while playing, and change speed. Hide the tab and confirm that both stay paused on return.
5. With the 18s clip in A and the 7.2s clip in B, tap the times above the videos and enter `12.4` for A and `00:03.20` for B. Select **Align here**. The shared range is −3.20s to +4.00s. Check that the lead-in starts at 10.40s and 1.20s. The common end should hold 16.40s and 7.20s.
6. Set the start and end of a range at least 0.3s long. Check that repeat activates and the videos stay in place. Seek outside that range. Check that the marks remain. Change alignment, undo, then replace only B with an invalid file. A should remain available. Recover by choosing a valid file for B.
7. Switch languages mid-adjustment. Check automatic and manual layouts, keyboard focus and both sources in expanded view. Repeat on iPhone Safari and Android Chrome using the library and file pickers, screen rotation, app switching and device lock.
8. Reload and verify that no video, name, position, loop or sync point is restored. Only the language preference can persist.

## Measuring drift

For a longer test, use two seekable 720p, 30 fps videos with over 60 seconds of overlap and visible timestamps. In a foreground tab, align the recordings at `a` and `b`, then play at 1× for 60 seconds. Sample both `currentTime` values together every 100 ms, excluding the first second. Check that both clocks advanced and that at least 95% of samples satisfy `abs((A − a) − (B − b)) ≤ 0.100` seconds. Inspect the visible timestamps separately. A matching player clock alone does not guarantee a matching decoded frame.

See [APP_SPEC.md](APP_SPEC.md) for the Japanese acceptance criteria.
