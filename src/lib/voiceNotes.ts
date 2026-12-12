export type VoiceLang = "id-ID" | "en-US" | "ar-SA";

export const VOICE_LANGUAGE_OPTIONS: { code: VoiceLang; label: string; short: string }[] = [
  { code: "id-ID", label: "Indonesia", short: "🇮🇩 ID" },
  { code: "en-US", label: "English", short: "🇬🇧 EN" },
  { code: "ar-SA", label: "العربية", short: "🇸🇦 AR" },
];

export interface VoiceFormatResult {
  formatted: string;
  totalSegments: number;
  keptCount: number;
}

const FILLER_REGEX =
  /\b(eee+|emm+|ehh+|hmm+|uhh+|umm+|anu|gitu\s+ya|ya\s+kan|nah\s+jadi|oke\s+jadi|terus\s+anu|apa\s+namanya|kayak\s+gini|maksudnya\s+tuh|sebenernya\s+sih|you\s+know|basically|i\s+mean)\b/gi;

const CHITCHAT_REGEX =
  /^(tes(\s+satu\s+dua)?|cek(\s+suara)?|halo(\s+semua|\s+teman-teman)?|assalamualaikum|assalamu'?alaikum|selamat\s+(pagi|siang|sore|malam)|oke\s+lanjut|baiklah|terima\s+kasih|thank\s+you|testing)$/i;

const IMPORTANT_CUES = [
  "penting",
  "kunci",
  "inti",
  "intinya",
  "kesimpulan",
  "kesimpulannya",
  "ringkasan",
  "catat",
  "ingat",
  "jangan lupa",
  "wajib",
  "harus",
  "perlu",
  "hindari",
  "jangan",
  "larangan",
  "syarat",
  "rukun",
  "hikmah",
  "faedah",
  "manfaat",
  "tujuan",
  "makna",
  "artinya",
  "dalil",
  "ayat",
  "hadits",
  "quran",
  "al-quran",
  "nabi",
  "rasulullah",
  "allah",
  "solusi",
  "prinsip",
  "poin",
  "tips",
  "cara",
  "langkah",
  "pertama",
  "kedua",
  "ketiga",
  "keempat",
  "kelima",
  "important",
  "key",
  "summary",
  "conclusion",
  "remember",
  "must",
  "never",
  "avoid",
  "rule",
  "principle",
  "lesson",
  "first",
  "second",
  "third",
  "أولا",
  "ثانيا",
  "ثالثا",
  "المهم",
  "الخلاصة",
  "فائدة",
  "يجب",
];

const CONCLUSION_CUE_REGEX =
  /^(?:jadi\s+)?(?:kesimpulannya|kesimpulan|intinya|ringkasannya|in\s+conclusion|to\s+summarize|summary|conclusion|الخلاصة)\b[:,\s-]*/i;

const ORDINAL_CUE_REGEX =
  /^(pertama|kedua|ketiga|keempat|kelima|first|second|third|fourth|أولا|ثانيا|ثالثا)\b[:,\s-]*/i;

const SPLIT_TRANSITION_REGEX =
  /\s+(?=(?:pertama|kedua|ketiga|keempat|kelima|kesimpulannya|intinya|ringkasannya|yang\s+penting|catatan\s+penting|hikmahnya|faedahnya|jangan\s+lupa|selanjutnya|in\s+conclusion|most\s+importantly)\b)/gi;

export function isSpeechRecognitionSupported(): boolean {
  if (typeof window === "undefined") return false;
  const w = window as unknown as {
    SpeechRecognition?: unknown;
    webkitSpeechRecognition?: unknown;
  };
  return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
}

export function createSpeechRecognition(): any | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => any;
    webkitSpeechRecognition?: new () => any;
  };
  const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
  return Ctor ? new Ctor() : null;
}

function isMostlyArabic(text: string): boolean {
  const arabicChars = (text.match(/[\u0600-\u06FF]/g) || []).length;
  const nonSpaceChars = text.replace(/\s+/g, "").length;
  return nonSpaceChars > 0 && arabicChars / nonSpaceChars >= 0.55;
}

function cleanSegment(text: string): string {
  let cleaned = text
    .replace(FILLER_REGEX, " ")
    .replace(/^(?:nah|jadi|terus|lalu|oke|baik|ya)\s+/i, "")
    .replace(/\s+/g, " ")
    .trim();

  if (!cleaned) return "";
  // Capitalize first Latin letter if lowercase
  cleaned = cleaned.replace(/^([a-z])/, (_, c) => c.toUpperCase());
  return cleaned;
}

function scoreSegment(segment: string): number {
  const lower = segment.toLowerCase();
  const words = segment.split(/\s+/).filter(Boolean);
  if (words.length < 3) return -1;
  if (CHITCHAT_REGEX.test(lower.replace(/[.!?]+$/, ""))) return -1;

  let score = 0;
  for (const cue of IMPORTANT_CUES) {
    if (lower.includes(cue)) {
      score += 3;
    }
  }
  if (/\d+/.test(segment)) score += 2;
  if (CONCLUSION_CUE_REGEX.test(segment) || ORDINAL_CUE_REGEX.test(segment)) score += 4;
  if (words.length >= 6 && words.length <= 28) score += 1;

  return score;
}

