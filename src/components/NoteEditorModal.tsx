"use client";

import React, { useState, useEffect, useRef } from "react";
import { X, Save, Sparkles, Link2, Eye, PenLine, BookOpen, Clock3, ChevronDown, ChevronUp, Loader2, Mic, Check } from "lucide-react";
import { VoiceRecorderPanel } from "./VoiceRecorderPanel";
import {
  CategoryItem,
  NoteItem,
  AppTheme,
  formatFullDateTime,
  sanitizeSafeUrl,
  formatSecondsToTimestamp,
  parseTimestampToSeconds,
  extractYouTubeInfo,
  buildYouTubeUrlWithTimestamp,
  extractYouTubeCurrentTimeFromMessage,
} from "@/lib/types";
import { THEME_STYLES } from "@/lib/theme";
import { NoteContentRenderer } from "./NoteContentRenderer";

interface SurahSummary {
  nomor: number;
  namaLatin: string;
  jumlahAyat: number;
  arti: string;
}

interface NoteEditorModalProps {
  isOpen: boolean;
  noteToEdit: NoteItem | null;
  initialDraft?: {
    title?: string;
    speaker?: string;
    category?: string;
    content?: string;
    videoId?: string;
    videoUrl?: string;
  } | null;
  categories: CategoryItem[];
  theme?: AppTheme;
  autoStartVoice?: boolean;
  onClose: () => void;
  onSave: (note: NoteItem) => Promise<void> | void;
}

