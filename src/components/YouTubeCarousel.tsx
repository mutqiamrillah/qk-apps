"use client";

import React, { useEffect, useRef, useState } from "react";
import { Play, ExternalLink, FilePlus2, X, Youtube, Plus, Loader2 } from "lucide-react";
import {
  AppTheme,
  buildYouTubeUrlWithTimestamp,
  extractYouTubeCurrentTimeFromMessage,
} from "@/lib/types";
import { THEME_STYLES } from "@/lib/theme";
import type { YouTubeVideoItem } from "@/app/api/youtube-videos/route";

export interface VideoNotePrefill {
  title: string;
  speaker: string;
  category: string;
  content: string;
  videoId?: string;
  videoUrl?: string;
}

export interface SavedYouTubeChannel {
  id: string;
  name: string;
  url: string;
}

interface YouTubeCarouselProps {
  theme?: AppTheme;
  onCreateNoteFromVideo?: (prefill: VideoNotePrefill) => void;
}

const CHANNELS_STORAGE_KEY = "qk_youtube_channels_v1";
const DEFAULT_CHANNEL: SavedYouTubeChannel = {
  id: "UCZHbLWGrq43F0-5Ef37CpWQ",
  name: "Ustadz Muhammad Nuzul Dzikri",
  url: "https://www.youtube.com/@MuhammadNuzulDzikri/videos",
};

function formatPublishedDate(iso: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  return d.toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function parseChannelInput(raw: string): { type: "id" | "handle"; value: string } | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Direct Channel ID (UC...)
  if (/^UC[a-zA-Z0-9_-]{22}$/.test(trimmed)) {
    return { type: "id", value: trimmed };
  }

  // URL containing /channel/UC...
  const channelUrlMatch = trimmed.match(/youtube\.com\/channel\/(UC[a-zA-Z0-9_-]{22})/i);
  if (channelUrlMatch) {
    return { type: "id", value: channelUrlMatch[1] };
  }

  // URL containing /@handle
  const handleUrlMatch = trimmed.match(/youtube\.com\/@([a-zA-Z0-9._-]{3,50})/i);
  if (handleUrlMatch) {
    return { type: "handle", value: handleUrlMatch[1] };
  }

  // Plain @handle or handle
  const cleanHandle = trimmed.replace(/^@/, "");
  if (/^[a-zA-Z0-9._-]{3,50}$/.test(cleanHandle)) {
    return { type: "handle", value: cleanHandle };
  }

  return null;
}

function buildVideoNotePrefill(
  video: YouTubeVideoItem,
  speakerName: string,
  startSeconds = 0
): VideoNotePrefill {
  const resumeUrl = buildYouTubeUrlWithTimestamp(video.url, startSeconds);
  return {
    title: video.title,
    speaker: speakerName,
    category: "Lectures",
    content: `Sumber Video: [${video.title}](${resumeUrl})\n\n## Intisari Kajian\n- `,
    videoId: video.id,
    videoUrl: resumeUrl,
  };
}

