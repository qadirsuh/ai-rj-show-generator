import { CommercialAd } from "../types";

export interface AdLibraryItem extends CommercialAd {
  id: string;
  category: "Tea & Beverages" | "Telecom & Data" | "Fintech & Banking" | "Ride Hailing & Delivery" | "FMCG & Food";
  fileName: string;
  audioSfx?: string;
  coverAccent?: string;
  tagline?: string;
}

export const PREDEFINED_AD_LIBRARY: AdLibraryItem[] = [
  {
    id: "ad-bykea",
    sponsor: "Bykea Pakistan",
    category: "Ride Hailing & Delivery",
    fileName: "bykea.mp3",
    headline: "ہم نے دیکھی کراچی کی تیز زندگی، لاہور، ٹوئن سٹیز اور پورے پاکستان کی سواری",
    copy: "Humne dekhi Karachi ki tez zindagi, assi Lahore jaa ke vi vekh leya... Sachi, Lahore Lahore hai ji. Twin cities ki to baat alag hai hi, kyunke yahan ke mahol mein hai befikri. Humne dekhe Bahawalpur ke nawabi andaaz aur Faisalabad ke latthey ki chaap. Dekhi humne Peshawar ki mezbaani aur saath hi Gujranwala ki pehlwani. Bykea, Pakistan ki sawari, aap ki aasani!",
    callToAction: "بائیکیا ایپ ڈاؤنلوڈ کریں اور اپنے شہر میں سب سے سستی اور تیز رائیڈ حاصل کریں!",
    durationSeconds: 30,
    audioSfx: "Motorcycle Rev & City Highway Ambience",
    coverAccent: "from-blue-600 to-indigo-700",
    tagline: "بائیکیا کرو — وقت بھی بچاؤ، پیسے بھی",
    audioUrl: "/ads/bykea.mp3"
  },
  {
    id: "ad-easypaisa",
    sponsor: "Easypaisa Mobile Account",
    category: "Fintech & Banking",
    fileName: "easypaisa.mp3",
    headline: "بل اب جمع کر لے بھائی! موبائل صرف موبائل نہیں، آپ کا بینک بھی ہے",
    copy: "Bill ab jama kar le bhai! Easypaisa mobile account se. Ab mobile sirf mobile nahi, aapka bank bhi hai. Bill jo bhi ab ghar aata hai, ghar baithe jama ho jata hai. Easypaisa ki aasani, yeh sab bhi ho jaata hai. Aur tezi se money transfer mein koi bhi pareshani nahi, yaani pareshani badal gayi asaani mein!",
    callToAction: "ابھی ایزی پیسہ ایپ کھولیں اور گھر بیٹھے بل ادا کریں!",
    durationSeconds: 35,
    audioSfx: "Cash Ping & Digital Wallet Sound",
    coverAccent: "from-emerald-600 to-teal-700",
    tagline: "پریشانی بدل گئی آسانی میں — ایزی پیسہ",
    audioUrl: "/ads/easypaisa.mp3"
  },
  {
    id: "ad-foodpanda",
    sponsor: "foodpanda PandaPro",
    category: "Ride Hailing & Delivery",
    fileName: "foodpanda.mp3",
    headline: "میڈم آپ کا آرڈر! ایسی ورائٹی ہو تو کرکٹ اور آپ میں کوئی نہ آئے",
    copy: "Madam aapka order! Bold him! Aisi variety ho to aapke aur cricket ke beech mein koi na aaye. Foodpanda jo chaho jab chaho jahan chaho delivery pohnchaye. Abhi Foodpanda karo!",
    callToAction: "ابھی فوڈ پانڈا ایپ پر آرڈر کریں اور کرکٹ کا لطف اٹھائیں!",
    durationSeconds: 30,
    audioSfx: "Cricket Stadium Cheer & Doorbell Ring",
    coverAccent: "from-pink-600 to-rose-700",
    tagline: "جو چاہو، جب چاہو، جہاں چاہو — فوڈ پانڈا کرو",
    audioUrl: "/ads/foodpanda.mp3"
  },
  {
    id: "ad-meezan",
    sponsor: "Meezan Bank",
    category: "Fintech & Banking",
    fileName: "meezan.mp3",
    headline: "مولا... یہ رمضان خوشیاں بانٹنے والوں کے نام — دی پریمئیر اسلامک بینک",
    copy: "Maula... Yeh Ramzan, khushiyan baantne walon ke naam, ek doosre ka khayal karne walon ke naam. Pur sukoon shaamon ke naam, chalti raah mein madad karne walon ke naam. Rooton ko manane walon ke naam. Meezan Bank, The Premier Islamic Bank.",
    callToAction: "میزان بینک — پاکستان کا سب سے بڑا اسلامی بینکنگ نیٹ ورک",
    durationSeconds: 30,
    audioSfx: "Soulful Ramzan Santoor & Evening Flute",
    coverAccent: "from-indigo-700 to-emerald-800",
    tagline: "The Premier Islamic Bank — میزان بینک",
    audioUrl: "/ads/meezan.mp3"
  },
  {
    id: "ad-shan",
    sponsor: "Shan Foods & Recipe Mixes",
    category: "FMCG & Food",
    fileName: "shan.mp3",
    headline: "برسوں سے پرفیکٹ، شان ریسیپی مکس اب پیش ہے نئے رنگوں میں",
    copy: "Barson se perfect... Shan Recipe Mix, ab pesh hai naye rangon mein! Jisne ab badla hai apna andaaz naye shokh rangon ke saath. Shan, wahi maza har baar.",
    callToAction: "شان کے نئے رنگین پیکس اپنے قریبی اسٹور سے حاصل کریں!",
    durationSeconds: 30,
    audioSfx: "Sizzling Spice Pan & Sitar Flourish",
    coverAccent: "from-red-600 to-orange-600",
    tagline: "شان — وہی مزہ، ہر بار",
    audioUrl: "/ads/shan.mp3"
  },
  {
    id: "ad-tapal",
    sponsor: "Tapal Danedar Tea",
    category: "Tea & Beverages",
    fileName: "tapal.mp3",
    headline: "چائے بنی خوب جمی! ہر پاکستانی کے دل کی پکار، چائے بنے بس تپال دانے دار",
    copy: "Chai bani khoob jami! Har Pakistani ke dil ki pukaar: Chai bane, bas Tapal Danedar!",
    callToAction: "آج ہی تپال دانے دار کی کڑک چائے سے اپنی صبح کو خاص بنائیں!",
    durationSeconds: 30,
    audioSfx: "Kettle Whistle & Steaming Chai Pour",
    coverAccent: "from-amber-600 to-red-700",
    tagline: "ہر پاکستانی کے دل کی پکار — چائے بنے، بس تپال دانے دار",
    audioUrl: "/ads/tapal.mp3"
  },
  {
    id: "ad-zong",
    sponsor: "Zong 4G Pakistan",
    category: "Telecom & Data",
    fileName: "zong.mp3",
    headline: "There is no 4G like Zong 4G — Dream a New Dream",
    copy: "There is no 4G like Zong 4G. Dream a new dream on Pakistan's #1 data network. Zong 4G - A New Dream. سب کہو، زونگ فور جی!",
    callToAction: "مائی زونگ ایپ ڈاؤنلوڈ کریں اور نان اسٹاپ 4G ڈیٹا انجوائے کریں!",
    durationSeconds: 30,
    audioSfx: "High-Energy 4G Synth Drop & Riser",
    coverAccent: "from-lime-600 to-emerald-700",
    tagline: "There is no 4G like Zong 4G — A New Dream",
    audioUrl: "/ads/zong.mp3"
  }
];
