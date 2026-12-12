export type AppTheme = "light" | "sepia" | "dark" | "kyutsii";

/**
 * Validates and normalizes an external URL for safe hyperlink rendering.
 * Only http: and https: protocols are allowed (blocks javascript:, data:, etc.).
 */
export function sanitizeSafeUrl(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.startsWith("//")) return null;

  const hasScheme = /^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(trimmed);
  const candidate = hasScheme ? trimmed : `https://${trimmed}`;

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export function formatSecondsToTimestamp(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function parseTimestampToSeconds(raw: string): number | null {
  const cleaned = raw.trim();
  if (!/^\d{1,3}(:\d{1,2}){1,2}$/.test(cleaned)) return null;
  const parts = cleaned.split(":").map(Number);
  if (parts.some((n) => !Number.isFinite(n) || n < 0)) return null;
  if (parts.length === 2) {
    const [m, s] = parts;
    if (s >= 60) return null;
    return m * 60 + s;
  }
  const [h, m, s] = parts;
  if (m >= 60 || s >= 60) return null;
  return h * 3600 + m * 60 + s;
}

function parseYouTubeTimeParam(val: string | null): number {
  if (!val) return 0;
  const trimmed = val.trim();
  if (/^\d+$/.test(trimmed)) return Number(trimmed);
  const sOnly = trimmed.match(/^(\d+)s$/i);
  if (sOnly) return Number(sOnly[1]);
  const hms = trimmed.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/i);
  if (hms && (hms[1] || hms[2] || hms[3])) {
    return Number(hms[1] || 0) * 3600 + Number(hms[2] || 0) * 60 + Number(hms[3] || 0);
  }
  return 0;
}

export function extractYouTubeInfo(
  rawTextOrUrl: string
): { videoId: string; baseUrl: string; startSeconds: number } | null {
  if (!rawTextOrUrl) return null;
  const urlMatch = rawTextOrUrl.match(
    /https?:\/\/(?:www\.|m\.)?(?:youtube\.com|youtube-nocookie\.com|youtu\.be)[^\s)\]"'<>]+/i
  );
  const candidate = urlMatch ? urlMatch[0] : rawTextOrUrl.trim();
  if (!candidate.startsWith("http")) return null;

  try {
    const parsed = new URL(candidate);
    let videoId = "";
    if (parsed.hostname.includes("youtu.be")) {
      videoId = parsed.pathname.replace(/^\//, "").split("/")[0] || "";
    } else if (parsed.pathname.startsWith("/shorts/")) {
      videoId = parsed.pathname.split("/")[2] || "";
    } else if (parsed.pathname.startsWith("/embed/")) {
      videoId = parsed.pathname.split("/")[2] || "";
    } else {
      videoId = parsed.searchParams.get("v") || "";
    }

    if (!/^[a-zA-Z0-9_-]{11}$/.test(videoId)) return null;

    const startSeconds = Math.max(
      0,
      parseYouTubeTimeParam(parsed.searchParams.get("t")) ||
        parseYouTubeTimeParam(parsed.searchParams.get("start"))
    );

    const cleanUrl = new URL(parsed.toString());
    cleanUrl.searchParams.delete("t");
    cleanUrl.searchParams.delete("start");
    if (cleanUrl.hostname.includes("youtube-nocookie.com")) {
      return {
        videoId,
        baseUrl: `https://www.youtube.com/watch?v=${videoId}`,
        startSeconds,
      };
    }
    return { videoId, baseUrl: cleanUrl.toString(), startSeconds };
  } catch {
    return null;
  }
}

export function buildYouTubeUrlWithTimestamp(
  baseUrlOrId: string,
  seconds: number
): string {
  const safeSeconds = Math.max(0, Math.floor(seconds));
  const fallbackBase = /^[a-zA-Z0-9_-]{11}$/.test(baseUrlOrId.trim())
    ? `https://www.youtube.com/watch?v=${baseUrlOrId.trim()}`
    : baseUrlOrId;
  const safeUrl = sanitizeSafeUrl(fallbackBase) || fallbackBase;

  try {
    const parsed = new URL(safeUrl);
    parsed.searchParams.delete("start");
    if (safeSeconds > 0) {
      parsed.searchParams.set("t", `${safeSeconds}s`);
    } else {
      parsed.searchParams.delete("t");
    }
    return parsed.toString();
  } catch {
    return safeUrl;
  }
}