export const YouTubeCarousel: React.FC<YouTubeCarouselProps> = ({
  theme = "light",
  onCreateNoteFromVideo,
}) => {
  const [channels, setChannels] = useState<SavedYouTubeChannel[]>([DEFAULT_CHANNEL]);
  const [activeChannelId, setActiveChannelId] = useState<string>(DEFAULT_CHANNEL.id);
  const [videos, setVideos] = useState<YouTubeVideoItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [unavailable, setUnavailable] = useState(false);
  const [activeVideo, setActiveVideo] = useState<YouTubeVideoItem | null>(null);
  const [modalVideoSeconds, setModalVideoSeconds] = useState(0);
  const modalIframeRef = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    if (!activeVideo) {
      setModalVideoSeconds(0);
      return;
    }
    const handleMessage = (event: MessageEvent) => {
      const t = extractYouTubeCurrentTimeFromMessage(event);
      if (t !== null) {
        setModalVideoSeconds(t);
      }
    };
    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, [activeVideo]);

  // Add custom channel state
  const [showAddChannel, setShowAddChannel] = useState(false);
  const [channelInput, setChannelInput] = useState("");
  const [addingChannel, setAddingChannel] = useState(false);
  const [channelError, setChannelError] = useState("");

  const styles = THEME_STYLES[theme];

  // Load saved custom channels from localStorage
  useEffect(() => {
    if (typeof window === "undefined") return;
    const raw = localStorage.getItem(CHANNELS_STORAGE_KEY);
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const valid = parsed.filter(
            (c: any) =>
              c &&
              typeof c.id === "string" &&
              /^UC[a-zA-Z0-9_-]{22}$/.test(c.id) &&
              typeof c.name === "string" &&
              typeof c.url === "string"
          );
          if (valid.length > 0) {
            setChannels(valid);
            setActiveChannelId(valid[0].id);
          }
        }
      } catch {
        // ignore invalid storage
      }
    }
  }, []);

  const persistChannels = (next: SavedYouTubeChannel[]) => {
    setChannels(next);
    if (typeof window !== "undefined") {
      localStorage.setItem(CHANNELS_STORAGE_KEY, JSON.stringify(next));
    }
  };

  const activeChannel =
    channels.find((c) => c.id === activeChannelId) || channels[0] || DEFAULT_CHANNEL;

  // Fetch videos whenever activeChannelId changes
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setUnavailable(false);

    async function loadVideos() {
      try {
        const res = await fetch(
          `/api/youtube-videos?channelId=${encodeURIComponent(activeChannel.id)}`
        );
        if (!res.ok) throw new Error("Failed to load videos");
        const json = await res.json();
        if (!cancelled) {
          const list = Array.isArray(json?.videos) ? json.videos : [];
          setVideos(list);
          setUnavailable(Boolean(json?.unavailable || list.length === 0));
        }
      } catch {
        if (!cancelled) {
          setVideos([]);
          setUnavailable(true);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadVideos();
    return () => {
      cancelled = true;
    };
  }, [activeChannel.id]);

  const handleAddChannel = async () => {
    setChannelError("");
    const parsed = parseChannelInput(channelInput);
    if (!parsed) {
      setChannelError("Masukkan @handle, link youtube.com/@..., atau Channel ID (UC...).");
      return;
    }

    setAddingChannel(true);
    try {
      const query =
        parsed.type === "id"
          ? `channelId=${encodeURIComponent(parsed.value)}`
          : `handle=${encodeURIComponent(parsed.value)}`;
      const res = await fetch(`/api/youtube-videos?${query}`);
      const json = await res.json();
      if (!res.ok || !json?.channelId || json?.unavailable) {
        throw new Error(json?.error || "Channel YouTube tidak ditemukan atau belum ada video.");
      }

      const newChannel: SavedYouTubeChannel = {
        id: json.channelId,
        name: json.channelTitle || parsed.value,
        url: json.channelUrl || `https://www.youtube.com/channel/${json.channelId}/videos`,
      };

      const exists = channels.some((c) => c.id === newChannel.id);
      const updated = exists ? channels : [...channels, newChannel];
      persistChannels(updated);
      setActiveChannelId(newChannel.id);
      setChannelInput("");
      setShowAddChannel(false);
    } catch (err: any) {
      setChannelError(err?.message || "Gagal menambahkan channel YouTube.");
    } finally {
      setAddingChannel(false);
    }
  };

  const handleRemoveChannel = (channelId: string) => {
    if (channels.length <= 1) return;
    const filtered = channels.filter((c) => c.id !== channelId);
    persistChannels(filtered);
    if (activeChannelId === channelId) {
      setActiveChannelId(filtered[0].id);
    }
  };

  const sectionTitleClasses = {
    light: "text-slate-900",
    sepia: "text-[#423120]",
    dark: "text-white",
    kyutsii: "text-[#4a152b]",
  }[theme];

  const cardBaseClasses = {
    light: "bg-white border-slate-200/80 shadow-sm hover:border-emerald-300 text-slate-900",
    sepia: "bg-[#faf6ee] border-[#ebdcc7] shadow-sm hover:border-[#8c5a2b] text-[#423120]",
    dark: "bg-[#0e2c26] border-[#17443b] shadow-sm hover:border-emerald-500 text-white",
    kyutsii: "bg-[#fff9fb] border-[#fbcfe8] shadow-sm hover:border-pink-400 text-[#4a152b]",
  }[theme];

  const handleCatatVideo = (video: YouTubeVideoItem, startSeconds = 0) => {
    if (!onCreateNoteFromVideo) return;
    setActiveVideo(null);
    onCreateNoteFromVideo(buildVideoNotePrefill(video, activeChannel.name, startSeconds));
  };

  return (
    <section className="mt-5">
      {/* Header Row */}
      <div className="px-5 flex items-center justify-between mb-2">
        <div className="min-w-0 pr-2">
          <h2 className={`text-base font-bold flex items-center gap-1.5 ${sectionTitleClasses}`}>
            <Youtube className="w-4 h-4 text-rose-500 shrink-0" />
            <span>Kajian Terbaru</span>
          </h2>
          <p className="text-[11px] opacity-65 truncate">
            {activeChannel.name}
          </p>
        </div>

        <a
          href={activeChannel.url}
          target="_blank"
          rel="noopener noreferrer"
          className={`text-xs font-semibold flex items-center gap-1 shrink-0 transition ${styles.accentTextHover}`}
        >
          <span>YouTube</span>
          <ExternalLink className="w-3 h-3" />
        </a>
      </div>

      {/* Channel Switcher Pills + Add Channel */}
      <div className="px-5 flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-2.5">
        {channels.map((ch) => {
          const isActive = ch.id === activeChannel.id;
          const canRemove = channels.length > 1 && ch.id !== DEFAULT_CHANNEL.id;
          return (
            <div
              key={ch.id}
              className={`inline-flex items-center shrink-0 rounded-full text-[11px] font-semibold border transition ${
                isActive ? `${styles.primaryBtn} border-transparent` : styles.surfaceMuted
              }`}
            >
              <button
                type="button"
                onClick={() => setActiveChannelId(ch.id)}
                className={`py-1 flex items-center transition active:scale-95 ${
                  canRemove ? "pl-2.5 pr-1" : "px-2.5"
                }`}
              >
                <span className="max-w-[140px] truncate">{ch.name}</span>
              </button>
              {canRemove && (
                <button
                  type="button"
                  onClick={() => handleRemoveChannel(ch.id)}
                  className={`mr-1 w-4 h-4 rounded-full inline-flex items-center justify-center transition active:scale-90 ${
                    isActive
                      ? "hover:bg-white/20 opacity-80 hover:opacity-100"
                      : "hover:bg-rose-500/15 hover:text-rose-600 opacity-55 hover:opacity-100"
                  }`}
                  title={`Hapus ${ch.name}`}
                  aria-label={`Hapus ${ch.name}`}
                >
                  <X className="w-2.5 h-2.5" />
                </button>
              )}
            </div>
          );
        })}

        <button
          type="button"
          onClick={() => {
            setShowAddChannel((prev) => !prev);
            setChannelError("");
          }}
          className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border border-dashed shrink-0 flex items-center gap-1 transition active:scale-95 ${styles.dashedBtn}`}
        >
          <Plus className="w-3 h-3" />
          <span>Channel</span>
        </button>
      </div>

      {/* Inline Add Custom Channel Bar */}
      {showAddChannel && (
        <div className="px-5 mb-3">
          <div className={`p-3 rounded-2xl border space-y-2 animate-in fade-in ${styles.modalBg}`}>
            <p className="text-[11px] font-semibold opacity-80">
              Tambah Channel Kajian YouTube (@handle, URL channel, atau ID `UC...`):
            </p>
            <div className="flex gap-2">
              <input
                type="text"
                value={channelInput}
                onChange={(e) => {
                  setChannelInput(e.target.value);
                  if (channelError) setChannelError("");
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleAddChannel();
                  }
                }}
                placeholder="Contoh: @RumayshoTV atau youtube.com/@..."
                className={`flex-1 px-3 py-1.5 rounded-xl border text-xs focus:outline-none focus:ring-2 ${styles.inputBg} ${styles.ringFocus}`}
              />
              <button
                type="button"
                onClick={handleAddChannel}
                disabled={addingChannel}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition disabled:opacity-50 flex items-center gap-1 ${styles.primaryBtn}`}
              >
                {addingChannel ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Mencari...</span>
                  </>
                ) : (
                  <span>Tambah</span>
                )}
              </button>
            </div>
            {channelError && (
              <p className="text-[11px] text-rose-600 font-medium">{channelError}</p>
            )}
          </div>
        </div>
      )}

      {/* Horizontal Carousel */}
      {loading ? (
        <div className="px-5 flex gap-3 overflow-x-auto no-scrollbar">
          {[1, 2].map((skeleton) => (
            <div
              key={skeleton}
              className={`w-[235px] shrink-0 rounded-2xl border p-2.5 animate-pulse ${cardBaseClasses}`}
            >
              <div className="aspect-video w-full rounded-xl bg-black/10 mb-2.5" />
              <div className="h-3.5 bg-black/10 rounded w-5/6 mb-1.5" />
              <div className="h-3 bg-black/10 rounded w-1/2" />
            </div>
          ))}
        </div>
      ) : unavailable ? (
        <div className="px-5">
          <div className={`p-4 rounded-2xl border border-dashed text-center text-xs opacity-75 ${cardBaseClasses}`}>
            Video channel ini sedang tidak bisa dimuat. Cek koneksi atau pilih channel lain.
          </div>
        </div>
      ) : (
        <div className="px-5 flex gap-3 overflow-x-auto snap-x snap-mandatory no-scrollbar pb-1">
          {videos.map((video) => {
            const formattedDate = formatPublishedDate(video.publishedAt);
            return (
              <div
                key={video.id}
                className={`w-[235px] shrink-0 snap-start rounded-2xl border p-2.5 flex flex-col justify-between transition ${cardBaseClasses}`}
              >
                <div>
                  {/* Thumbnail + Play Trigger */}
                  <button
                    type="button"
                    onClick={() => setActiveVideo(video)}
                    className="relative aspect-video w-full rounded-xl overflow-hidden bg-black/10 group block text-left"
                    title={`Putar: ${video.title}`}
                  >
                    <img
                      src={video.thumbnail}
                      alt={video.title}
                      loading="lazy"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    <div className="absolute inset-0 bg-black/25 group-hover:bg-black/35 transition flex items-center justify-center">
                      <div className="w-10 h-10 rounded-full bg-white/95 text-rose-600 flex items-center justify-center shadow-lg group-hover:scale-110 transition-transform">
                        <Play className="w-4 h-4 fill-rose-600 ml-0.5" />
                      </div>
                    </div>
                    {video.isShort && (
                      <span className="absolute top-1.5 left-1.5 px-2 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-bold shadow-sm">
                        Shorts
                      </span>
                    )}
                  </button>

                  {/* Title & Date */}
                  <h3
                    onClick={() => setActiveVideo(video)}
                    className="text-xs font-bold leading-snug line-clamp-2 mt-2.5 cursor-pointer hover:underline"
                  >
                    {video.title}
                  </h3>
                  {formattedDate && (
                    <p className="text-[10px] opacity-60 mt-1 font-mono">
                      {formattedDate}
                    </p>
                  )}
                </div>

                {/* Action Row */}
                <div className="flex items-center gap-1.5 mt-2.5 pt-2 border-t border-black/5">
                  <button
                    type="button"
                    onClick={() => setActiveVideo(video)}
                    className={`flex-1 py-1.5 px-2.5 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1 transition active:scale-95 ${styles.primaryBtn}`}
                  >
                    <Play className="w-3 h-3 fill-current" />
                    <span>Tonton</span>
                  </button>

                  {onCreateNoteFromVideo && (
                    <button
                      type="button"
                      onClick={() => handleCatatVideo(video)}
                      className={`py-1.5 px-2.5 rounded-xl border text-[11px] font-semibold flex items-center justify-center gap-1 transition active:scale-95 ${styles.badgeBg}`}
                      title="Buat Catatan dari Kajian Ini"
                    >
                      <FilePlus2 className="w-3 h-3" />
                      <span>Catat</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Embedded YouTube Player Modal */}
      {activeVideo && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className={`w-full max-w-md md:max-w-2xl rounded-3xl border p-4 shadow-2xl animate-in fade-in zoom-in-95 ${styles.modalBg}`}>
            <div className="flex items-start justify-between gap-2 mb-3">
              <div className="min-w-0">
                <span className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded-full border mb-1 ${styles.badgeBg}`}>
                  {activeVideo.isShort ? "YouTube Shorts" : "Video Kajian"}
                </span>
                <h3 className="text-sm font-bold leading-snug line-clamp-2">
                  {activeVideo.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveVideo(null)}
                className="w-8 h-8 rounded-full bg-black/5 hover:bg-black/10 flex items-center justify-center shrink-0"
                title="Tutup Pemutar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Responsive Embed Iframe */}
            <div className="aspect-video w-full rounded-2xl overflow-hidden bg-black shadow-inner">
              <iframe
                ref={modalIframeRef}
                src={`https://www.youtube-nocookie.com/embed/${activeVideo.id}?autoplay=1&enablejsapi=1&rel=0`}
                title={activeVideo.title}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                onLoad={() => {
                  modalIframeRef.current?.contentWindow?.postMessage(
                    JSON.stringify({ event: "listening", id: 1, channel: "widget" }),
                    "https://www.youtube-nocookie.com"
                  );
                }}
                className="w-full h-full border-0"
              />
            </div>

            <div className="flex items-center gap-2 mt-3.5">
              <a
                href={activeVideo.url}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-2.5 rounded-xl border border-black/10 hover:bg-black/5 text-xs font-semibold flex items-center gap-1.5 transition"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>YouTube</span>
              </a>

              {onCreateNoteFromVideo && (
                <button
                  type="button"
                  onClick={() => handleCatatVideo(activeVideo, modalVideoSeconds)}
                  className={`flex-1 py-2.5 px-4 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 shadow-md transition active:scale-95 ${styles.primaryBtn}`}
                >
                  <FilePlus2 className="w-3.5 h-3.5" />
                  <span>Catat Kajian Ini</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
