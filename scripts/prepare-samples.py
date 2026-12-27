"""Optional media edit, separate from the offline app build. Requires FFmpeg 7.1.

Run python scripts/prepare-samples.py PATH_TO_ORIGINALS with the original Ogg
files from the Commons pages in THIRD_PARTY_NOTICES.md. No network access.
"""
import argparse
import hashlib
from pathlib import Path
import subprocess

OUTPUT = Path(__file__).resolve().parents[1] / "assets" / "sample"
SCALE = "scale=704:396:flags=lanczos+accurate_rnd,setsar=1"


def ffmpeg(*args):
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-nostdin", "-filter_complex_threads", "2", *args], check=True)


def edit(source, digest, name, start, wide, close, curves):
    if hashlib.sha256(source.read_bytes()).hexdigest() != digest:
        raise ValueError(f"Unexpected original: {source}")
    # Use the same 24 camera frames twice. The close-up follows the board
    # at half speed by displaying each original frame twice, without tweening.
    video = (
        f"[0:v]trim=start_frame={start}:end_frame={start+24},settb=1/24,setpts=N,"
        f"curves={curves},format=yuv420p,hqdn3d=1.6:1.2:3:2,split[v][z];"
        f"[v]{wide},{SCALE}[wide];[z]{close},{SCALE},setpts=2*PTS,fps=24[close];"
        "[wide][close]concat=n=2:v=1:a=0,fps=24,format=yuv420p,split[mp4v][webmv];"
    )
    # 48 kHz gives 2,000 samples per frame. Some decoders count the 1,024
    # AAC priming samples or Opus padding in the media duration. Take that
    # space out of the fade, keeping the landing and the 3.00 s end fixed.
    audio = (
        f"[0:a]aresample=48000,atrim=start_sample={start*2000}:end_sample={(start+24)*2000},"
        "asetpts=PTS-STARTPTS,highpass=f=100,afade=t=in:d=0.018,afade=t=out:st=0.95:d=0.05,asplit[s][t];"
        "[t]asetrate=24000,aresample=48000,volume=-1dB[slow];"
        "[s][slow]concat=n=2:v=0:a=1,alimiter=limit=0.725:attack=2:release=34:level=false:latency=true,"
        "asplit[a][b];[a]afade=t=out:st=2.94:d=0.038,atrim=end_sample=142976[mp4a];"
        "[b]atrim=duration=2.992[webma]"
    )
    credit = [
        "-map_metadata", "-1", "-metadata", "artist=Medvedev",
        "-metadata", "title=" + source.stem.replace("_", " "),
        "-metadata", "copyright=CC BY-SA 3.0 https://creativecommons.org/licenses/by-sa/3.0/",
        "-metadata", "comment=Excerpt, grading, close-up replay and audio edit for Dual Video Player. "
        "Source: https://commons.wikimedia.org/wiki/File:" + source.name,
    ]
    ffmpeg(
        "-i", source, "-filter_complex", video + audio,
        "-map", "[mp4v]", "-map", "[mp4a]", *credit,
        "-c:v", "libx264", "-crf", "22", "-preset", "slow", "-profile:v", "high", "-level:v", "3.0",
        "-g", "24", "-threads", "3", "-c:a", "aac", "-b:a", "64k", "-movflags", "+faststart", OUTPUT / f"{name}.mp4",
        "-map", "[webmv]", "-map", "[webma]", *credit,
        "-c:v", "libvpx", "-quality", "best", "-crf", "18", "-b:v", "780k",
        "-g", "24", "-threads", "3", "-c:a", "libopus", "-b:a", "48k", "-fflags", "+bitexact", OUTPUT / f"{name}.webm",
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("originals", type=Path)
    originals = parser.parse_args().originals
    OUTPUT.mkdir(parents=True, exist_ok=True)
    edit(
        originals / "Kickflip.ogv", "ff586f986ad8e81c01f636ced7ab502882d1b0d50ed9b7bce63ca5bf6eeff620",
        "kickflip", 69, "crop=896:504:0:0", "crop=512:288:'198-198*cos(PI*n/23)':'211+18*n/23-42*sin(PI*n/23)'",
        "r='0/0.01 0.12/0.1 0.50/0.48 0.81/0.775 1/0.99':g='0/0.01 0.12/0.125 0.50/0.50 0.81/0.81 1/0.99':"
        "b='0/0.04 0.12/0.165 0.50/0.55 0.81/0.86 1/0.985'",
    )
    edit(
        originals / "Ollie_1.ogv", "e09dadde533909bf104a724621ef86496d8f1f8711d5967587363c4b34da4529",
        "ollie", 25, "null", "crop=640:360:'192+192*cos(PI*n/23)':'216-57*sin(PI*n/23)'",
        "r='0/0.01 0.12/0.09 0.50/0.41 0.86/0.778 1/0.98':g='0/0.01 0.12/0.11 0.50/0.435 0.86/0.81 1/0.98':"
        "b='0/0.03 0.12/0.155 0.50/0.485 0.86/0.857 1/0.99'",
    )
    # Keep the skaters large enough to recognize in the phone picker.
    ffmpeg(
        "-i", OUTPUT / "kickflip.mp4", "-i", OUTPUT / "ollie.mp4", "-filter_complex",
        "[0:v]select='eq(n,13)',crop=456:380:116:0,scale=240:200:flags=lanczos[a];"
        "[1:v]select='eq(n,13)',crop=456:380:144:0,scale=240:200:flags=lanczos[b];[a][b]hstack",
        "-frames:v", "1", "-c:v", "libwebp", "-quality", "86", "-compression_level", "6", OUTPUT / "skate.webp",
    )
