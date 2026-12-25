# Playback fixtures

Short synthetic videos for native decoding, playback, seeking, end-of-media and layout tests. The images contain a moving white mark on a solid background. They have no audio or personal content. The test runner selects VP8 WebM or H.264 MP4 according to the browser's native codec support. These fixtures are separate from the two basketball clips embedded from [assets/sample](../../assets/sample).

The built-in sample uses original illustrations and synthesized impact sounds. Both balls touch the floor one second into the clip, then bounce to different heights. Each clip is 5 seconds long at 512 × 288 and 24 fps. The MP4 (H.264/AAC) and WebM (VP8/Opus) versions show the same sequence. The 512 × 144 WebP thumbnail shows both views. The build embeds these files so the example works offline.

| Files | Size | Duration | Frame rate |
| --- | --- | --- | --- |
| `a.*` | 160 × 90 | 18 s | 15 fps |
| `b.*` | 160 × 90 | 7.2 s | 15 fps |
| `tall.*` | 90 × 160 | 10 s | 15 fps |

To regenerate equivalent files with FFmpeg, use these commands from this directory and change the dimensions, duration and output stem for each row.

```sh
ffmpeg -f lavfi -i "color=0x266c62:s=160x90:r=15:d=18" -vf "drawtext=text='o':x=5+(w-22)*abs(sin(PI*t/2)):y=h/2:fontsize=23:fontcolor=white" -c:v libx264 -g 15 -pix_fmt yuv420p -movflags +faststart -profile:v baseline -crf 24 a.mp4
ffmpeg -i a.mp4 -c:v libvpx -g 15 -b:v 60k a.webm
```
