import { NextResponse } from "next/server";

const CHANNEL_ID = "UCZHbLWGrq43F0-5Ef37CpWQ";
const CHANNEL_URL = "https://www.youtube.com/@MuhammadNuzulDzikri/videos";
const FEED_URL = `https://www.youtube.com/feeds/videos.xml?channel_id=${CHANNEL_ID}`;
const FEED_TIMEOUT_MS = 6000;

export const revalidate = 1800;

export interface YouTubeVideoItem {
  id: string;
  title: string;
  publishedAt: string;
  thumbnail: string;
  url: string;
  isShort: boolean;
}

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = Number(dec);
      return Number.isFinite(code) ? String.fromCodePoint(code) : _;
    })
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : _;
    });
}

function parseYouTubeAtomFeed(xml: string): YouTubeVideoItem[] {
  const entries = xml.match(/<entry>[\s\S]*?<\/entry>/g) || [];
  const videos: YouTubeVideoItem[] = [];

  for (const entry of entries) {
    const idMatch = entry.match(/<yt:videoId>([a-zA-Z0-9_-]{11})<\/yt:videoId>/);
    const titleMatch = entry.match(/<title>([\s\S]*?)<\/title>/);
    const publishedMatch = entry.match(/<published>([\s\S]*?)<\/published>/);
    const linkMatch = entry.match(/<link[^>]+rel=["']alternate["'][^>]+href=["']([^"']+)["']/);

    if (!idMatch) continue;
    const id = idMatch[1];
    const title = titleMatch ? decodeXmlEntities(titleMatch[1].trim()) : "Kajian Ustadz Muhammad Nuzul Dzikri";
    const publishedAt = publishedMatch ? publishedMatch[1].trim() : "";

    const rawHref = linkMatch ? decodeXmlEntities(linkMatch[1].trim()) : "";
    const isValidYouTubeUrl =
      rawHref.startsWith("https://www.youtube.com/") ||
      rawHref.startsWith("https://youtube.com/");
    const url = isValidYouTubeUrl ? rawHref : `https://www.youtube.com/watch?v=${id}`;
    const isShort = url.includes("/shorts/");

    videos.push({
      id,
      title,
      publishedAt,
      thumbnail: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
      url,
      isShort,
    });
  }

  return videos.slice(0, 15);
}

export async function GET() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FEED_TIMEOUT_MS);

  try {
    const res = await fetch(FEED_URL, {
      signal: controller.signal,
      next: { revalidate },
    });

    if (!res.ok) {
      return NextResponse.json({
        channelTitle: "Muhammad Nuzul Dzikri",
        channelUrl: CHANNEL_URL,
        videos: [],
        unavailable: true,
      });
    }

    const xml = await res.text();
    const videos = parseYouTubeAtomFeed(xml);

    return NextResponse.json({
      channelTitle: "Muhammad Nuzul Dzikri",
      channelUrl: CHANNEL_URL,
      videos,
      unavailable: videos.length === 0,
    });
  } catch {
    return NextResponse.json({
      channelTitle: "Muhammad Nuzul Dzikri",
      channelUrl: CHANNEL_URL,
      videos: [],
      unavailable: true,
    });
  } finally {
    clearTimeout(timer);
  }
}
