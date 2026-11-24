import subprocess
import os

os.makedirs("public/audio/ads", exist_ok=True)

queries = {
    "foodpanda": ("ytsearch1:foodpanda cricket Aisi variety ho to", "public/audio/ads/foodpanda.mp3"),
    "shan": ("ytsearch1:Shan Recipe Mix naye rangon mein", "public/audio/ads/shan.mp3"),
    "easypaisa": ("ytsearch1:Easypaisa bill jama kar le bhai", "public/audio/ads/easypaisa.mp3"),
    "tapal": ("ytsearch1:Chai bane bas Tapal Danedar", "public/audio/ads/tapal.mp3"),
    "zong": ("ytsearch1:There is no 4G like Zong 4G A new dream", "public/audio/ads/zong.mp3"),
    "bykea": ("ytsearch1:Bykea humne dekhi karachi ki tez zindagi", "public/audio/ads/bykea.mp3"),
    "meezan": ("ytsearch1:Yeh Ramzan khushiyan baantne walon ke naam Meezan Bank", "public/audio/ads/meezan.mp3")
}

for name, (q, out) in queries.items():
    print(f"Downloading {name} from {q}...")
    cmd = [
        "/tmp/yt-dlp",
        "-f", "ba/b",
        "-x",
        "--audio-format", "mp3",
        "--audio-quality", "192K",
        "-o", f"/tmp/{name}.%(ext)s",
        q
    ]
    res = subprocess.run(cmd, capture_output=True, text=True)
    print(f"Result for {name}: {res.returncode}")
    if os.path.exists(f"/tmp/{name}.mp3"):
        subprocess.run(["ffmpeg", "-y", "-i", f"/tmp/{name}.mp3", "-c:a", "libmp3lame", "-b:a", "192k", out], check=False)
        print(f"Saved {out} ({os.path.getsize(out)} bytes)")
    else:
        print(f"Failed to download {name}: {res.stderr[:200]}")