export function extractYouTubeCurrentTimeFromMessage(event: MessageEvent): number | null {
  if (
    event.origin !== "https://www.youtube-nocookie.com" &&
    event.origin !== "https://www.youtube.com"
  ) {
    return null;
  }
  try {
    const data = typeof event.data === "string" ? JSON.parse(event.data) : event.data;
    const currentTime = data?.info?.currentTime;
    if (
      data?.event === "infoDelivery" &&
      typeof currentTime === "number" &&
      Number.isFinite(currentTime)
    ) {
      return Math.max(0, Math.floor(currentTime));
    }
  } catch {
    // ignore non-JSON messages
  }
  return null;
}

export function calculateReadingStats(content: string = ""): { words: number; minutes: number } {
  const clean = content
    .replace(/:::[^:]+:::/g, " ")
    .replace(/[#*=_`>-]/g, " ")
    .trim();
  const words = clean ? clean.split(/\s+/).filter(Boolean).length : 0;
  const minutes = Math.max(1, Math.ceil(words / 180));
  return { words, minutes };
}

export function formatFullDateTime(dateStr?: string, created_at?: string): string {
  const candidate = created_at || dateStr;
  if (!candidate) return "";

  const d = new Date(candidate);
  if (!isNaN(d.getTime())) {
    const day = d.getDate().toString().padStart(2, "0");
    const months = [
      "Jan",
      "Feb",
      "Mar",
      "Apr",
      "Mei",
      "Jun",
      "Jul",
      "Agu",
      "Sep",
      "Okt",
      "Nov",
      "Des",
    ];
    const month = months[d.getMonth()];
    const year = d.getFullYear();
    const hours = d.getHours().toString().padStart(2, "0");
    const minutes = d.getMinutes().toString().padStart(2, "0");
    const seconds = d.getSeconds().toString().padStart(2, "0");
    return `${day} ${month} ${year}, ${hours}:${minutes}:${seconds}`;
  }

  return dateStr || "";
}

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  avatar?: string; // Emoji avatar e.g. "🤲", "👳‍♂️", "🧕", "📖", "🌙"
  streak_days: number;
  notes_count: number;
  last_note_date?: string; // YYYY-MM-DD
  is_logged_in?: boolean;
}

export interface NoteItem {
  id: string;
  title: string;
  category: string;
  speaker?: string;
  source?: string;
  episode_no?: string;
  tags: string[];
  status: "Online" | "Draft" | "Archived" | "Trashed";
  is_pinned?: boolean;
  is_favorite?: boolean;
  date: string;
  content: string;
  user_id?: string;
  created_by?: string;
  created_at: string;
  updated_at: string;
}

export interface SharedNoteExportPayload {
  format: "qk-note-v1";
  exported_at: string;
  note: NoteItem;
}

export function exportSingleNoteAsJson(note: NoteItem, exporterName?: string): void {
  if (typeof window === "undefined") return;
  const createdBy = note.created_by?.trim() || exporterName?.trim() || "QK";
  const payload: SharedNoteExportPayload = {
    format: "qk-note-v1",
    exported_at: new Date().toISOString(),
    note: {
      id: note.id,
      title: note.title,
      category: note.category,
      speaker: note.speaker,
      source: note.source,
      episode_no: note.episode_no,
      tags: Array.isArray(note.tags) ? note.tags : [],
      status: note.status === "Trashed" ? "Online" : note.status,
      date: note.date,
      content: note.content,
      created_by: createdBy,
      created_at: note.created_at,
      updated_at: note.updated_at,
    },
  };

  const slug = (note.title || "catatan")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);

  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: "application/json;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `qk-note-${slug || "shared"}.json`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export function parseImportedNotesJson(rawText: string): {
  notes: NoteItem[];
  isSharedSingle: boolean;
} {
  const parsed = JSON.parse(rawText);

  if (Array.isArray(parsed)) {
    const validNotes = parsed.filter(
      (item: any): item is NoteItem => Boolean(item && item.id && item.title)
    );
    if (validNotes.length === 0) {
      throw new Error("Tidak ada catatan valid di dalam file ini.");
    }
    return { notes: validNotes, isSharedSingle: false };
  }

  if (parsed && typeof parsed === "object") {
    const candidate = parsed.note && typeof parsed.note === "object" ? parsed.note : parsed;
    if (candidate && typeof candidate.title === "string" && typeof candidate.content === "string") {
      return {
        notes: [
          {
            ...candidate,
            id: candidate.id || `note-${Date.now()}`,
            tags: Array.isArray(candidate.tags) ? candidate.tags : [],
            status: candidate.status || "Online",
          } as NoteItem,
        ],
        isSharedSingle: true,
      };
    }
  }

  throw new Error("Format file JSON catatan tidak dikenali.");
}

export interface CategoryItem {
  id: string;
  name: string;
  icon: string;
  bgColor: string;
  borderColor?: string;
  textColor?: string;
  count: number;
}