export const NoteEditorModal: React.FC<NoteEditorModalProps> = ({
  isOpen,
  noteToEdit,
  initialDraft = null,
  categories,
  theme = "light",
  autoStartVoice = false,
  onClose,
  onSave,
}) => {
  const styles = THEME_STYLES[theme];
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("Lectures");
  const [speaker, setSpeaker] = useState("");
  const [episodeNo, setEpisodeNo] = useState("");
  const [tagsStr, setTagsStr] = useState("");
  const [content, setContent] = useState("");
  const [status, setStatus] = useState<"Online" | "Draft" | "Archived">("Online");
  const [isSaving, setIsSaving] = useState(false);
  const [autoSaveState, setAutoSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [lastSavedTime, setLastSavedTime] = useState<string>("");

  // Inline hyperlink insertion state
  const [showLinkForm, setShowLinkForm] = useState(false);
  const [linkText, setLinkText] = useState("");
  const [linkUrl, setLinkUrl] = useState("");
  const [linkError, setLinkError] = useState("");
  const [linkSelection, setLinkSelection] = useState<{ start: number; end: number } | null>(null);

  // Editor Tab: Write vs Preview
  const [editorTab, setEditorTab] = useState<"write" | "preview">("write");
  const [showVoicePanel, setShowVoicePanel] = useState(false);

  // Quran Ayat Picker state (+ Cari Ayat via EQuran.id API v2)
  const [showQuranPicker, setShowQuranPicker] = useState(false);
  const [surahList, setSurahList] = useState<SurahSummary[]>([]);
  const [surahQuery, setSurahQuery] = useState("");
  const [selectedSurahNo, setSelectedSurahNo] = useState(1);
  const [selectedAyatNo, setSelectedAyatNo] = useState(1);
  const [quranLoading, setQuranLoading] = useState(false);
  const [quranError, setQuranError] = useState("");
  const surahCacheRef = useRef<Record<number, any>>({});

  const [savedDraft, setSavedDraft] = useState<{
    title: string;
    category: string;
    speaker: string;
    episodeNo: string;
    tagsStr: string;
    content: string;
    videoId?: string;
    videoUrl?: string;
    videoTimeSeconds?: number;
    updatedAt: string;
  } | null>(null);

  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Mini YouTube Player + Live Timestamp state (persists across new note, local draft, and saved noteToEdit)
  const [activeVideoId, setActiveVideoId] = useState<string | undefined>(undefined);
  const [activeVideoUrl, setActiveVideoUrl] = useState<string | undefined>(undefined);
  const [initialStartSeconds, setInitialStartSeconds] = useState(0);
  const [showMiniPlayer, setShowMiniPlayer] = useState(true);
  const [videoTimeSeconds, setVideoTimeSeconds] = useState(0);
  const [timestampInput, setTimestampInput] = useState("00:00");
  const [isEditingTimestamp, setIsEditingTimestamp] = useState(false);
  const miniIframeRef = useRef<HTMLIFrameElement>(null);

  // Auto-save session identity & tracking refs (mencegah duplikasi note & race condition)
  const sessionNoteIdRef = useRef<string>("");
  const sessionCreatedAtRef = useRef<string>("");
  const sessionDateRef = useRef<string>("");
  const lastSavedSnapshotRef = useRef<string>("");
  const hasAutoSavedNoteRef = useRef<boolean>(false);
  const isAutoSavingRef = useRef<boolean>(false);
  const autoSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const videoTimeSecondsRef = useRef<number>(0);

  useEffect(() => {
    videoTimeSecondsRef.current = videoTimeSeconds;
  }, [videoTimeSeconds]);

  const getEditableSnapshot = (vals: {
    title: string;
    category: string;
    speaker: string;
    episodeNo: string;
    tagsStr: string;
    content: string;
    status: "Online" | "Draft" | "Archived";
  }) => JSON.stringify(vals);

  // Cek draft tersimpan saat modal dibuka untuk catatan baru
  useEffect(() => {
    if (isOpen && !noteToEdit && !initialDraft && typeof window !== "undefined") {
      const draftJson = localStorage.getItem("qk_editor_draft");
      if (draftJson) {
        try {
          const parsed = JSON.parse(draftJson);
          if (parsed && (parsed.title || parsed.content)) {
            setSavedDraft(parsed);
          }
        } catch {
          // ignore
        }
      }
    } else {
      setSavedDraft(null);
    }
  }, [isOpen, noteToEdit, initialDraft]);

  // Local crash-recovery draft (hanya sebelum note sempat tersimpan via auto-save)
  useEffect(() => {
    if (!isOpen || noteToEdit || hasAutoSavedNoteRef.current) return;
    if (typeof window === "undefined") return;

    if (title.trim() || content.trim()) {
      const timer = setTimeout(() => {
        if (hasAutoSavedNoteRef.current) return;
        const resumeUrl = activeVideoId
          ? buildYouTubeUrlWithTimestamp(activeVideoUrl || activeVideoId, videoTimeSeconds)
          : undefined;
        localStorage.setItem(
          "qk_editor_draft",
          JSON.stringify({
            title,
            category,
            speaker,
            episodeNo,
            tagsStr,
            content,
            videoId: activeVideoId,
            videoUrl: resumeUrl,
            videoTimeSeconds,
            updatedAt: new Date().toISOString(),
          })
        );
      }, 600);
      return () => clearTimeout(timer);
    }
  }, [
    isOpen,
    noteToEdit,
    title,
    category,
    speaker,
    episodeNo,
    tagsStr,
    content,
    activeVideoId,
    activeVideoUrl,
    videoTimeSeconds,
  ]);

  const handleRestoreDraft = () => {
    if (!savedDraft) return;
    setTitle(savedDraft.title || "");
    setCategory(savedDraft.category || "Lectures");
    setSpeaker(savedDraft.speaker || "");
    setEpisodeNo(savedDraft.episodeNo || "");
    setTagsStr(savedDraft.tagsStr || "");
    setContent(savedDraft.content || "");
    const yt =
      extractYouTubeInfo(savedDraft.videoUrl || "") ||
      extractYouTubeInfo(savedDraft.content || "") ||
      (savedDraft.videoId
        ? {
            videoId: savedDraft.videoId,
            baseUrl: `https://www.youtube.com/watch?v=${savedDraft.videoId}`,
            startSeconds: savedDraft.videoTimeSeconds || 0,
          }
        : null);
    if (yt) {
      const start = Math.max(yt.startSeconds, savedDraft.videoTimeSeconds || 0);
      setActiveVideoId(yt.videoId);
      setActiveVideoUrl(yt.baseUrl);
      setInitialStartSeconds(start);
      setVideoTimeSeconds(start);
      setTimestampInput(formatSecondsToTimestamp(start));
    }
    setSavedDraft(null);
  };

  const handleDiscardDraft = () => {
    if (typeof window !== "undefined") {
      localStorage.removeItem("qk_editor_draft");
    }
    setSavedDraft(null);
  };

  useEffect(() => {
    if (!isOpen) {
      if (autoSaveTimerRef.current) {
        clearTimeout(autoSaveTimerRef.current);
        autoSaveTimerRef.current = null;
      }
      return;
    }

    const nowIso = new Date().toISOString();
    hasAutoSavedNoteRef.current = Boolean(noteToEdit);
    isAutoSavingRef.current = false;
    setAutoSaveState("idle");
    setLastSavedTime("");

    if (noteToEdit) {
      const nextStatus: "Online" | "Draft" | "Archived" =
        noteToEdit.status === "Draft"
          ? "Draft"
          : noteToEdit.status === "Archived"
          ? "Archived"
          : "Online";
      const nextTitle = noteToEdit.title || "";
      const nextCategory = noteToEdit.category || "Lectures";
      const nextSpeaker = noteToEdit.speaker || "";
      const nextEpisodeNo = noteToEdit.episode_no || "";
      const nextTagsStr = (noteToEdit.tags || []).join(", ");
      const nextContent = noteToEdit.content || "";

      sessionNoteIdRef.current = noteToEdit.id;
      sessionCreatedAtRef.current = noteToEdit.created_at || nowIso;
      sessionDateRef.current = noteToEdit.date || formatFullDateTime(undefined, nowIso);
      lastSavedSnapshotRef.current = getEditableSnapshot({
        title: nextTitle,
        category: nextCategory,
        speaker: nextSpeaker,
        episodeNo: nextEpisodeNo,
        tagsStr: nextTagsStr,
        content: nextContent,
        status: nextStatus,
      });

      setTitle(nextTitle);
      setCategory(nextCategory);
      setSpeaker(nextSpeaker);
      setEpisodeNo(nextEpisodeNo);
      setTagsStr(nextTagsStr);
      setContent(nextContent);
      setStatus(nextStatus);

      const yt =
        extractYouTubeInfo(noteToEdit.source || "") ||
        extractYouTubeInfo(noteToEdit.content || "");
      setActiveVideoId(yt?.videoId);
      setActiveVideoUrl(yt?.baseUrl);
      const start = yt?.startSeconds ?? 0;
      setInitialStartSeconds(start);
      setVideoTimeSeconds(start);
      setTimestampInput(formatSecondsToTimestamp(start));
    } else if (initialDraft) {
      const nextTitle = initialDraft.title || "";
      const nextCategory = initialDraft.category || "Lectures";
      const nextSpeaker = initialDraft.speaker || "";
      const nextContent = initialDraft.content || "";

      sessionNoteIdRef.current = `note-${Date.now()}`;
      sessionCreatedAtRef.current = nowIso;
      sessionDateRef.current = formatFullDateTime(undefined, nowIso);
      lastSavedSnapshotRef.current = getEditableSnapshot({
        title: nextTitle,
        category: nextCategory,
        speaker: nextSpeaker,
        episodeNo: "",
        tagsStr: "",
        content: nextContent,
        status: "Online",
      });

      setTitle(nextTitle);
      setCategory(nextCategory);
      setSpeaker(nextSpeaker);
      setEpisodeNo("");
      setTagsStr("");
      setContent(nextContent);
      setStatus("Online");

      const yt =
        extractYouTubeInfo(initialDraft.videoUrl || "") ||
        (initialDraft.videoId
          ? {
              videoId: initialDraft.videoId,
              baseUrl: `https://www.youtube.com/watch?v=${initialDraft.videoId}`,
              startSeconds: 0,
            }
          : null);
      setActiveVideoId(yt?.videoId);
      setActiveVideoUrl(yt?.baseUrl);
      const start = yt?.startSeconds ?? 0;
      setInitialStartSeconds(start);
      setVideoTimeSeconds(start);
      setTimestampInput(formatSecondsToTimestamp(start));
    } else {
      sessionNoteIdRef.current = `note-${Date.now()}`;
      sessionCreatedAtRef.current = nowIso;
      sessionDateRef.current = formatFullDateTime(undefined, nowIso);
      lastSavedSnapshotRef.current = getEditableSnapshot({
        title: "",
        category: "Lectures",
        speaker: "",
        episodeNo: "",
        tagsStr: "",
        content: "",
        status: "Online",
      });

      setTitle("");
      setCategory("Lectures");
      setSpeaker("");
      setEpisodeNo("");
      setTagsStr("");
      setContent("");
      setStatus("Online");
      setActiveVideoId(undefined);
      setActiveVideoUrl(undefined);
      setInitialStartSeconds(0);
      setVideoTimeSeconds(0);
      setTimestampInput("00:00");
    }
    setShowLinkForm(false);
    setLinkText("");
    setLinkUrl("");
    setLinkError("");
    setLinkSelection(null);
    setEditorTab("write");
    setShowMiniPlayer(true);
    setIsEditingTimestamp(false);
    setShowQuranPicker(false);
    setQuranError("");
    setShowVoicePanel(Boolean(isOpen && autoStartVoice));
  }, [noteToEdit, initialDraft, isOpen, autoStartVoice]);

  // Listen to YouTube IFrame postMessage for live playback timestamp
  useEffect(() => {
    if (!isOpen || !activeVideoId || typeof window === "undefined") return;

    const handleMessage = (event: MessageEvent) => {
      const floored = extractYouTubeCurrentTimeFromMessage(event);
      if (floored !== null) {
        setVideoTimeSeconds(floored);
        if (!isEditingTimestamp) {
          setTimestampInput(formatSecondsToTimestamp(floored));
        }
      }
    };

    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, [isOpen, activeVideoId, isEditingTimestamp]);

  // Load 114 surah list once when Quran picker is opened
  useEffect(() => {
    if (!showQuranPicker || surahList.length > 0) return;

    if (typeof window !== "undefined") {
      const cached = localStorage.getItem("qk_equran_surahs_v2");
      if (cached) {
        try {
          const parsed = JSON.parse(cached);
          if (Array.isArray(parsed) && parsed.length > 0) {
            setSurahList(parsed);
            return;
          }
        } catch {
          // ignore
        }
      }
    }

    let cancelled = false;
    setQuranLoading(true);
    setQuranError("");
    fetch("https://equran.id/api/v2/surat")
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((json) => {
        if (cancelled) return;
        const list: SurahSummary[] = Array.isArray(json?.data)
          ? json.data.map((s: any) => ({
              nomor: Number(s.nomor),
              namaLatin: String(s.namaLatin || ""),
              jumlahAyat: Number(s.jumlahAyat || 1),
              arti: String(s.arti || ""),
            }))
          : [];
        if (list.length > 0) {
          setSurahList(list);
          if (typeof window !== "undefined") {
            localStorage.setItem("qk_equran_surahs_v2", JSON.stringify(list));
          }
        } else {
          setQuranError("Daftar surat Al-Qur'an gagal dimuat.");
        }
      })
      .catch(() => {
        if (!cancelled) {
          setQuranError("Tidak bisa terhubung ke EQuran.id. Cek koneksi internet.");
        }
      })
      .finally(() => {
        if (!cancelled) setQuranLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [showQuranPicker, surahList.length]);

  const buildNotePayload = () => {
    const tags = tagsStr
      .split(",")
      .map((t) => t.trim().replace(/^#/, ""))
      .filter(Boolean);

    const liveVideoSec = videoTimeSecondsRef.current;
    const parsedInputSeconds = parseTimestampToSeconds(timestampInput);
    const resumeSeconds =
      liveVideoSec > 0
        ? liveVideoSec
        : parsedInputSeconds !== null
        ? parsedInputSeconds
        : initialStartSeconds;

    let finalSource = noteToEdit?.source;
    let finalContent = content;

    if (activeVideoId) {
      const updatedVideoUrl = buildYouTubeUrlWithTimestamp(
        activeVideoUrl || activeVideoId,
        resumeSeconds
      );
      finalSource = updatedVideoUrl;
      // Perbarui URL pada baris "Sumber Video: [judul](url)" agar selalu menyimpan menit terakhir ditonton
      finalContent = content.replace(
        /^(Sumber Video:\s*\[[^\]]+\]\()([^)\s]+)(\))/m,
        (_, prefix, existingUrl, suffix) => {
          const info = extractYouTubeInfo(existingUrl);
          if (info && info.videoId === activeVideoId) {
            return `${prefix}${updatedVideoUrl}${suffix}`;
          }
          return `${prefix}${existingUrl}${suffix}`;
        }
      );
    }

    const nowIso = new Date().toISOString();
    const note: NoteItem = {
      id: sessionNoteIdRef.current || (noteToEdit ? noteToEdit.id : `note-${Date.now()}`),
      title: title.trim() || "Untitled Note",
      category,
      speaker: speaker.trim() || undefined,
      source: finalSource,
      episode_no: episodeNo.trim() || undefined,
      tags,
      status,
      is_pinned: noteToEdit?.is_pinned,
      is_favorite: noteToEdit?.is_favorite,
      created_by: noteToEdit?.created_by,
      date: sessionDateRef.current || noteToEdit?.date || formatFullDateTime(undefined, nowIso),
      content: finalContent,
      created_at: sessionCreatedAtRef.current || noteToEdit?.created_at || nowIso,
      updated_at: nowIso,
    };

    const snapshot = getEditableSnapshot({
      title,
      category,
      speaker,
      episodeNo,
      tagsStr,
      content,
      status,
    });

    return { note, snapshot };
  };

  const persistAutoSave = async () => {
    if (!isOpen || isSaving || isAutoSavingRef.current) return;
    if (!title.trim() && !content.trim()) return;

    const { note, snapshot } = buildNotePayload();
    if (snapshot === lastSavedSnapshotRef.current) return;

    isAutoSavingRef.current = true;
    setAutoSaveState("saving");
    try {
      await onSave(note);
      lastSavedSnapshotRef.current = snapshot;
      hasAutoSavedNoteRef.current = true;
      if (typeof window !== "undefined") {
        localStorage.removeItem("qk_editor_draft");
      }
      setSavedDraft(null);
      setAutoSaveState("saved");
      setLastSavedTime(
        new Date().toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        })
      );
    } catch {
      setAutoSaveState("error");
    } finally {
      isAutoSavingRef.current = false;
    }
  };

  // Auto-save real-time ke daftar catatan & cloud (debounced 1.5 detik)
  useEffect(() => {
    if (!isOpen) return;
    if (!title.trim() && !content.trim()) return;

    const currentSnapshot = getEditableSnapshot({
      title,
      category,
      speaker,
      episodeNo,
      tagsStr,
      content,
      status,
    });
    if (currentSnapshot === lastSavedSnapshotRef.current) return;

    if (autoSaveTimerRef.current) {
      clearTimeout(autoSaveTimerRef.current);
    }
    autoSaveTimerRef.current = setTimeout(() => {
      persistAutoSave();
    }, 1500);

    return () => {
      if (autoSaveTimerRef.current) {
        clearTimeout(autoSaveTimerRef.current);
        autoSaveTimerRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, title, category, speaker, episodeNo, tagsStr, content, status]);

  if (!isOpen) return null;

  // Formatting tools implementation matching the user's reference image
  const applyFormatting = (action: string) => {
    const textarea = textareaRef.current;
    if (!textarea) return;

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const selected = content.substring(start, end);

    let replacement = "";

    switch (action) {
      case "Title":
        replacement = selected ? `\n# ${selected}\n` : `\n# Judul Catatan\n`;
        break;
      case "Heading":
        replacement = selected ? `\n## ${selected}\n` : `\n## Heading Baru\n`;
        break;
      case "Subheading":
        replacement = selected ? `\n### ${selected}\n` : `\n### Subheading Baru\n`;
        break;
      case "Body":
        replacement = selected ? selected.replace(/^[#>\s\-•*]+/gm, "") : `Teks paragraf biasa`;
        break;
      case "Bold":
        replacement = selected ? `**${selected}**` : `**teks tebal**`;
        break;
      case "Italic":
        replacement = selected ? `*${selected}*` : `*teks miring*`;
        break;
      case "Highlight":
        replacement = selected ? `==${selected}==` : `==teks disorot==`;
        break;
      case "Quote":
        replacement = selected ? `\n> ${selected}\n` : `\n> Kutipan atau faidah ilmu...\n`;
        break;
      case "Bullets":
        replacement = selected ? `\n- ${selected}\n` : `\n- Poin catatan\n`;
        break;
      case "Numbered":
        replacement = selected ? `\n1. ${selected}\n` : `\n1. Poin pertama\n`;
        break;
      case "Align left":
        replacement = selected ? `\n:::left\n${selected}\n:::\n` : `\n:::left\nTeks rata kiri\n:::\n`;
        break;
      case "Center":
        replacement = selected ? `\n:::center\n${selected}\n:::\n` : `\n:::center\nTeks rata tengah\n:::\n`;
        break;
      case "Align right":
        replacement = selected ? `\n:::right\n${selected}\n:::\n` : `\n:::right\nTeks rata kanan\n:::\n`;
        break;
      case "Justify":
        replacement = selected ? `\n:::justify\n${selected}\n:::\n` : `\n:::justify\nTeks rata kiri-kanan\n:::\n`;
        break;
      default:
        return;
    }

    const newContent = content.substring(0, start) + replacement + content.substring(end);
    setContent(newContent);

    setTimeout(() => {
      textarea.focus();
      const newCursor = start + replacement.length;
      textarea.setSelectionRange(newCursor, newCursor);
    }, 10);
  };

  const handleInsertSymbol = (symbol: string) => {
    const textarea = textareaRef.current;
    if (!textarea) return;

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const newContent = content.substring(0, start) + symbol + content.substring(end);
    setContent(newContent);

    setTimeout(() => {
      textarea.focus();
      const newCursor = start + symbol.length;
      textarea.setSelectionRange(newCursor, newCursor);
    }, 10);
  };

  const handleInsertSnippet = (type: "arabic" | "translation") => {
    let snippet = "";
    if (type === "arabic") {
      snippet = "\n:::arabic\nبِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ\n:::\n";
    } else if (type === "translation") {
      snippet = '\n*Artinya: “Tuliskan terjemahan atau kutipan di sini...”*\n';
    }
    setContent((prev) => prev + snippet);
  };

  const insertAtCursor = (snippet: string) => {
    const textarea = textareaRef.current;
    if (!textarea) {
      setContent((prev) => prev + snippet);
      return;
    }
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const next = content.substring(0, start) + snippet + content.substring(end);
    setContent(next);
    setTimeout(() => {
      textarea.focus();
      const cursor = start + snippet.length;
      textarea.setSelectionRange(cursor, cursor);
    }, 10);
  };

  const handleInsertTimestamp = () => {
    if (!activeVideoId) return;
    const parsedSecs = parseTimestampToSeconds(timestampInput);
    const secs = parsedSecs !== null ? parsedSecs : videoTimeSeconds;
    const label = formatSecondsToTimestamp(secs);
    const resumeUrl = buildYouTubeUrlWithTimestamp(activeVideoUrl || activeVideoId, secs);
    insertAtCursor(`[⏱️ ${label}](${resumeUrl}) `);
    setIsEditingTimestamp(false);
  };

  const handleInsertQuranAyat = async () => {
    setQuranError("");
    setQuranLoading(true);
    try {
      let surahData = surahCacheRef.current[selectedSurahNo];
      if (!surahData) {
        const res = await fetch(`https://equran.id/api/v2/surat/${selectedSurahNo}`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = await res.json();
        surahData = json?.data;
        if (surahData) {
          surahCacheRef.current[selectedSurahNo] = surahData;
        }
      }

      const ayatList: any[] = Array.isArray(surahData?.ayat) ? surahData.ayat : [];
      const found = ayatList.find((a) => Number(a?.nomorAyat) === Number(selectedAyatNo));
      if (!found || typeof found?.teksArab !== "string" || typeof found?.teksIndonesia !== "string") {
        throw new Error("Ayat tidak ditemukan.");
      }

      const surahName = surahData?.namaLatin || `Surat ${selectedSurahNo}`;
      const block = `\n:::arabic\n${found.teksArab.trim()}\n:::\n*Artinya: “${found.teksIndonesia.trim()}” (QS. ${surahName}: ${found.nomorAyat})*\n`;
      insertAtCursor(block);
      setShowQuranPicker(false);
    } catch (err: any) {
      setQuranError(err?.message || "Gagal mengambil ayat Al-Qur'an.");
    } finally {
      setQuranLoading(false);
    }
  };

  const handleOpenLinkForm = () => {
    const textarea = textareaRef.current;
    if (textarea) {
      const start = textarea.selectionStart;
      const end = textarea.selectionEnd;
      setLinkSelection({ start, end });
      setLinkText(content.substring(start, end));
    } else {
      setLinkSelection(null);
      setLinkText("");
    }
    setLinkUrl("");
    setLinkError("");
    setShowLinkForm((prev) => !prev);
  };

  const handleInsertLink = () => {
    const safeUrl = sanitizeSafeUrl(linkUrl);
    if (!safeUrl) {
      setLinkError("Masukkan URL yang valid (http:// atau https://).");
      return;
    }

    const label = linkText.trim() || safeUrl;
    const markdownLink = `[${label}](${safeUrl})`;

    const start = linkSelection ? linkSelection.start : content.length;
    const end = linkSelection ? linkSelection.end : content.length;
    const newContent = content.substring(0, start) + markdownLink + content.substring(end);
    setContent(newContent);

    setShowLinkForm(false);
    setLinkText("");
    setLinkUrl("");
    setLinkError("");
    setLinkSelection(null);

    setTimeout(() => {
      const textarea = textareaRef.current;
      if (textarea) {
        textarea.focus();
        const cursor = start + markdownLink.length;
        textarea.setSelectionRange(cursor, cursor);
      }
    }, 10);
  };

  const handleCloseModal = async () => {
    if (autoSaveTimerRef.current) {
      clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }
    const currentSnapshot = getEditableSnapshot({
      title,
      category,
      speaker,
      episodeNo,
      tagsStr,
      content,
      status,
    });
    if ((title.trim() || content.trim()) && currentSnapshot !== lastSavedSnapshotRef.current && !isSaving) {
      setIsSaving(true);
      try {
        await persistAutoSave();
      } finally {
        setIsSaving(false);
      }
    }
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;
    if (autoSaveTimerRef.current) {
      clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }
    setIsSaving(true);
    try {
      const { note, snapshot } = buildNotePayload();
      await onSave(note);
      lastSavedSnapshotRef.current = snapshot;
      hasAutoSavedNoteRef.current = true;
      if (typeof window !== "undefined") {
        localStorage.removeItem("qk_editor_draft");
      }
      setSavedDraft(null);
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className={`rounded-t-3xl sm:rounded-3xl border w-full max-w-lg md:max-w-2xl lg:max-w-3xl max-h-[92vh] flex flex-col shadow-2xl animate-in slide-in-from-bottom duration-200 ${styles.modalBg}`}>
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-black/10 flex items-center justify-between gap-2">
          <h2 className="text-base font-bold shrink-0">
            {noteToEdit ? "Edit Catatan" : "Catatan Baru"}
          </h2>

          {/* Write / Preview Tab Toggle */}
          <div className="flex bg-black/5 p-0.5 rounded-xl">
            <button
              type="button"
              onClick={() => setEditorTab("write")}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 transition ${
                editorTab === "write" ? `${styles.primaryBtn} shadow-sm` : "opacity-70 hover:opacity-100"
              }`}
            >
              <PenLine className="w-3 h-3" />
              <span>Tulis</span>
            </button>
            <button
              type="button"
              onClick={() => setEditorTab("preview")}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 transition ${
                editorTab === "preview" ? `${styles.primaryBtn} shadow-sm` : "opacity-70 hover:opacity-100"
              }`}
            >
              <Eye className="w-3 h-3" />
              <span>Pratinjau</span>
            </button>
          </div>

          <button
            type="button"
            onClick={handleCloseModal}
            disabled={isSaving}
            className="w-8 h-8 rounded-full hover:bg-black/5 flex items-center justify-center opacity-70 shrink-0 disabled:opacity-30"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mini Sticky YouTube Player (ketika mencatat dari YouTube Carousel) */}
        {activeVideoId && (
          <div className="px-5 pt-3 pb-1 border-b border-black/5">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[11px] font-bold opacity-80 flex items-center gap-1.5">
                <span>🎬</span>
                <span>Video Kajian Aktif</span>
              </span>
              <button
                type="button"
                onClick={() => setShowMiniPlayer((prev) => !prev)}
                className={`text-[11px] font-semibold flex items-center gap-1 ${styles.accentText}`}
              >
                <span>{showMiniPlayer ? "Sembunyikan" : "Tampilkan"}</span>
                {showMiniPlayer ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>
            </div>

            {showMiniPlayer && (
              <div className="aspect-video w-full max-h-40 rounded-2xl overflow-hidden bg-black mb-2 shadow-sm">
                <iframe
                  ref={miniIframeRef}
                  src={`https://www.youtube-nocookie.com/embed/${activeVideoId}?enablejsapi=1&rel=0${
                    initialStartSeconds > 0 ? `&start=${initialStartSeconds}` : ""
                  }`}
                  title={title || "Video Kajian"}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                  onLoad={() => {
                    miniIframeRef.current?.contentWindow?.postMessage(
                      JSON.stringify({ event: "listening", id: 1, channel: "widget" }),
                      "https://www.youtube-nocookie.com"
                    );
                  }}
                  className="w-full h-full border-0"
                />
              </div>
            )}
          </div>
        )}

        {/* Draft Recovery Alert */}
        {savedDraft && !noteToEdit && (
          <div className="mx-5 mt-3 p-3 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 flex items-center justify-between text-xs animate-in fade-in">
            <div className="flex items-center gap-2 min-w-0 pr-2">
              <span className="text-base">📝</span>
              <span className="truncate">
                Ada draft otomatis yang belum tersimpan{" "}
                <span className="opacity-75">
                  ({new Date(savedDraft.updatedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })})
                </span>
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleRestoreDraft}
                className="px-2.5 py-1 bg-amber-600 hover:bg-amber-700 text-white rounded-lg font-bold text-[11px] transition active:scale-95 shadow-sm"
              >
                Pulihkan
              </button>
              <button
                type="button"
                onClick={handleDiscardDraft}
                className="px-2 py-1 hover:bg-amber-100 text-amber-800 rounded-lg text-[11px] transition"
              >
                Buang
              </button>
            </div>
          </div>
        )}

        {/* Scrollable Form Body */}
        <form onSubmit={handleSubmit} className="p-5 overflow-y-auto space-y-4 flex-1">
          {/* Title */}
          <div>
            <label className="block text-xs font-semibold opacity-85 mb-1">
              Judul Catatan / Kajian *
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Contoh: 268 | Tadzkaratus Saami'"
              className={`w-full px-3.5 py-2.5 rounded-xl border text-sm focus:outline-none focus:ring-2 ${styles.inputBg} ${styles.ringFocus}`}
            />
          </div>

          {/* Category & Episode */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold opacity-85 mb-1">
                Kategori
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className={`w-full px-3 py-2.5 rounded-xl border text-xs focus:outline-none focus:ring-2 ${styles.inputBg} ${styles.ringFocus}`}
              >
                {categories
                  .filter((c) => c.id !== "all")
                  .map((c) => (
                    <option key={c.id} value={c.name}>
                      {c.name}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold opacity-85 mb-1">
                No. Episode / Seri
              </label>
              <input
                type="text"
                value={episodeNo}
                onChange={(e) => setEpisodeNo(e.target.value)}
                placeholder="Contoh: No. 268 / Eps #5"
                className={`w-full px-3.5 py-2.5 rounded-xl border text-xs focus:outline-none focus:ring-2 ${styles.inputBg} ${styles.ringFocus}`}
              />
            </div>
          </div>

          {/* Speaker / Pemateri & Tags */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold opacity-85 mb-1">
                Pemateri / Ustadz / Podcast
              </label>
              <input
                type="text"
                value={speaker}
                onChange={(e) => setSpeaker(e.target.value)}
                placeholder="Contoh: Ustadz Nuzul Dzikri"
                className={`w-full px-3.5 py-2.5 rounded-xl border text-xs focus:outline-none focus:ring-2 ${styles.inputBg} ${styles.ringFocus}`}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold opacity-85 mb-1">
                Tags (Pisahkan koma)
              </label>
              <input
                type="text"
                value={tagsStr}
                onChange={(e) => setTagsStr(e.target.value)}
                placeholder="sabar, tazkiyah, adab"
                className={`w-full px-3.5 py-2.5 rounded-xl border text-xs focus:outline-none focus:ring-2 ${styles.inputBg} ${styles.ringFocus}`}
              />
            </div>
          </div>

          {/* FORMAT PENULISAN (Compact, Single-Line Horizontal Toolbar) */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-700 flex items-center gap-1">
                <Sparkles className={`w-3.5 h-3.5 ${styles.accentIcon}`} />
                <span>Format Teks</span>
              </label>
              <span className="text-[10px] text-slate-400">Geser untuk opsi lainnya ➔</span>
            </div>

            {/* Horizontal Scrollable Sleek Toolbar Strip */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-1.5 px-2 bg-slate-50 border border-slate-200/80 rounded-xl">
              <button
                type="button"
                onClick={() => {
                  setShowVoicePanel((prev) => !prev);
                  setShowQuranPicker(false);
                  setShowLinkForm(false);
                }}
                className={`whitespace-nowrap px-2.5 py-1 text-xs font-bold rounded-lg border active:scale-95 transition shrink-0 flex items-center gap-1 ${
                  showVoicePanel ? styles.primaryBtn : styles.badgeBg
                }`}
                title="Rekam Suara -> Poin Penting Otomatis"
              >
                <Mic className="w-3 h-3" />
                <span>Suara</span>
              </button>
              <button
                type="button"
                onClick={() => applyFormatting("Title")}
                className="whitespace-nowrap px-2.5 py-1 text-xs font-semibold rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-black/5 hover:border-slate-300 active:scale-95 transition shrink-0"
                title="Format sebagai Title (#)"
              >
                Title
              </button>
              <button
                type="button"
                onClick={() => applyFormatting("Heading")}
                className="whitespace-nowrap px-2.5 py-1 text-xs font-semibold rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-black/5 hover:border-slate-300 active:scale-95 transition shrink-0"
                title="Format sebagai Heading (##)"
              >
                Heading
              </button>
              <button
                type="button"
                onClick={() => applyFormatting("Subheading")}
                className="whitespace-nowrap px-2.5 py-1 text-xs font-semibold rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-black/5 hover:border-slate-300 active:scale-95 transition shrink-0"
                title="Format sebagai Subheading (###)"
              >
                Subheading
              </button>
              <button
                type="button"
                onClick={() => applyFormatting("Body")}
                className="whitespace-nowrap px-2.5 py-1 text-xs font-medium rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-black/5 hover:border-slate-300 active:scale-95 transition shrink-0"
                title="Format sebagai Body biasa"
              >
                Body
              </button>
              <button
                type="button"
                onClick={() => applyFormatting("Bold")}
                className="whitespace-nowrap px-2.5 py-1 text-xs font-bold rounded-lg bg-white border border-slate-200 text-slate-800 hover:bg-black/5 hover:border-slate-300 active:scale-95 transition shrink-0"
                title="Format Bold (**teks**)"
              >
                Bold
              </button>
              <button
                type="button"
                onClick={() => applyFormatting("Italic")}
                className="whitespace-nowrap px-2.5 py-1 text-xs font-semibold italic rounded-lg bg-white border border-slate-200 text-slate-800 hover:bg-black/5 hover:border-slate-300 active:scale-95 transition shrink-0"
                title="Format Italic (*teks*)"
              >
                Italic
              </button>
              <button
                type="button"
                onClick={() => applyFormatting("Highlight")}
                className="whitespace-nowrap px-2.5 py-1 text-xs font-semibold rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-rose-50 hover:text-rose-800 hover:border-rose-300 active:scale-95 transition shrink-0"
                title="Format Highlight Pink (==teks==)"
              >
                Highlight
              </button>
              <button
                type="button"
                onClick={handleOpenLinkForm}
                className={`whitespace-nowrap px-2.5 py-1 text-xs font-semibold rounded-lg border active:scale-95 transition shrink-0 flex items-center gap-1 ${
                  showLinkForm
                    ? `${styles.badgeBg}`
                    : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
                }`}
                title="Sisipkan Hyperlink ([teks](url))"
              >
                <Link2 className="w-3 h-3" />
                <span>Link</span>
              </button>
              <button
                type="button"
                onClick={() => applyFormatting("Quote")}
                className="whitespace-nowrap px-2.5 py-1 text-xs font-medium rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-black/5 hover:border-slate-300 active:scale-95 transition shrink-0"
                title="Format Quote (>)"
              >
                Quote
              </button>
              <button
                type="button"
                onClick={() => applyFormatting("Bullets")}
                className="whitespace-nowrap px-2.5 py-1 text-xs font-medium rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-black/5 hover:border-slate-300 active:scale-95 transition shrink-0"
                title="Format Bullet List (-)"
              >
                Bullets
              </button>
              <button
                type="button"
                onClick={() => applyFormatting("Numbered")}
                className="whitespace-nowrap px-2.5 py-1 text-xs font-medium rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-black/5 hover:border-slate-300 active:scale-95 transition shrink-0"
                title="Format Numbered List (1.)"
              >
                Numbered
              </button>
              <button
                type="button"
                onClick={() => applyFormatting("Center")}
                className="whitespace-nowrap px-2.5 py-1 text-xs font-medium rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-black/5 hover:border-slate-300 active:scale-95 transition shrink-0"
                title="Format Rata Tengah"
              >
                Center
              </button>
              <button
                type="button"
                onClick={() => applyFormatting("Align left")}
                className="whitespace-nowrap px-2.5 py-1 text-xs font-medium rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-black/5 hover:border-slate-300 active:scale-95 transition shrink-0"
                title="Format Rata Kiri"
              >
                Align left
              </button>
              <button
                type="button"
                onClick={() => applyFormatting("Align right")}
                className="whitespace-nowrap px-2.5 py-1 text-xs font-medium rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-black/5 hover:border-slate-300 active:scale-95 transition shrink-0"
                title="Format Rata Kanan"
              >
                Align right
              </button>
              <button
                type="button"
                onClick={() => applyFormatting("Justify")}
                className="whitespace-nowrap px-2.5 py-1 text-xs font-medium rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-black/5 hover:border-slate-300 active:scale-95 transition shrink-0"
                title="Format Rata Kanan-Kiri"
              >
                Justify
              </button>
              <button
                type="button"
                onClick={() => handleInsertSnippet("arabic")}
                className={`whitespace-nowrap px-2.5 py-1 text-xs font-semibold rounded-lg border active:scale-95 transition shrink-0 ${styles.badgeBg}`}
              >
                + Teks Arab
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowQuranPicker((prev) => !prev);
                  setShowLinkForm(false);
                }}
                className={`whitespace-nowrap px-2.5 py-1 text-xs font-semibold rounded-lg border active:scale-95 transition shrink-0 flex items-center gap-1 ${
                  showQuranPicker ? styles.primaryBtn : styles.badgeBg
                }`}
                title="Cari & Sisipkan Ayat Al-Qur'an Otomatis"
              >
                <BookOpen className="w-3 h-3" />
                <span>+ Cari Ayat</span>
              </button>
              {activeVideoId && (
                <button
                  type="button"
                  onClick={handleInsertTimestamp}
                  className={`whitespace-nowrap px-2.5 py-1 text-xs font-semibold rounded-lg border active:scale-95 transition shrink-0 flex items-center gap-1 ${styles.badgeAltBg}`}
                  title="Sisipkan Timestamp Menit Video Saat Ini"
                >
                  <Clock3 className="w-3 h-3" />
                  <span>+ Timestamp ({timestampInput})</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => handleInsertSnippet("translation")}
                className="whitespace-nowrap px-2.5 py-1 text-xs font-semibold rounded-lg bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100 active:scale-95 transition shrink-0"
              >
                + Terjemahan
              </button>

              {/* Islamic Shortcut Symbols */}
              <div className="h-4 w-px bg-slate-200 mx-0.5 shrink-0" />
              <button
                type="button"
                onClick={() => handleInsertSymbol(" ﷺ ")}
                className={`whitespace-nowrap px-2 py-1 text-xs font-bold rounded-lg border active:scale-95 transition shrink-0 ${styles.badgeBg}`}
                title="Shalallahu 'alaihi wa sallam (ﷺ)"
              >
                ﷺ
              </button>
              <button
                type="button"
                onClick={() => handleInsertSymbol(" ﷻ ")}
                className={`whitespace-nowrap px-2 py-1 text-xs font-bold rounded-lg border active:scale-95 transition shrink-0 ${styles.badgeBg}`}
                title="Jalla Jalaluh (ﷻ)"
              >
                ﷻ
              </button>
              <button
                type="button"
                onClick={() => handleInsertSymbol(" ﷸ ")}
                className={`whitespace-nowrap px-2 py-1 text-xs font-bold rounded-lg border active:scale-95 transition shrink-0 ${styles.badgeBg}`}
                title="Radhiyallahu 'anhu (ﷸ)"
              >
                ﷸ
              </button>
              <button
                type="button"
                onClick={() => handleInsertSymbol(" ﷷ ")}
                className={`whitespace-nowrap px-2 py-1 text-xs font-bold rounded-lg border active:scale-95 transition shrink-0 ${styles.badgeBg}`}
                title="Rahimahullah (ﷷ)"
              >
                ﷷ
              </button>
              <button
                type="button"
                onClick={() => handleInsertSymbol(" ﷽ ")}
                className={`whitespace-nowrap px-2 py-1 text-xs font-bold rounded-lg border active:scale-95 transition shrink-0 ${styles.badgeBg}`}
                title="Bismillahir Rahmanir Rahim (﷽)"
              >
                ﷽
              </button>
            </div>

            {activeVideoId && (
              <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-black/5 text-[11px]">
                <span className="opacity-75">Timestamp video (mm:ss):</span>
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={timestampInput}
                    onFocus={() => setIsEditingTimestamp(true)}
                    onBlur={() => setIsEditingTimestamp(false)}
                    onChange={(e) => setTimestampInput(e.target.value)}
                    placeholder="05:30"
                    className={`w-16 px-2 py-0.5 rounded-lg border text-center font-mono text-xs focus:outline-none ${styles.inputBg}`}
                  />
                  <button
                    type="button"
                    onClick={handleInsertTimestamp}
                    className={`px-2.5 py-1 rounded-lg font-bold transition ${styles.primaryBtn}`}
                  >
                    Sisip
                  </button>
                </div>
              </div>
            )}

            {showVoicePanel && (
              <VoiceRecorderPanel
                theme={theme}
                autoStart={autoStartVoice}
                onInsertPoints={(formattedText, suggestedTitle) => {
                  setEditorTab("write");
                  const textarea = textareaRef.current;
                  if (textarea) {
                    const start = textarea.selectionStart ?? content.length;
                    const end = textarea.selectionEnd ?? content.length;
                    const prefix = start > 0 && !content.slice(0, start).endsWith("\n") ? "\n\n" : "";
                    const suffix = end < content.length && !content.slice(end).startsWith("\n") ? "\n\n" : "";
                    const nextContent =
                      content.slice(0, start) + prefix + formattedText + suffix + content.slice(end);
                    setContent(nextContent);
                  } else {
                    setContent((prev) => (prev.trim() ? `${prev.trim()}\n\n${formattedText}` : formattedText));
                  }
                  if (!title.trim() && suggestedTitle) {
                    setTitle(suggestedTitle);
                  }
                }}
                onClose={() => setShowVoicePanel(false)}
              />
            )}

            {showQuranPicker && (
              <div className={`p-3 rounded-xl border space-y-2.5 animate-in fade-in ${styles.badgeBg}`}>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold flex items-center gap-1.5">
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>Sisip Ayat Al-Qur&apos;an (Kemenag)</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowQuranPicker(false)}
                    className="text-[11px] opacity-70 hover:opacity-100"
                  >
                    Tutup ✕
                  </button>
                </div>

                <input
                  type="text"
                  value={surahQuery}
                  onChange={(e) => {
                    const val = e.target.value;
                    setSurahQuery(val);
                    const q = val.toLowerCase().trim();
                    const firstMatch = surahList.find(
                      (s) =>
                        s.namaLatin.toLowerCase().includes(q) ||
                        String(s.nomor) === q
                    );
                    if (firstMatch) {
                      setSelectedSurahNo(firstMatch.nomor);
                      setSelectedAyatNo(1);
                    }
                  }}
                  placeholder="Cari nama atau nomor surat (mis. Al-Baqarah / 2)..."
                  className={`w-full px-3 py-1.5 rounded-lg border text-xs focus:outline-none focus:ring-2 ${styles.inputBg} ${styles.ringFocus}`}
                />

                <div className="grid grid-cols-3 gap-2">
                  <select
                    value={selectedSurahNo}
                    onChange={(e) => {
                      setSelectedSurahNo(Number(e.target.value));
                      setSelectedAyatNo(1);
                    }}
                    className={`col-span-2 px-2.5 py-1.5 rounded-lg border text-xs focus:outline-none ${styles.inputBg}`}
                  >
                    {(surahList.length > 0
                      ? surahList.filter((s) => {
                          const q = surahQuery.toLowerCase().trim();
                          if (!q) return true;
                          return (
                            s.namaLatin.toLowerCase().includes(q) ||
                            s.arti.toLowerCase().includes(q) ||
                            String(s.nomor).includes(q)
                          );
                        })
                      : [{ nomor: 1, namaLatin: "Al-Fatihah", jumlahAyat: 7, arti: "Pembukaan" }]
                    ).map((s) => (
                      <option key={s.nomor} value={s.nomor}>
                        {s.nomor}. {s.namaLatin} ({s.jumlahAyat} ayat)
                      </option>
                    ))}
                  </select>

                  <input
                    type="number"
                    min={1}
                    max={surahList.find((s) => s.nomor === selectedSurahNo)?.jumlahAyat || 286}
                    value={selectedAyatNo}
                    onChange={(e) => setSelectedAyatNo(Math.max(1, Number(e.target.value) || 1))}
                    placeholder="Ayat"
                    className={`px-2.5 py-1.5 rounded-lg border text-xs focus:outline-none ${styles.inputBg}`}
                  />
                </div>

                {quranError && (
                  <p className="text-[11px] text-rose-600 font-medium">{quranError}</p>
                )}

                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={quranLoading}
                    onClick={handleInsertQuranAyat}
                    className={`px-3.5 py-1.5 rounded-lg text-[11px] font-bold transition disabled:opacity-50 ${styles.primaryBtn}`}
                  >
                    {quranLoading ? "Mengambil Ayat..." : "Sisipkan Ayat"}
                  </button>
                </div>
              </div>
            )}

            {showLinkForm && (
              <div className={`p-3 rounded-xl border space-y-2 animate-in fade-in ${styles.badgeBg}`}>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={linkText}
                    onChange={(e) => setLinkText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleInsertLink();
                      }
                    }}
                    placeholder="Teks link (opsional)"
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-400"
                  />
                  <input
                    type="text"
                    value={linkUrl}
                    onChange={(e) => {
                      setLinkUrl(e.target.value);
                      if (linkError) setLinkError("");
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleInsertLink();
                      }
                    }}
                    placeholder="https://contoh.com"
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-400"
                  />
                </div>
                {linkError && (
                  <p className="text-[11px] text-rose-600 font-medium">{linkError}</p>
                )}
                <div className="flex items-center justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setShowLinkForm(false);
                      setLinkError("");
                    }}
                    className="px-2.5 py-1 rounded-lg text-[11px] font-semibold text-slate-600 hover:bg-slate-200/60 transition"
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    onClick={handleInsertLink}
                    className={`px-3 py-1 rounded-lg text-[11px] font-bold transition ${styles.primaryBtn}`}
                  >
                    Sisipkan Link
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Content Body: Tulis vs Pratinjau */}
          {editorTab === "write" ? (
            <div>
              <textarea
                ref={textareaRef}
                required
                rows={11}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Tuliskan intisari ceramah atau gunakan tombol format di atas..."
                className={`w-full p-3.5 rounded-xl border border-slate-200 text-sm font-sans focus:outline-none focus:ring-2 leading-relaxed ${styles.inputBg} ${styles.ringFocus}`}
              />
            </div>
          ) : (
            <div className={`min-h-[260px] p-4 rounded-xl border overflow-y-auto ${styles.inputBg}`}>
              {content.trim() ? (
                <NoteContentRenderer content={content} readingTheme={theme} />
              ) : (
                <p className="text-xs opacity-60 italic">
                  Belum ada teks untuk dipratinjau. Pindah ke tab Tulis untuk mulai mencatat.
                </p>
              )}
            </div>
          )}

          {/* Footer Submit & Auto-Save Status */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            <div className="flex items-center gap-2.5 flex-wrap">
              <div className="flex items-center gap-1.5">
                <label className="text-xs opacity-75">Status:</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as any)}
                  className={`text-xs px-2 py-1 rounded-lg border font-medium ${styles.inputBg}`}
                >
                  <option value="Online">Posted</option>
                  <option value="Draft">Draft</option>
                  <option value="Archived">Arsip</option>
                </select>
              </div>

              {autoSaveState === "saving" && (
                <span className="inline-flex items-center gap-1 text-[11px] opacity-75">
                  <Loader2 className="w-3 h-3 animate-spin" />
                  <span>Auto-saving...</span>
                </span>
              )}
              {autoSaveState === "saved" && (
                <span className={`inline-flex items-center gap-1 text-[11px] font-medium ${styles.accentText}`}>
                  <Check className="w-3 h-3" />
                  <span>Tersimpan {lastSavedTime}</span>
                </span>
              )}
              {autoSaveState === "error" && (
                <span className="text-[11px] text-rose-600 font-medium">
                  Gagal auto-save (tersimpan di draft lokal)
                </span>
              )}
            </div>

            <button
              type="submit"
              disabled={isSaving}
              className={`px-5 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 shadow-md hover:scale-105 active:scale-95 transition disabled:opacity-60 disabled:pointer-events-none ${styles.primaryBtn}`}
            >
              {isSaving ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Menyimpan...</span>
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" />
                  <span>Simpan Catatan</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
