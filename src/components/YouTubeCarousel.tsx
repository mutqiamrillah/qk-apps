"use client";

import React, { useEffect, useState } from "react";
import { Play, ExternalLink, FilePlus2, X, Youtube } from "lucide-react";
import { AppTheme } from "@/lib/types";
import { THEME_STYLES } from "@/lib/theme";
import type { YouTubeVideoItem } from "@/app/api/youtube-videos/route";

export interface VideoNotePrefill {
  title: string;
  speaker: string;
  category: string;
  content: string;
}

interface YouTubeCarouselProps {
  theme?: AppTheme;
  onCreateNoteFromVideo?: (prefill: VideoNotePrefill) => void;
}

const CHANNEL_URL = "https://www.youtube.com/@MuhammadNuzulDzikri/videos";
const SPEAKER_NAME = "Ustadz Muhammad Nuzul Dzikri";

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

function buildVideoNotePrefill(video: YouTubeVideoItem): VideoNotePrefill {
  return {
    title: video.title,
    speaker: SPEAKER_NAME,
    category: "Lectures",
    content: `Sumber Video: [${video.title}](${video.url})\n\n## Intisari Kajian\n- \n`,
  };
}

export const YouTubeCarousel: React.FC<YouTubeCarouselProps> = ({
  theme = "light",
  onCreateNoteFromVideo,
}) => {
  const [videos, setVideos] = useState<YouTubeVideoItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [unavailable, setUnavailable] = useState(false);
  const [activeVideo, setActiveVideo] = useState<YouTubeVideoItem | null>(null);

  const styles = THEME_STYLES[theme];

  useEffect(() => {
    let cancelled = false;
    async function loadVideos() {
      try {
        const res = await fetch("/api/youtube-videos");
        if (!res.ok) throw new Error("Failed to load videos");
        const json = await res.json();
        if (!cancelled) {
          const list = Array.isArray(json?.videos) ? json.videos : [];
          setVideos(list);
          setUnavailable(Boolean(json?.unavailable || list.length === 0));
        }
      } catch {
        if (!cancelled) {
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
  }, []);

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

  const handleCatatVideo = (video: YouTubeVideoItem) => {
    if (!onCreateNoteFromVideo) return;
    setActiveVideo(null);
    onCreateNoteFromVideo(buildVideoNotePrefill(video));
  };

  if (!loading && unavailable) {
    return null;
  }

  return (
    <section className="mt-5">
      {/* Header Row */}
      <div className="px-5 flex items-center justify-between mb-3">
        <div className="min-w-0 pr-2">
          <h2 className={`text-base font-bold flex items-center gap-1.5 ${sectionTitleClasses}`}>
            <Youtube className="w-4 h-4 text-rose-500 shrink-0" />
            <span>Kajian Terbaru</span>
          </h2>
          <p className="text-[11px] opacity-65 truncate">
            {SPEAKER_NAME}
          </p>
        </div>

        <a
          href={CHANNEL_URL}
          target="_blank"
          rel="noopener noreferrer"
          className={`text-xs font-semibold flex items-center gap-1 shrink-0 transition ${styles.accentTextHover}`}
        >
          <span>YouTube</span>
          <ExternalLink className="w-3 h-3" />
        </a>
      </div>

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
          <div className={`w-full max-w-md rounded-3xl border p-4 shadow-2xl animate-in fade-in zoom-in-95 ${styles.modalBg}`}>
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
                src={`https://www.youtube-nocookie.com/embed/${activeVideo.id}?autoplay=1&rel=0`}
                title={activeVideo.title}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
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
                  onClick={() => handleCatatVideo(activeVideo)}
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
