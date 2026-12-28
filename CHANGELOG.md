# Changelog

## 1.0.2

- Keep the current videos, positions, sync points, loop and view settings if a replacement cannot open. Switch a pair only after both first frames are ready.
- Check one file at a time and avoid resetting a starting decoder on cancellation. This prevents WebKit from freezing during a failed pair replacement.
- Allow cancellation while checking new videos. Release unused local media on failures, cancellation, timeouts and reselection.

## 1.0.1

- Replace the illustrated practice clips with real footage of a kickflip and an ollie, including slow-motion close-ups and recorded sound. Keep the sample accessible in landscape and include the footage credits and license offline.
- Reduce repeated speed changes on slow decoders and recheck sync after a seek before correcting again.
- Retry a stalled frame once at the same position if a browser stops buffering while both videos are paused.
- Pause when Help opens and leave the videos paused on return.
- Reset the remaining video to its first frame or pinned time even if the replacement fails to load.
- Keep both video menus available while aligning on small phones, restore focus when canceling file selection and give each layout choice a 44px target.
- Confirm the start of PNG downloads without moving the controls or dismissing Undo.
- Show app and license information offline in Help and in the desktop footer. Include the HTML variant in copied build details and allow manual copying when clipboard access is denied.
- Add a Windows launcher and an English screenshot. Verify the checked-in source ZIP and test preview verification and cleanup.
- Use the Node.js 24 version of the artifact download action for WebKit tests and release publishing.

## 1.0.0

First release of Dual Video Player, built on the [Browser Kitty single-HTML template](https://github.com/ttomohisa/htmlapps-template).

- Choose two files together or one at a time, or open two practice clips embedded in the HTML.
- Tap either video to play or pause both. Jump by one second, change speed and select sound with the speaker beside each video.
- Enter a timestamp or hold a 0.05-second button to align two recordings. Set the two ends of a range to enable repeat.
- Use one Browser Kitty icon for the application and favicon, showing two players on a common timeline.
- Review the lead-in or undo a change to the sync point.
- Fit two portrait or landscape videos on desktop and mobile, with full-screen and in-page views.
- Pin a reference and its time, mirror either clip, and zoom or move each image independently.
- Overlay the two videos, adjust their mix or alternate between them every second.
- Save a previewed comparison as a local PNG with an editable name.
- Keep the video with sound playing while correcting drift in the other clip. When both are muted, B follows A.
- Let the leading video wait if the other decoder stalls during a correction. Resume when it catches up.
- Pause together on buffering, playback failure, the end of either video or a hidden tab.
- Include Japanese and English controls, help and offline HTML builds.

「動画を並べて再生」の初版です。映像を押すと2本が一緒に再生・停止します。時刻の直接入力、0.05秒ずつの微調整、1秒送り・戻し、区間リピートに対応しました。お手本の固定、左右反転、重ね表示、交互表示、拡大・移動、比較画像のPNG保存もできます。再生中のずれは自動で補正し、片方の読み込みが止まるともう一方も待ってから再開します。内蔵のサンプルで操作を試せます。
