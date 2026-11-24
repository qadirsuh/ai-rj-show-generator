import React, { useState } from "react";
import { RundownSegment, RadioStationConfig, MusicTrack, CommercialAd } from "../types";
import { 
  Play, 
  Square, 
  Volume2, 
  Radio, 
  Music, 
  Mic, 
  Megaphone, 
  RadioReceiver, 
  Clock, 
  Layers, 
  Disc, 
  Sliders, 
  Sparkles, 
  Edit3, 
  Check, 
  Flame,
  Zap,
  Info,
  Languages,
  Plus,
  Trash2,
  ListPlus,
  Search,
  X,
  Headphones,
  CheckCircle2,
  RefreshCw,
  ArrowRight,
  Store,
  Tag,
  AlertCircle
} from "lucide-react";
import { 
  isUrduScript, 
  SoundFX, 
  playSynthesizedMusicPreview, 
  playSongAudioClip, 
  stopMusicPlayback,
  playUrduOrStandardVoiceTrack,
  stopVoiceTrackSpeech,
  playCommercialAdAudioClip,
  stopCommercialAdPlayback,
  stopAllAudioPlayback,
  resolveRealTrackDuration,
  resolveRealAdDuration,
  subscribeToUpliftErrors
} from "./AudioEngine";
import { PREDEFINED_SONG_LIBRARY, SongLibraryItem } from "../data/songLibrary";
import { PREDEFINED_AD_LIBRARY, AdLibraryItem } from "../data/adLibrary";

interface SegmentCardProps {
  segment: RundownSegment;
  stationConfig: RadioStationConfig;
  isSelected: boolean;
  isPlaying: boolean;
  onPlaySpeech: (segmentId: string, script: string) => void;
  onStopSpeech: () => void;
  onUpdateScript: (segmentId: string, newScript: string) => void;
  onUpdateMusicTracks?: (segmentId: string, tracks: MusicTrack[]) => void;
  onUpdateCommercialAds?: (segmentId: string, ads: CommercialAd[]) => void;
  onPrefetchNextBlock?: (nextSegmentId: string) => void;
  isNextUpliftConverted?: boolean;
  nextSegmentTitle?: string;
}

