import { MusicTrack } from "../types";

export interface SongLibraryItem extends MusicTrack {
  id: string;
  albumOrSource?: string;
  year?: string;
  coverAccent?: string;
}

export const PREDEFINED_SONG_LIBRARY: SongLibraryItem[] = [
  {
    id: "song-tajdar-e-haram",
    title: "Tajdar-e-Haram",
    artist: "Atif Aslam",
    albumOrSource: "Coke Studio Season 8",
    genre: "Sufi Qawwali Anthem",
    bpm: 88,
    durationSeconds: 50,
    introRampSeconds: 8,
    outroFadeSeconds: 6,
    transitionType: "Harmonium Drone & Clapping Ramp",
    year: "2015",
    coverAccent: "from-emerald-600 to-green-900",
    audioUrl: "/audio/tajdar-e-haram.mp3"
  },
  {
    id: "song-afreen",
    title: "Afreen Afreen",
    artist: "Rahat Fateh Ali Khan & Momina Mustehsan",
    albumOrSource: "Coke Studio Season 9",
    genre: "Qawwali Pop",
    bpm: 92,
    durationSeconds: 50,
    introRampSeconds: 8,
    outroFadeSeconds: 6,
    transitionType: "Tabla Theka into Vocal Alaap",
    year: "2016",
    coverAccent: "from-yellow-500 to-amber-700",
    audioUrl: "/audio/afreen-afreen.mp3"
  },
  {
    id: "song-pasoori",
    title: "Pasoori",
    artist: "Ali Sethi & Shae Gill",
    albumOrSource: "Coke Studio Season 14",
    genre: "Pakistani Fusion Pop",
    bpm: 120,
    durationSeconds: 45,
    introRampSeconds: 6,
    outroFadeSeconds: 5,
    transitionType: "4-Bar Beatmatched Segue",
    year: "2022",
    coverAccent: "from-amber-500 to-red-600",
    audioUrl: "/audio/pasoori.mp3"
  },
  {
    id: "song-tu-jhoom",
    title: "Tu Jhoom",
    artist: "Abida Parveen & Naseebo Lal",
    albumOrSource: "Coke Studio Season 14",
    genre: "Sufi Traditional Fusion",
    bpm: 96,
    durationSeconds: 50,
    introRampSeconds: 8,
    outroFadeSeconds: 6,
    transitionType: "Harmonium & Dholak Resonance Swell",
    year: "2022",
    coverAccent: "from-emerald-500 to-teal-700",
    audioUrl: "/audio/tu-jhoom.mp3"
  },
  {
    id: "song-kana-yaari",
    title: "Kana Yaari",
    artist: "Kaifi Khalil, Eva B & Wahab Bugti",
    albumOrSource: "Coke Studio Season 14",
    genre: "Balochi / Urdu Pop Rap",
    bpm: 124,
    durationSeconds: 45,
    introRampSeconds: 6,
    outroFadeSeconds: 5,
    transitionType: "Tambura & Hip-Hop Kick Drop",
    year: "2022",
    coverAccent: "from-orange-500 to-amber-600",
    audioUrl: "/audio/kana-yaari.mp3"
  },
  {
    id: "song-chhaap-tilak",
    title: "Chhaap Tilak",
    artist: "Abida Parveen & Rahat Fateh Ali Khan",
    albumOrSource: "Coke Studio Season 7",
    genre: "Classic Sufiana Kalam",
    bpm: 90,
    durationSeconds: 50,
    introRampSeconds: 8,
    outroFadeSeconds: 6,
    transitionType: "Classical Sitar & Tabla Cross-Fade",
    year: "2014",
    coverAccent: "from-purple-600 to-rose-700",
    audioUrl: "/audio/chhaap-tilak.mp3"
  }
];

