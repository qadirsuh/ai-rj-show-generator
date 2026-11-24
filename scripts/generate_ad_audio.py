import os
import urllib.request
import urllib.parse
import subprocess
import time

os.makedirs("public/audio/ads", exist_ok=True)
os.makedirs("/tmp/ads_work", exist_ok=True)

ads = [
    {
        "id": "foodpanda",
        "filename": "foodpanda.mp3",
        "lines": [
            ("ur", "میڈم آپ کا آرڈر!"),
            ("ur", "ایسی ورائٹی ہو تو آپ کے اور کرکٹ کے بیچ میں کوئی نہ آئے!"),
            ("ur", "فوڈ پانڈا، جو چاہو، جب چاہو، جہاں چاہو ڈیلیوری پہنچائے۔ ابھی فوڈ پانڈا کرو!")
        ],
        "bg_freq": 220,
        "tempo": 120,
        "style": "funky"
    },
    {
        "id": "shan",
        "filename": "shan.mp3",
        "lines": [
            ("ur", "برسوں سے پرفیکٹ، شان ریسیپی مکس اب پیش ہے نئے رنگوں میں!"),
            ("ur", "جس نے اب بدلا ہے اپنا انداز، نئے شوخ رنگوں کے ساتھ۔"),
            ("ur", "شان، وہی مزہ ہر بار!")
        ],
        "bg_freq": 330,
        "tempo": 100,
        "style": "acoustic"
    },
    {
        "id": "easypaisa",
        "filename": "easypaisa.mp3",
        "lines": [
            ("ur", "بل اب جمع کر لے بھائی، ایزی پیسہ موبائل اکاؤنٹ سے!"),
            ("ur", "اب موبائل صرف موبائل نہیں، آپ کا بینک بھی ہے۔ بل جو بھی اب گھر آتا ہے، گھر بیٹھے جمع ہو جاتا ہے۔"),
            ("ur", "ایزی پیسہ کی آسانی، یہ سب بھی ہو جاتا ہے، اور تیزی سے منی ٹرانسفر میں کوئی پریشانی نہیں!")
        ],
        "bg_freq": 260,
        "tempo": 115,
        "style": "tech"
    },
    {
        "id": "tapal",
        "filename": "tapal.mp3",
        "lines": [
            ("ur", "چائے بنی خوب جمی!"),
            ("ur", "ہر پاکستانی کے دل کی پکار!"),
            ("ur", "چائے بنے، بس تپال دانے دار!")
        ],
        "bg_freq": 290,
        "tempo": 95,
        "style": "warm"
    },
    {
        "id": "zong",
        "filename": "zong.mp3",
        "lines": [
            ("en", "There is no 4G like Zong 4G."),
            ("en", "Dream a new dream on Pakistan's number one data network."),
            ("ur", "سب کہو، زونگ فور جی! اے نیو ڈریم!")
        ],
        "bg_freq": 180,
        "tempo": 125,
        "style": "digital"
    },
    {
        "id": "bykea",
        "filename": "bykea.mp3",
        "lines": [
            ("ur", "ہم نے دیکھی کراچی کی تیز زندگی، اسی لاہور جا کے وی ویکھ لیا! سچی، لاہور لاہور ہے جی۔"),
            ("ur", "ٹوئن سٹیز کی تو بات الگ ہے ہی، بہاولپور کے نوابی انداز، فیصل آباد، پشاور اور گوجرانوالہ کی پہلوانی!"),
            ("ur", "بائیکیا، پاکستان کی سواری، آپ کی آسانی!")
        ],
        "bg_freq": 200,
        "tempo": 110,
        "style": "folk"
    },
    {
        "id": "meezan",
        "filename": "meezan.mp3",
        "lines": [
            ("ur", "مولا... یہ رمضان، خوشیاں بانٹنے والوں کے نام، ایک دوسرے کا خیال کرنے والوں کے نام۔"),
            ("ur", "پرسکون شاموں کے نام، چلتی راہ میں مدد کرنے والوں کے نام، روٹھوں کو منانے والوں کے نام۔"),
            ("ur", "میزان بینک، دی پریمئیر اسلامک بینک۔")
        ],
        "bg_freq": 165,
        "tempo": 75,
        "style": "spiritual"
    }
]

def fetch_tts(text, lang, out_path):
    encoded = urllib.parse.quote(text)
    url = f"https://translate.google.com/translate_tts?ie=UTF-8&tl={lang}&client=tw-ob&q={encoded}"
    req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)'})
    with urllib.request.urlopen(req) as resp, open(out_path, "wb") as f:
        f.write(resp.read())
    time.sleep(0.2)

for ad in ads:
    ad_id = ad["id"]
    print(f"Building commercial spot: {ad_id}")
    chunk_files = []
    
    for idx, (lang, text) in enumerate(ad["lines"]):
        chunk_file = f"/tmp/ads_work/{ad_id}_chunk_{idx}.mp3"
        fetch_tts(text, lang, chunk_file)
        chunk_files.append(chunk_file)
        
    # Concatenate speech chunks with slight pauses
    concat_list = f"/tmp/ads_work/{ad_id}_list.txt"
    with open(concat_list, "w") as f:
        for cf in chunk_files:
            f.write(f"file '{cf}'\n")
            
    raw_speech = f"/tmp/ads_work/{ad_id}_speech.mp3"
    subprocess.run(["ffmpeg", "-y", "-f", "concat", "-safe", "0", "-i", concat_list, "-c", "copy", raw_speech], check=True)
    
    # Generate stylized musical bed and tone with ffmpeg synth
    bed_file = f"/tmp/ads_work/{ad_id}_bed.wav"
    freq = ad["bg_freq"]
    
    # Rich acoustic chord bed with synth harmonics
    lavfi_cmd = (
        f"sine=frequency={freq}:duration=28[s1];"
        f"sine=frequency={freq*1.25}:duration=28[s2];"
        f"sine=frequency={freq*1.5}:duration=28[s3];"
        f"[s1][s2][s3]amix=inputs=3:dropout_transition=2,lowpass=f=1200,volume=0.18"
    )
    subprocess.run(["ffmpeg", "-y", "-f", "lavfi", "-i", lavfi_cmd, bed_file], check=True)
    
    # Mix speech with musical bed + subtle reverb & compressor for broadcast radio feel
    final_out = f"public/audio/ads/{ad['filename']}"
    mix_filter = (
        "[0:a]volume=1.4,acompressor=threshold=-12dB:ratio=4:attack=15:release=120[vocal];"
        "[1:a]volume=0.35,afade=t=out:st=24:d=4[bed];"
        "[vocal][bed]amix=inputs=2:duration=first:dropout_transition=2[mixed];"
        "[mixed]aecho=0.8:0.4:30:0.15,volume=1.1"
    )
    subprocess.run([
        "ffmpeg", "-y",
        "-i", raw_speech,
        "-i", bed_file,
        "-filter_complex", mix_filter,
        "-c:a", "libmp3lame",
        "-b:a", "192k",
        final_out
    ], check=True)
    
    print(f"Generated {final_out} successfully: {os.path.getsize(final_out)} bytes")

print("All 7 Commercial Ad spots generated successfully!")