export const SegmentCard: React.FC<SegmentCardProps> = ({
  segment,
  stationConfig,
  isSelected,
  isPlaying,
  onPlaySpeech,
  onStopSpeech,
  onUpdateScript,
  onUpdateMusicTracks,
  onUpdateCommercialAds,
  onPrefetchNextBlock,
  isNextUpliftConverted = false,
  nextSegmentTitle
}) => {
  const [isEditing, setIsEditing] = useState<boolean>(false);
  const [editedScript, setEditedScript] = useState<string>(segment.spokenScript || "");
  const [upliftError, setUpliftError] = useState<string | null>(null);

  // Subscribe to Uplift AI TTS errors
  React.useEffect(() => {
    const unsub = subscribeToUpliftErrors((err) => {
      // If this segment is the one playing or active, display the error
      if (isPlaying) {
        setUpliftError(err.message);
      }
    });
    return () => unsub();
  }, [isPlaying]);
  
  // Music Library state
  const [showLibraryModal, setShowLibraryModal] = useState<boolean>(false);
  const [librarySearch, setLibrarySearch] = useState<string>("");
  const [libraryGenreFilter, setLibraryGenreFilter] = useState<string>("ALL");
  const [playingTrackIndex, setPlayingTrackIndex] = useState<number | null>(null);
  const [auditioningSongId, setAuditioningSongId] = useState<string | null>(null);

  // Custom Track Modal state
  const [showCustomTrackModal, setShowCustomTrackModal] = useState<boolean>(false);
  const [customTitle, setCustomTitle] = useState<string>("");
  const [customArtist, setCustomArtist] = useState<string>("");
  const [customGenre, setCustomGenre] = useState<string>("Pakistani Pop");
  const [customDuration, setCustomDuration] = useState<number>(210);
  const [customBpm, setCustomBpm] = useState<number>(118);

  // Commercial Ad Library & Management state
  const [showAdLibraryModal, setShowAdLibraryModal] = useState<boolean>(false);
  const [adLibrarySearch, setAdLibrarySearch] = useState<string>("");
  const [adCategoryFilter, setAdCategoryFilter] = useState<string>("ALL");
  const [auditioningAdId, setAuditioningAdId] = useState<string | null>(null);
  const [playingAdIndex, setPlayingAdIndex] = useState<number | null>(null);

  // Custom Commercial Ad Modal state
  const [showCustomAdModal, setShowCustomAdModal] = useState<boolean>(false);
  const [customAdSponsor, setCustomAdSponsor] = useState<string>("");
  const [customAdHeadline, setCustomAdHeadline] = useState<string>("");
  const [customAdCopy, setCustomAdCopy] = useState<string>("");
  const [customAdCta, setCustomAdCta] = useState<string>("");
  const [customAdDuration, setCustomAdDuration] = useState<number>(30);
  const [customAdAudioUrl, setCustomAdAudioUrl] = useState<string>("");
  const [customAdFileName, setCustomAdFileName] = useState<string>("");

  const handleSaveScript = () => {
    onUpdateScript(segment.id, editedScript);
    setIsEditing(false);
  };

  const handlePlayMusicPreview = (idx: number, track: MusicTrack) => {
    if (playingTrackIndex === idx) {
      stopAllAudioPlayback();
      setPlayingTrackIndex(null);
    } else {
      stopAllAudioPlayback();
      setPlayingTrackIndex(idx);
      playSongAudioClip(track.title, track.bpm || 118, track.audioUrl, () => {
        setPlayingTrackIndex(null);
      });

      // TRIGGER USER INTENT: "While songs starts playing it should convert the TTS the next uplift block"
      if (onPrefetchNextBlock) {
        onPrefetchNextBlock("seg-3");
      }
    }
  };

  const handleAuditionLibrarySong = (song: SongLibraryItem) => {
    if (auditioningSongId === song.id) {
      stopAllAudioPlayback();
      setAuditioningSongId(null);
    } else {
      stopAllAudioPlayback();
      setAuditioningSongId(song.id);
      playSongAudioClip(song.title, song.bpm, song.audioUrl, () => {
        setAuditioningSongId(null);
      });
    }
  };

  const handleRemoveTrack = (trackIdx: number) => {
    if (!segment.musicTracks || !onUpdateMusicTracks) return;
    const updated = segment.musicTracks.filter((_, i) => i !== trackIdx);
    onUpdateMusicTracks(segment.id, updated);
  };

  const handleAddSongFromLibrary = (song: SongLibraryItem) => {
    if (!onUpdateMusicTracks) return;
    const currentTracks = segment.musicTracks ? [...segment.musicTracks] : [];
    const newTrack: MusicTrack = {
      title: song.title,
      artist: song.artist,
      genre: song.genre,
      bpm: song.bpm,
      durationSeconds: song.durationSeconds,
      introRampSeconds: song.introRampSeconds,
      outroFadeSeconds: song.outroFadeSeconds,
      transitionType: song.transitionType,
      audioUrl: song.audioUrl,
      previewUrl: song.previewUrl
    };
    onUpdateMusicTracks(segment.id, [...currentTracks, newTrack]);
    setShowLibraryModal(false);
    stopAllAudioPlayback();
    setAuditioningSongId(null);

    // Trigger next block prefetch
    if (onPrefetchNextBlock) {
      onPrefetchNextBlock("seg-3");
    }
  };

  const handleAddCustomTrack = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customTitle || !customArtist || !onUpdateMusicTracks) return;
    const currentTracks = segment.musicTracks ? [...segment.musicTracks] : [];
    const newTrack: MusicTrack = {
      title: customTitle,
      artist: customArtist,
      genre: customGenre,
      bpm: customBpm,
      durationSeconds: customDuration,
      introRampSeconds: 10,
      outroFadeSeconds: 8,
      transitionType: "Crossfade Segue"
    };
    onUpdateMusicTracks(segment.id, [...currentTracks, newTrack]);
    setShowCustomTrackModal(false);
    setCustomTitle("");
    setCustomArtist("");

    if (onPrefetchNextBlock) {
      onPrefetchNextBlock("seg-3");
    }
  };

  // --- COMMERCIAL AD HANDLERS ---
  const handleAuditionLibraryAd = (ad: AdLibraryItem) => {
    if (auditioningAdId === ad.id) {
      stopAllAudioPlayback();
      setAuditioningAdId(null);
    } else {
      stopAllAudioPlayback();
      setAuditioningAdId(ad.id);
      SoundFX.playNewsChime();

      playCommercialAdAudioClip(ad, () => {
        setAuditioningAdId(null);
      });
    }
  };

  const handleAddAdFromLibrary = (ad: AdLibraryItem) => {
    if (!onUpdateCommercialAds) return;
    const currentAds = segment.commercialAds ? [...segment.commercialAds] : [];
    const newAd: CommercialAd = {
      sponsor: ad.sponsor,
      headline: ad.headline,
      copy: ad.copy,
      callToAction: ad.callToAction,
      durationSeconds: ad.durationSeconds,
      audioUrl: ad.audioUrl
    };
    onUpdateCommercialAds(segment.id, [...currentAds, newAd]);
    setShowAdLibraryModal(false);
    stopAllAudioPlayback();
    setAuditioningAdId(null);
  };

  const handleRemoveAd = (adIdx: number) => {
    if (!segment.commercialAds || !onUpdateCommercialAds) return;
    const updated = segment.commercialAds.filter((_, i) => i !== adIdx);
    onUpdateCommercialAds(segment.id, updated);
  };

  const handlePlayAdPreview = (idx: number, ad: CommercialAd) => {
    if (playingAdIndex === idx) {
      stopAllAudioPlayback();
      setPlayingAdIndex(null);
    } else {
      stopAllAudioPlayback();
      setPlayingAdIndex(idx);
      SoundFX.playNewsChime();

      playCommercialAdAudioClip(ad, () => {
        setPlayingAdIndex(null);
      });
    }
  };

  const handleAddCustomAd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customAdSponsor || !customAdHeadline || !onUpdateCommercialAds) return;
    const currentAds = segment.commercialAds ? [...segment.commercialAds] : [];
    const newAd: CommercialAd = {
      sponsor: customAdSponsor,
      headline: customAdHeadline,
      copy: customAdCopy || customAdHeadline,
      callToAction: customAdCta || "Visit your nearest outlet today!",
      durationSeconds: customAdDuration || 30,
      audioUrl: customAdAudioUrl || undefined
    };
    onUpdateCommercialAds(segment.id, [...currentAds, newAd]);
    setShowCustomAdModal(false);
    setCustomAdSponsor("");
    setCustomAdHeadline("");
    setCustomAdCopy("");
    setCustomAdCta("");
    setCustomAdAudioUrl("");
    setCustomAdFileName("");
  };

  const getSegmentTheme = () => {
    switch (segment.segmentType) {
      case "STATION_ID_WEATHER":
        return {
          badgeBg: "bg-blue-600/20 border-blue-500/40 text-blue-400",
          titleColor: "text-blue-400",
          typeLabel: "Type: Voice / Sweeper",
          accentColor: "blue"
        };
      case "MUSIC_TRANSITION":
        return {
          badgeBg: "bg-indigo-600/20 border-indigo-500/40 text-indigo-400",
          titleColor: "text-indigo-400",
          typeLabel: "Type: Dual Hit Segue",
          accentColor: "indigo"
        };
      case "RJ_BANTER":
        return {
          badgeBg: "bg-purple-600/20 border-purple-500/40 text-purple-400",
          titleColor: "text-purple-400",
          typeLabel: "Type: Voice / Interactive Banter",
          accentColor: "purple"
        };
      case "COMMERCIAL_BREAK":
        return {
          badgeBg: "bg-amber-600/20 border-amber-500/40 text-amber-400",
          titleColor: "text-amber-400",
          typeLabel: "Type: Commercial Cluster",
          accentColor: "amber"
        };
      case "SONG_OUTRO":
        return {
          badgeBg: "bg-emerald-600/20 border-emerald-500/40 text-emerald-400",
          titleColor: "text-emerald-400",
          typeLabel: "Type: Voice / Station Close",
          accentColor: "emerald"
        };
      default:
        return {
          badgeBg: "bg-slate-700/20 border-slate-600/40 text-slate-400",
          titleColor: "text-slate-300",
          typeLabel: "Segment",
          accentColor: "slate"
        };
    }
  };

  const theme = getSegmentTheme();

  // Helper to format seconds
  const formatDuration = (seconds?: number) => {
    if (!seconds) return "0:00";
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs < 10 ? "0" : ""}${secs}`;
  };

  // Filter song library
  const filteredLibrary = PREDEFINED_SONG_LIBRARY.filter((song) => {
    const matchesSearch = 
      song.title.toLowerCase().includes(librarySearch.toLowerCase()) ||
      song.artist.toLowerCase().includes(librarySearch.toLowerCase()) ||
      song.albumOrSource.toLowerCase().includes(librarySearch.toLowerCase());
    
    if (libraryGenreFilter === "ALL") return matchesSearch;
    if (libraryGenreFilter === "COKE_STUDIO") return matchesSearch && song.albumOrSource.includes("Coke Studio");
    if (libraryGenreFilter === "INDIE") return matchesSearch && song.genre.includes("Indie");
    if (libraryGenreFilter === "SUFI") return matchesSearch && (song.genre.includes("Sufi") || song.genre.includes("Qawwali"));
    if (libraryGenreFilter === "CLASSIC") return matchesSearch && song.genre.includes("Classic");
    return matchesSearch;
  });

  // Filter commercial ad library
  const filteredAdLibrary = PREDEFINED_AD_LIBRARY.filter((ad) => {
    const matchesSearch =
      ad.sponsor.toLowerCase().includes(adLibrarySearch.toLowerCase()) ||
      ad.headline.toLowerCase().includes(adLibrarySearch.toLowerCase()) ||
      ad.copy.toLowerCase().includes(adLibrarySearch.toLowerCase()) ||
      ad.callToAction.toLowerCase().includes(adLibrarySearch.toLowerCase());

    if (adCategoryFilter === "ALL") return matchesSearch;
    return matchesSearch && ad.category === adCategoryFilter;
  });

  return (
    <div
      id={`segment-card-${segment.segmentIndex}`}
      className={`rounded-2xl border transition-all duration-200 overflow-hidden shadow-xl ${
        isSelected
          ? "border-blue-500 bg-slate-900/90 ring-2 ring-blue-500/20"
          : "border-slate-800 bg-slate-950/70 hover:border-slate-700"
      }`}
    >
      {/* Segment Header */}
      <div className="p-4 sm:p-5 border-b border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-3">
          {/* Segment Number Badge */}
          <div className="flex items-center justify-center w-8 h-8 rounded-xl font-mono font-bold text-xs bg-slate-800 border border-slate-700 text-slate-200 shrink-0">
            0{segment.segmentIndex}
          </div>

          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-bold text-white text-base flex items-center gap-2">
                <span>{segment.title}</span>
              </h3>
              <span className={`text-[10px] font-mono px-2 py-0.5 rounded-full border ${theme.badgeBg}`}>
                {theme.typeLabel}
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5 font-medium">{segment.subtitle}</p>
          </div>
        </div>

        {/* Time Stamp & Duration */}
        <div className="flex items-center gap-3 self-end sm:self-center font-mono">
          <div className="flex items-center gap-1.5 text-xs text-slate-300 bg-slate-900 border border-slate-800 px-3 py-1.5 rounded-xl">
            <Clock className="w-3.5 h-3.5 text-blue-400" />
            <span className="text-blue-300 font-bold">
              {segment.startTimeFormatted} - {segment.endTimeFormatted}
            </span>
            <span className="text-slate-500">•</span>
            <span className="text-slate-400 font-semibold">{formatDuration(segment.durationSeconds)}</span>
          </div>

          {/* Voice Track Playback / Stop Button */}
          {segment.spokenScript && (
            <button
              id={`play-btn-seg-${segment.segmentIndex}`}
              type="button"
              onClick={() => {
                if (isPlaying) {
                  onStopSpeech();
                } else {
                  setUpliftError(null);
                  onPlaySpeech(segment.id, segment.spokenScript || "");
                }
              }}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition shadow-lg ${
                isPlaying
                  ? "bg-rose-600 hover:bg-rose-700 text-white animate-pulse"
                  : "bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white hover:scale-105"
              }`}
            >
              {isPlaying ? (
                <>
                  <Square className="w-3.5 h-3.5 fill-current" />
                  <span>Stop Voice</span>
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>Play Urdu AI Voice</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Segment Body Details */}
      <div className="p-4 sm:p-5 space-y-4">
        {/* SPOKEN VOICE SCRIPT SECTION */}
        {segment.spokenScript && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Mic className="w-4 h-4 text-emerald-400" />
                <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
                  On-Air Spoken Urdu & English Script
                </span>
              </div>

              <button
                type="button"
                onClick={() => {
                  if (isEditing) {
                    handleSaveScript();
                  } else {
                    setEditedScript(segment.spokenScript || "");
                    setIsEditing(true);
                  }
                }}
                className="flex items-center gap-1 text-xs text-blue-400 hover:text-blue-300 font-medium px-2 py-0.5 rounded hover:bg-blue-950/40 transition"
              >
                {isEditing ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                    <span className="text-emerald-400 font-bold">Save Script</span>
                  </>
                ) : (
                  <>
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Edit Script</span>
                  </>
                )}
              </button>
            </div>

            {/* Uplift AI Error Alert (RED) */}
            {upliftError && (
              <div 
                id={`uplift-error-seg-${segment.segmentIndex}`}
                role="alert"
                className="p-3.5 bg-red-950/90 border-2 border-red-500 rounded-xl text-xs text-red-100 flex items-start justify-between gap-3 shadow-lg shadow-red-950/60 animate-in fade-in"
              >
                <div className="flex items-start gap-2.5">
                  <div className="p-1 rounded bg-red-900 border border-red-500 text-red-200 shrink-0 mt-0.5">
                    <AlertCircle className="w-4 h-4 text-red-300" />
                  </div>
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="bg-red-500 text-black font-black text-[9px] px-1.5 py-0.2 rounded uppercase">
                        UPLIFT ERROR
                      </span>
                      <span className="font-bold text-red-300 text-xs uppercase tracking-wider">
                        Synthesis Failed
                      </span>
                    </div>
                    <p className="font-mono text-red-100 text-xs leading-relaxed select-text pt-0.5">
                      {upliftError}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setUpliftError(null)}
                  className="text-red-400 hover:text-white text-xs px-2 py-1 rounded hover:bg-red-900/60 transition shrink-0"
                >
                  Dismiss
                </button>
              </div>
            )}

            {isEditing ? (
              <textarea
                value={editedScript}
                onChange={(e) => setEditedScript(e.target.value)}
                rows={5}
                className="w-full bg-slate-900 border border-slate-700 rounded-xl p-3 text-sm text-slate-100 font-sans leading-relaxed focus:outline-none focus:border-blue-500 select-text"
              />
            ) : (
              <div className="bg-slate-900/60 border border-slate-800/80 rounded-xl p-3.5 sm:p-4 space-y-2 select-text">
                {segment.spokenScript.split("\n").map((line, idx) => {
                  const trimmed = line.trim();
                  if (!trimmed) return null;

                  // Remove SFX text and badges from the UI as requested
                  if (trimmed.startsWith("[SFX:") || trimmed.startsWith("[Sound Effect:") || trimmed.startsWith("[sfx:")) {
                    return null;
                  }
                  if (trimmed.startsWith("[Bed:") || trimmed.startsWith("[Audio Bed:")) {
                    return (
                      <div
                        key={idx}
                        className="inline-flex items-center gap-1.5 text-[11px] font-mono font-bold text-purple-400 bg-purple-950/40 border border-purple-800/50 px-2.5 py-0.5 rounded-md mr-2"
                      >
                        <Sliders className="w-3 h-3 text-purple-400" />
                        <span>{trimmed}</span>
                      </div>
                    );
                  }
                  if (trimmed.startsWith("[Roman Urdu:")) {
                    const cleanRoman = trimmed.replace(/\[Roman Urdu:\s*"?|"?\]/gi, '').replace(/\[SFX:[^\]]*\]/gi, '').trim();
                    if (!cleanRoman) return null;
                    return (
                      <div
                        key={idx}
                        className="p-2 rounded-lg bg-slate-900/60 border border-slate-800 text-xs font-mono text-slate-300 leading-relaxed"
                      >
                        <span className="text-emerald-400 font-bold mr-1.5">[Roman Urdu]:</span>
                        <span>{cleanRoman}</span>
                      </div>
                    );
                  }
                  
                  // Clean any inline SFX text
                  const cleanedText = trimmed.replace(/\[SFX:[^\]]*\]/gi, '').trim();
                  if (!cleanedText) return null;

                  // Check if line contains Urdu Nastaliq characters
                  const hasUrdu = /[\u0600-\u06FF]/.test(cleanedText);
                  return (
                    <p 
                      key={idx} 
                      dir={hasUrdu ? "rtl" : "ltr"}
                      className={`text-sm leading-relaxed select-text ${
                        hasUrdu 
                          ? "text-emerald-100 font-medium text-right text-base leading-loose" 
                          : "text-slate-300 italic"
                      }`}
                    >
                      {cleanedText.startsWith('"') ? cleanedText : `"${cleanedText.replace(/^"|"$/g, '')}"`}
                    </p>
                  );
                })}
              </div>
            )}

            {/* Delivery cue tag */}
            {segment.hostNotes && (
              <div className="pt-1 text-[11px] font-mono text-slate-400 flex items-center gap-1.5">
                <span className="text-blue-400 font-semibold">CUE:</span>
                <span>{segment.hostNotes}</span>
              </div>
            )}
          </div>
        )}

        {/* INTERACTIVE MUSIC TRACK ROTATION (Segment 2) */}
        {segment.segmentType === "MUSIC_TRANSITION" && (
          <div className="space-y-4">
            {/* Top Toolbar: Pre-conversion alert + Add Song buttons */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-2.5 bg-indigo-950/30 border border-indigo-900/40 rounded-xl">
              <div className="flex items-center gap-2">
                <Music className="w-4 h-4 text-indigo-400 shrink-0" />
                <div>
                  <span className="text-xs font-bold text-indigo-300">
                    Interactive Music Rotation ({segment.musicTracks?.length || 0} Songs)
                  </span>
                  <p className="text-[10px] text-slate-400">
                    Add or remove tracks from the Urdu/Pakistani Hit library.
                  </p>
                </div>
              </div>

              {/* Background Uplift TTS pre-conversion status indicator */}
              <div className="flex items-center gap-2">
                {isNextUpliftConverted ? (
                  <span className="inline-flex items-center gap-1 text-[10px] font-mono bg-emerald-950/80 border border-emerald-700/60 text-emerald-300 px-2 py-0.5 rounded-md">
                    <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                    Uplift AI Seg 03 Ready
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[10px] font-mono bg-purple-950/80 border border-purple-700/60 text-purple-300 px-2 py-0.5 rounded-md">
                    <Sparkles className="w-3 h-3 text-purple-400 animate-spin" />
                    Auto-Prefetching Seg 03 TTS...
                  </span>
                )}

                <button
                  type="button"
                  onClick={() => setShowLibraryModal(true)}
                  className="flex items-center gap-1 px-2.5 py-1 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-semibold shadow transition"
                >
                  <ListPlus className="w-3.5 h-3.5" />
                  <span>Add from Library</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowCustomTrackModal(true)}
                  className="flex items-center gap-1 px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-xs font-semibold border border-slate-700 transition"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Custom Track</span>
                </button>
              </div>
            </div>

            {/* List of Tracks in Current Block */}
            <div className="flex flex-col gap-2">
              {segment.musicTracks && segment.musicTracks.length > 0 ? (
                segment.musicTracks.map((track, idx) => (
                  <div
                    key={idx}
                    className={`flex flex-col sm:flex-row sm:items-center justify-between p-3 rounded-xl border transition-all ${
                      playingTrackIndex === idx
                        ? "bg-indigo-950/60 border-indigo-500 shadow-md ring-1 ring-indigo-400"
                        : "bg-slate-900/80 border-slate-800 hover:border-slate-700"
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => handlePlayMusicPreview(idx, track)}
                        className={`w-7 h-7 rounded-lg flex items-center justify-center transition shadow ${
                          playingTrackIndex === idx
                            ? "bg-red-500 text-white animate-pulse"
                            : "bg-indigo-600/30 hover:bg-indigo-600 text-indigo-300 hover:text-white border border-indigo-500/40"
                        }`}
                        title="Preview music beat & prefetch next Uplift block"
                      >
                        {playingTrackIndex === idx ? (
                          <Square className="w-3.5 h-3.5 fill-current" />
                        ) : (
                          <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                        )}
                      </button>

                      <div>
                        <p className="text-sm text-slate-100 font-semibold flex items-center gap-2">
                          <span>{track.title}</span>
                          <span className="text-xs text-slate-400 font-normal">— {track.artist}</span>
                          {track.genre && (
                            <span className="text-[9px] font-mono bg-slate-800 text-slate-400 px-1.5 py-0.2 rounded border border-slate-700">
                              {track.genre}
                            </span>
                          )}
                        </p>
                        {track.transitionType && (
                          <p className="text-[10px] text-slate-500 font-mono mt-0.5">
                            Segue: {track.transitionType}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-3 font-mono text-xs text-slate-400 self-end sm:self-center mt-2 sm:mt-0">
                      <span className="text-slate-300 font-semibold">{formatDuration(resolveRealTrackDuration(track.audioUrl || track.title, track.durationSeconds || 180))}</span>
                      <span className="text-slate-600">|</span>
                      <span className="text-indigo-400">{track.bpm || 120} BPM</span>
                      <span className="text-slate-600">|</span>
                      <span className="text-slate-500">Ramp :{track.introRampSeconds || 10}s</span>

                      {/* Delete Track Button */}
                      <button
                        type="button"
                        onClick={() => handleRemoveTrack(idx)}
                        className="p-1 rounded hover:bg-red-950/60 text-slate-500 hover:text-red-400 border border-transparent hover:border-red-800/60 transition ml-2"
                        title="Remove track from block"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              ) : (
                <div className="p-4 bg-slate-900/40 border border-dashed border-slate-800 rounded-xl text-center text-xs text-slate-500">
                  No music tracks queued. Click "Add from Library" to pick Pakistani hits!
                </div>
              )}
            </div>

            {segment.transitionDescription && (
              <div className="text-xs font-mono text-slate-400 bg-slate-900/40 p-2.5 rounded-lg border border-slate-800 flex items-center gap-2">
                <Layers className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                <span><strong className="text-slate-300">Station Mix Directive:</strong> {segment.transitionDescription}</span>
              </div>
            )}
          </div>
        )}

        {/* INTERACTIVE COMMERCIAL AD BREAK (Segment 4) */}
        {(segment.segmentType === "COMMERCIAL_BREAK" || (segment.commercialAds && segment.commercialAds.length > 0)) && (
          <div className="space-y-3">
            {/* Ad Break Top Toolbar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-2.5 bg-amber-950/30 border border-amber-900/40 rounded-xl">
              <div className="flex items-center gap-2">
                <Megaphone className="w-4 h-4 text-amber-400 shrink-0" />
                <div>
                  <span className="text-xs font-bold text-amber-300">
                    Commercial Ad Playlist ({segment.commercialAds?.length || 0} Ad Spots)
                  </span>
                  <p className="text-[10px] text-slate-400">
                    Add or remove commercial audio spots from the Pakistani Brand Ad library.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowAdLibraryModal(true)}
                  className="flex items-center gap-1 px-2.5 py-1 bg-amber-600 hover:bg-amber-500 text-white rounded-lg text-xs font-semibold shadow transition"
                >
                  <ListPlus className="w-3.5 h-3.5" />
                  <span>Add from Library</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowCustomAdModal(true)}
                  className="flex items-center gap-1 px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-xs font-semibold border border-slate-700 transition"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Custom Ad</span>
                </button>
              </div>
            </div>

            {/* List of Ads in Current Block (Matching Music Track Rows) */}
            <div className="flex flex-col gap-2">
              {segment.commercialAds && segment.commercialAds.length > 0 ? (
                segment.commercialAds.map((ad, idx) => {
                  const isAdPlaying = playingAdIndex === idx;
                  const fileName = ad.audioUrl ? ad.audioUrl.split("/").pop() : "ad-spot.mp3";

                  return (
                    <div
                      key={idx}
                      className={`flex flex-col sm:flex-row sm:items-center justify-between p-3 rounded-xl border transition-all ${
                        isAdPlaying
                          ? "bg-amber-950/60 border-amber-500 shadow-md ring-1 ring-amber-400"
                          : "bg-slate-900/80 border-slate-800 hover:border-slate-700"
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => handlePlayAdPreview(idx, ad)}
                          className={`w-7 h-7 rounded-lg flex items-center justify-center transition shadow ${
                            isAdPlaying
                              ? "bg-red-500 text-white animate-pulse"
                              : "bg-amber-600/30 hover:bg-amber-600 text-amber-300 hover:text-white border border-amber-500/40"
                          }`}
                          title="Preview commercial ad audio spot"
                        >
                          {isAdPlaying ? (
                            <Square className="w-3.5 h-3.5 fill-current" />
                          ) : (
                            <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                          )}
                        </button>

                        <div>
                          <p className="text-sm text-slate-100 font-semibold flex items-center gap-2">
                            <span>{ad.sponsor}</span>
                            {fileName && (
                              <span className="text-xs text-amber-400/90 font-mono font-normal">
                                🎵 {fileName}
                              </span>
                            )}
                          </p>
                          {ad.headline && (
                            <p className="text-[11px] text-slate-400 line-clamp-1 mt-0.5">
                              {ad.headline}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-3 font-mono text-xs text-slate-400 self-end sm:self-center mt-2 sm:mt-0">
                        <span className="text-slate-300 font-semibold">{formatDuration(resolveRealAdDuration(ad.audioUrl || ad.sponsor, ad.durationSeconds || 30))}</span>
                        <span className="text-slate-600">|</span>
                        <span className="text-amber-400">Audio Spot</span>
                        <span className="text-slate-600">|</span>
                        <span className="text-slate-500">Spot 0{idx + 1}</span>

                        {/* Delete Ad Button */}
                        <button
                          type="button"
                          onClick={() => handleRemoveAd(idx)}
                          className="p-1 rounded hover:bg-red-950/60 text-slate-500 hover:text-red-400 border border-transparent hover:border-red-800/60 transition ml-2"
                          title="Remove ad spot from block"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="p-4 bg-slate-900/40 border border-dashed border-slate-800 rounded-xl text-center text-xs text-slate-500">
                  No commercial ad spots queued. Click "Add from Library" to pick brand spots!
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* PREDEFINED SONG LIBRARY MODAL */}
      {showLibraryModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fadeIn">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-2xl max-h-[85vh] flex flex-col shadow-2xl overflow-hidden">
            {/* Modal Header */}
            <div className="p-4 border-b border-slate-800 flex items-center justify-between bg-slate-950/80">
              <div className="flex items-center gap-2">
                <Disc className="w-5 h-5 text-indigo-400 animate-spin" />
                <div>
                  <h3 className="text-sm font-bold text-white uppercase tracking-wider">
                    Pakistani & Urdu Radio Hit Library
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Select a track to add to Segment 02 Music Rotation
                  </p>
                </div>
              </div>
              <button
                onClick={() => {
                  stopMusicPlayback();
                  setShowLibraryModal(false);
                }}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Filter and Search Bar */}
            <div className="p-3 border-b border-slate-800 bg-slate-900/50 flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-500" />
                <input
                  type="text"
                  placeholder="Search song title, artist, Coke Studio..."
                  value={librarySearch}
                  onChange={(e) => setLibrarySearch(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg pl-9 pr-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                />
              </div>
              <div className="flex items-center gap-1 overflow-x-auto text-[11px]">
                {["ALL", "COKE_STUDIO", "INDIE", "SUFI", "CLASSIC"].map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setLibraryGenreFilter(cat)}
                    className={`px-2 py-1 rounded-md font-mono font-medium transition ${
                      libraryGenreFilter === cat
                        ? "bg-indigo-600 text-white"
                        : "bg-slate-800 text-slate-400 hover:text-white"
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            {/* Song List */}
            <div className="flex-1 overflow-y-auto p-3 space-y-2 divide-y divide-slate-800/50">
              {filteredLibrary.map((song) => (
                <div
                  key={song.id}
                  className="pt-2 first:pt-0 flex items-center justify-between p-2 rounded-xl hover:bg-slate-800/60 transition group"
                >
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => handleAuditionLibrarySong(song)}
                      className={`w-8 h-8 rounded-lg flex items-center justify-center text-white shadow transition shrink-0 ${
                        auditioningSongId === song.id
                          ? "bg-red-500 ring-2 ring-red-400 animate-pulse"
                          : `bg-gradient-to-br ${song.coverAccent || "from-indigo-600 to-purple-700"} hover:scale-105`
                      }`}
                      title={auditioningSongId === song.id ? "Stop Audition" : "Audition Audio Clip"}
                    >
                      {auditioningSongId === song.id ? (
                        <Square className="w-3.5 h-3.5 fill-current" />
                      ) : (
                        <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                      )}
                    </button>
                    <div>
                      <h4 className="text-xs font-bold text-slate-100 group-hover:text-indigo-300 transition flex items-center gap-1.5">
                        <span>{song.title}</span>
                        {auditioningSongId === song.id && (
                          <span className="text-[9px] font-mono text-indigo-300 bg-indigo-950 px-1 py-0.2 rounded border border-indigo-700 animate-pulse">
                            Playing Clip...
                          </span>
                        )}
                      </h4>
                      <p className="text-[11px] text-slate-400">
                        {song.artist} <span className="text-slate-600">• {song.albumOrSource}</span>
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="text-right font-mono text-[11px] text-slate-400 hidden sm:block">
                      <span className="text-slate-200 font-semibold">{formatDuration(song.durationSeconds)}</span>
                      <span className="text-slate-600 mx-1">|</span>
                      <span className="text-indigo-400">{song.bpm} BPM</span>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleAddSongFromLibrary(song)}
                      className="flex items-center gap-1 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-semibold shadow transition"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Queue</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Footer */}
            <div className="p-3 border-t border-slate-800 bg-slate-950 flex items-center justify-between text-xs text-slate-400 font-mono">
              <span>{filteredLibrary.length} Pakistani radio tracks available</span>
              <button
                type="button"
                onClick={() => {
                  stopMusicPlayback();
                  setShowLibraryModal(false);
                }}
                className="px-3 py-1 bg-slate-800 text-slate-300 rounded hover:bg-slate-700"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CUSTOM SONG MODAL */}
      {showCustomTrackModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fadeIn">
          <form
            onSubmit={handleAddCustomTrack}
            className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-md p-5 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-2">
              <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
                <Music className="w-4 h-4 text-indigo-400" />
                Add Custom Music Track
              </h3>
              <button
                type="button"
                onClick={() => setShowCustomTrackModal(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-400 mb-1 font-semibold">Track Title</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Woh Humsafar Tha"
                  value={customTitle}
                  onChange={(e) => setCustomTitle(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2 text-white focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-slate-400 mb-1 font-semibold">Artist / Band</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Qurat-ul-Ain Balouch (QB)"
                  value={customArtist}
                  onChange={(e) => setCustomArtist(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2 text-white focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-slate-400 mb-1 font-semibold">Duration (Seconds)</label>
                  <input
                    type="number"
                    min="30"
                    max="600"
                    value={customDuration}
                    onChange={(e) => setCustomDuration(Number(e.target.value))}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2 text-white focus:outline-none focus:border-indigo-500 font-mono"
                  />
                </div>

                <div>
                  <label className="block text-slate-400 mb-1 font-semibold">Tempo (BPM)</label>
                  <input
                    type="number"
                    min="60"
                    max="180"
                    value={customBpm}
                    onChange={(e) => setCustomBpm(Number(e.target.value))}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2 text-white focus:outline-none focus:border-indigo-500 font-mono"
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setShowCustomTrackModal(false)}
                className="px-3 py-1.5 bg-slate-800 text-slate-300 rounded-lg text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-semibold"
              >
                Add Track
              </button>
            </div>
          </form>
        </div>
      )}

      {/* PREDEFINED COMMERCIAL AD LIBRARY MODAL */}
      {showAdLibraryModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fadeIn">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-2xl max-h-[85vh] flex flex-col shadow-2xl overflow-hidden">
            {/* Modal Header */}
            <div className="p-4 border-b border-slate-800 flex items-center justify-between bg-slate-950/80">
              <div className="flex items-center gap-2">
                <Megaphone className="w-5 h-5 text-amber-400" />
                <div>
                  <h3 className="text-sm font-bold text-white uppercase tracking-wider">
                    Pakistani Commercial Ad & Spot Library
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Select authentic brand audio spots to queue in Segment 04 Commercial Break
                  </p>
                </div>
              </div>
              <button
                onClick={() => {
                  stopCommercialAdPlayback();
                  stopVoiceTrackSpeech();
                  setAuditioningAdId(null);
                  setShowAdLibraryModal(false);
                }}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Filter and Search Bar */}
            <div className="p-3 border-b border-slate-800 bg-slate-900/50 flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-500" />
                <input
                  type="text"
                  placeholder="Search brand sponsor, audio file (e.g. Tapal, Bykea, Shan, Foodpanda)..."
                  value={adLibrarySearch}
                  onChange={(e) => setAdLibrarySearch(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg pl-9 pr-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-500"
                />
              </div>
              <div className="flex items-center gap-1 overflow-x-auto text-[11px]">
                {["ALL", "Tea & Beverages", "Telecom & Data", "Fintech & Banking", "Ride Hailing & Delivery", "FMCG & Food"].map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setAdCategoryFilter(cat)}
                    className={`px-2.5 py-1 rounded-md font-mono font-medium whitespace-nowrap transition ${
                      adCategoryFilter === cat
                        ? "bg-amber-600 text-white"
                        : "bg-slate-800 text-slate-400 hover:text-white"
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            {/* Ad List */}
            <div className="flex-1 overflow-y-auto p-3 space-y-2 divide-y divide-slate-800/50">
              {filteredAdLibrary.map((ad) => {
                const isAuditioning = auditioningAdId === ad.id;

                return (
                  <div
                    key={ad.id}
                    className="pt-2 first:pt-0 flex items-center justify-between p-2 rounded-xl hover:bg-slate-800/60 transition group"
                  >
                    <div className="flex items-center gap-3 flex-1 min-w-0">
                      <button
                        type="button"
                        onClick={() => handleAuditionLibraryAd(ad)}
                        className={`w-8 h-8 rounded-lg flex items-center justify-center text-white shadow transition shrink-0 ${
                          isAuditioning
                            ? "bg-red-500 ring-2 ring-red-400 animate-pulse"
                            : `bg-gradient-to-br ${ad.coverAccent || "from-amber-600 to-orange-700"} hover:scale-105`
                        }`}
                        title={isAuditioning ? "Stop Audition" : "Audition Audio Spot"}
                      >
                        {isAuditioning ? (
                          <Square className="w-3.5 h-3.5 fill-current" />
                        ) : (
                          <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                        )}
                      </button>
                      <div className="min-w-0 flex-1">
                        <h4 className="text-xs font-bold text-slate-100 group-hover:text-amber-300 transition flex items-center gap-1.5 truncate">
                          <span>{ad.sponsor}</span>
                          <span className="text-[9px] font-mono text-amber-400 bg-amber-950/80 px-1.5 py-0.2 rounded border border-amber-700/60 shrink-0">
                            {ad.fileName}
                          </span>
                          {isAuditioning && (
                            <span className="text-[9px] font-mono text-amber-300 bg-amber-950 px-1 py-0.2 rounded border border-amber-700 animate-pulse shrink-0">
                              Playing Clip...
                            </span>
                          )}
                        </h4>
                        <p className="text-[11px] text-slate-400 truncate">
                          {ad.tagline || ad.headline} <span className="text-slate-600">• {ad.category}</span>
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0 ml-2">
                      <div className="text-right font-mono text-[11px] text-slate-400 hidden sm:block">
                        <span className="text-slate-200 font-semibold">{formatDuration(ad.durationSeconds || 30)}</span>
                        <span className="text-slate-600 mx-1">|</span>
                        <span className="text-amber-400">Audio Spot</span>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleAddAdFromLibrary(ad)}
                        className="flex items-center gap-1 px-3 py-1.5 bg-amber-600 hover:bg-amber-500 text-white rounded-lg text-xs font-semibold shadow transition"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Queue</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Footer */}
            <div className="p-3 border-t border-slate-800 bg-slate-950 flex items-center justify-between text-xs text-slate-400 font-mono">
              <span>{filteredAdLibrary.length} Pakistani brand ad spots available</span>
              <button
                type="button"
                onClick={() => {
                  stopCommercialAdPlayback();
                  stopVoiceTrackSpeech();
                  setAuditioningAdId(null);
                  setShowAdLibraryModal(false);
                }}
                className="px-3 py-1 bg-slate-800 text-slate-300 rounded hover:bg-slate-700"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CUSTOM AD MODAL */}
      {showCustomAdModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fadeIn">
          <form
            onSubmit={handleAddCustomAd}
            className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-md p-5 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-2">
              <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
                <Megaphone className="w-4 h-4 text-amber-400" />
                Add Custom Commercial Ad
              </h3>
              <button
                type="button"
                onClick={() => setShowCustomAdModal(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-400 mb-1 font-semibold">Sponsor / Brand Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Meezan Bank, Shan Foods, Pakola"
                  value={customAdSponsor}
                  onChange={(e) => setCustomAdSponsor(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2 text-white focus:outline-none focus:border-amber-500"
                />
              </div>

              <div>
                <label className="block text-slate-400 mb-1 font-semibold">Ad Headline / Slogan</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. خالص اور لذیذ، ہمیشہ آپ کے ساتھ"
                  value={customAdHeadline}
                  onChange={(e) => setCustomAdHeadline(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2 text-white focus:outline-none focus:border-amber-500"
                />
              </div>

              <div>
                <label className="block text-slate-400 mb-1 font-semibold">Commercial Script / Copy (Urdu or English)</label>
                <textarea
                  rows={3}
                  required
                  placeholder="e.g. آج ہی وزٹ کریں اور پائیں زبردست ڈسکاؤنٹ افرز! [Roman Urdu: Aaj hi visit karein aur payein zabardast deals!]"
                  value={customAdCopy}
                  onChange={(e) => setCustomAdCopy(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2 text-white focus:outline-none focus:border-amber-500"
                />
              </div>

              <div>
                <label className="block text-slate-400 mb-1 font-semibold">Call To Action (CTA)</label>
                <input
                  type="text"
                  placeholder="e.g. ڈائل کریں 111-222-333 یا وزٹ کریں ویب سائٹ"
                  value={customAdCta}
                  onChange={(e) => setCustomAdCta(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2 text-white focus:outline-none focus:border-amber-500"
                />
              </div>

              <div>
                <label className="block text-slate-400 mb-1 font-semibold">Duration (Seconds)</label>
                <select
                  value={customAdDuration}
                  onChange={(e) => setCustomAdDuration(Number(e.target.value))}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2 text-white focus:outline-none focus:border-amber-500 font-mono"
                >
                  <option value={15}>15 Seconds Spot</option>
                  <option value={30}>30 Seconds Spot</option>
                  <option value={36}>36 Seconds Spot</option>
                  <option value={45}>45 Seconds Spot</option>
                </select>
              </div>

              <div>
                <label className="block text-slate-400 mb-1 font-semibold flex items-center justify-between">
                  <span>Audio Media File (.mp3, .wav, .m4a)</span>
                  {customAdFileName && <span className="text-amber-400 text-[11px] font-mono">{customAdFileName}</span>}
                </label>
                <div className="flex items-center gap-2">
                  <label className="flex-1 flex items-center justify-center gap-2 py-2 px-3 bg-slate-950 hover:bg-slate-900 border border-dashed border-slate-700 hover:border-amber-500 rounded-lg cursor-pointer transition text-slate-300">
                    <Music className="w-4 h-4 text-amber-400" />
                    <span className="truncate">{customAdFileName ? `File: ${customAdFileName}` : "Click to select or upload audio file..."}</span>
                    <input
                      type="file"
                      accept="audio/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) {
                          setCustomAdFileName(file.name);
                          const reader = new FileReader();
                          reader.onload = (event) => {
                            if (event.target?.result) {
                              setCustomAdAudioUrl(event.target.result as string);
                            }
                          };
                          reader.readAsDataURL(file);
                        }
                      }}
                    />
                  </label>
                  {customAdAudioUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        const audio = new Audio(customAdAudioUrl);
                        audio.play().catch(() => {});
                      }}
                      className="px-3 py-2 bg-amber-600/30 hover:bg-amber-600/50 text-amber-300 border border-amber-500/50 rounded-lg flex items-center gap-1"
                      title="Test Audio"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>Test</span>
                    </button>
                  )}
                </div>
                <div className="mt-1 text-[11px] text-slate-500">
                  Or select a standard path (e.g. <span className="font-mono text-slate-400">/ads/foodpanda.mp3</span>)
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setShowCustomAdModal(false)}
                className="px-3 py-1.5 bg-slate-800 text-slate-300 rounded-lg text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 bg-amber-600 hover:bg-amber-500 text-white rounded-lg text-xs font-semibold"
              >
                Add Commercial Ad
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