function formatLine(segment: string, lang: VoiceLang): string {
  const clean = segment.replace(/[.]+$/, "").trim();
  if (!clean) return "";

  if (lang === "ar-SA" || isMostlyArabic(clean)) {
    return `:::arabic\n${clean}\n:::`;
  }

  const ordMatch = clean.match(ORDINAL_CUE_REGEX);
  if (ordMatch) {
    const label = ordMatch[1].charAt(0).toUpperCase() + ordMatch[1].slice(1).toLowerCase();
    const rest = clean.slice(ordMatch[0].length).trim();
    if (rest) {
      const restCap = rest.replace(/^([a-z])/, (_, c) => c.toUpperCase());
      return `- **${label}:** ${restCap}.`;
    }
  }

  return `- ${clean}.`;
}

/**
 * Membersihkan hasil transkrip suara lalu menyaring & memformat poin-poin penting saja.
 */
export function formatVoiceTranscriptToKeyPoints(
  rawTranscript: string,
  lang: VoiceLang = "id-ID",
  onlyImportant = true
): VoiceFormatResult {
  const normalized = rawTranscript.replace(/\r\n/g, "\n").trim();
  if (!normalized) {
    return { formatted: "", totalSegments: 0, keptCount: 0 };
  }

  // Split by punctuation/newlines, plus transition cues for unpunctuated Web Speech chunks
  const rawSegments = normalized
    .split(/(?<=[.!?])\s+|\n+/)
    .flatMap((chunk) => chunk.split(SPLIT_TRANSITION_REGEX))
    .map(cleanSegment)
    .filter(Boolean);

  // Deduplicate near-identical consecutive phrases (common on mobile Web Speech)
  const deduped: string[] = [];
  for (const seg of rawSegments) {
    const prev = deduped[deduped.length - 1];
    if (!prev || prev.toLowerCase() !== seg.toLowerCase()) {
      deduped.push(seg);
    }
  }

  if (deduped.length === 0) {
    return { formatted: "", totalSegments: 0, keptCount: 0 };
  }

  const scored = deduped
    .map((text, idx) => ({ text, idx, score: scoreSegment(text) }))
    .filter((item) => item.score >= 0);

  if (scored.length === 0) {
    return { formatted: "", totalSegments: deduped.length, keptCount: 0 };
  }

  let selected = scored;
  if (onlyImportant && scored.length > 3) {
    const highSignal = scored.filter((item) => item.score >= 3);
    if (highSignal.length >= 2) {
      selected = highSignal;
    } else {
      // Keep top ~60% most informative segments in original chronological order
      const targetCount = Math.max(3, Math.ceil(scored.length * 0.6));
      const topIds = new Set(
        [...scored]
          .sort((a, b) => b.score - a.score || a.idx - b.idx)
          .slice(0, targetCount)
          .map((item) => item.idx)
      );
      selected = scored.filter((item) => topIds.has(item.idx));
    }
  }

  const bulletLines: string[] = [];
  const conclusionLines: string[] = [];

  for (const item of selected) {
    if (CONCLUSION_CUE_REGEX.test(item.text)) {
      const body = item.text.replace(CONCLUSION_CUE_REGEX, "").trim();
      if (body) {
        const capBody = body.replace(/^([a-z])/, (_, c) => c.toUpperCase()).replace(/[.]+$/, "");
        conclusionLines.push(`> **Intinya:** ${capBody}.`);
        continue;
      }
    }
    const line = formatLine(item.text, lang);
    if (line) bulletLines.push(line);
  }

  const blocks: string[] = [];
  if (bulletLines.length > 0) {
    if (bulletLines.length >= 2 && !bulletLines[0].startsWith(":::arabic")) {
      blocks.push(`## Poin Penting\n${bulletLines.join("\n")}`);
    } else {
      blocks.push(bulletLines.join("\n"));
    }
  }
  if (conclusionLines.length > 0) {
    blocks.push(conclusionLines.join("\n"));
  }

  return {
    formatted: blocks.join("\n\n").trim(),
    totalSegments: deduped.length,
    keptCount: selected.length,
  };
}

export function suggestTitleFromVoicePoints(formattedText: string): string {
  const firstBullet = formattedText
    .split("\n")
    .map((l) => l.trim())
    .find((l) => l.startsWith("- ") || l.startsWith("> "));

  if (!firstBullet) return "";
  const clean = firstBullet
    .replace(/^[-*>#\s]+/, "")
    .replace(/\*\*/g, "")
    .replace(/\.$/, "")
    .trim();

  if (clean.length <= 52) return clean;
  return `${clean.slice(0, 49).trim()}...`;
}
