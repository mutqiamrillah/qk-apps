import { NextRequest, NextResponse } from "next/server";

const DEFAULT_CHANNEL_ID = "UCZHbLWGrq43F0-5Ef37CpWQ";
const DEFAULT_CHANNEL_URL = "https://www.youtube.com/@MuhammadNuzulDzikri/videos";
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

function parseYouTubeAtomFeed(xml: string): {
  channelTitle: string;
  videos: YouTubeVideoItem[];
} {
  const feedTitleMatch = xml.match(/<feed[\s\S]*?<title>([\s\S]*?)<\/title>/);
  const channelTitle = feedTitleMatch
    ? decodeXmlEntities(feedTitleMatch[1].trim())
    : "Kajian Pilihan";

  const entries = xml.match(/<entry>[\s\S]*?<\/entry>/g) || [];
  const videos: YouTubeVideoItem[] = [];

  for (const entry of entries) {
    const idMatch = entry.match(/<yt:videoId>([a-zA-Z0-9_-]{11})<\/yt:videoId>/);
    const titleMatch = entry.match(/<title>([\s\S]*?)<\/title>/);
    const publishedMatch = entry.match(/<published>([\s\S]*?)<\/published>/);
    const linkMatch = entry.match(/<link[^>]+rel=["']alternate["'][^>]+href=["']([^"']+)["']/);

    if (!idMatch) continue;
    const id = idMatch[1];
    const title = titleMatch ? decodeXmlEntities(titleMatch[1].trim()) : channelTitle;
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

  return { channelTitle, videos: videos.slice(0, 15) };
}

async function resolveChannelIdFromHandle(
  handleInput: string,
  signal: AbortSignal
): Promise<{ channelId: string; channelUrl: string } | null> {
  const cleanHandle = handleInput.trim().replace(/^@/, "");
  if (!/^[a-zA-Z0-9._-]{3,50}$/.test(cleanHandle)) {
    return null;
  }

  const pageUrl = `https://www.youtube.com/@${cleanHandle}`;
  const res = await fetch(pageUrl, {
    signal,
    headers: {
      "User-Agent": "Mozilla/5.0 (compatible; QKNotes/1.0)",
      "Accept-Language": "en-US,en;q=0.9",
    },
    next: { revalidate },
  });

  if (!res.ok) return null;
  const html = await res.text();
  const idMatch =
    html.match(/<meta\s+itemprop=["']identifier["']\s+content=["'](UC[a-zA-Z0-9_-]{22})["']/i) ||
    html.match(/"externalId"\s*:\s*"(UC[a-zA-Z0-9_-]{22})"/) ||
    html.match(/"channelId"\s*:\s*"(UC[a-zA-Z0-9_-]{22})"/);

  if (!idMatch) return null;
  return {
    channelId: idMatch[1],
    channelUrl: `${pageUrl}/videos`,
  };
}

export async function GET(request: NextRequest) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FEED_TIMEOUT_MS);

  try {
    const { searchParams } = new URL(request.url);
    const paramChannelId = searchParams.get("channelId")?.trim() || "";
    const paramHandle = searchParams.get("handle")?.trim() || "";

    let channelId = DEFAULT_CHANNEL_ID;
    let channelUrl = DEFAULT_CHANNEL_URL;

    if (paramChannelId) {
      if (!/^UC[a-zA-Z0-9_-]{22}$/.test(paramChannelId)) {
        return NextResponse.json(
          { error: "Format Channel ID YouTube tidak valid.", videos: [], unavailable: true },
          { status: 400 }
        );
      }
      channelId = paramChannelId;
      channelUrl = `https://www.youtube.com/channel/${channelId}/videos`;
    } else if (paramHandle) {
      const resolved = await resolveChannelIdFromHandle(paramHandle, controller.signal);
      if (!resolved) {
        return NextResponse.json(
          { error: "Channel YouTube tidak ditemukan.", videos: [], unavailable: true },
          { status: 404 }
        );
      }
      channelId = resolved.channelId;
      channelUrl = resolved.channelUrl;
    }

    const feedUrl = `https://www.youtube.com/feeds/videos.xml?channel_id=${channelId}`;
    const res = await fetch(feedUrl, {
      signal: controller.signal,
      next: { revalidate },
    });

    if (!res.ok) {
      return NextResponse.json({
        channelId,
        channelTitle: "YouTube Channel",
        channelUrl,
        videos: [],
        unavailable: true,
      });
    }

    const xml = await res.text();
    const { channelTitle, videos } = parseYouTubeAtomFeed(xml);

    return NextResponse.json({
      channelId,
      channelTitle,
      channelUrl,
      videos,
      unavailable: videos.length === 0,
    });
  } catch {
    return NextResponse.json({
      channelId: DEFAULT_CHANNEL_ID,
      channelTitle: "Muhammad Nuzul Dzikri",
      channelUrl: DEFAULT_CHANNEL_URL,
      videos: [],
      unavailable: true,
    });
  } finally {
    clearTimeout(timer);
  }
}
