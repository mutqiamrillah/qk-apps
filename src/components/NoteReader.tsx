"use client";

import React, { useState, useMemo } from "react";
import {
  ChevronLeft,
  Trash2,
  Edit3,
  ChevronDown,
  Check,
  Pin,
  Sparkles,
  Sun,
  Moon,
  BookOpen,
  Clock,
  Copy,
  Star,
  Heart,
  Archive,
  ArchiveRestore,
  RotateCcw,
  Loader2,
  Download,
  UserCheck,
} from "lucide-react";
import {
  NoteItem,
  AppTheme,
  formatFullDateTime,
  calculateReadingStats,
  exportSingleNoteAsJson,
} from "@/lib/types";
import { THEME_STYLES } from "@/lib/theme";
import { NoteContentRenderer } from "./NoteContentRenderer";

interface NoteReaderProps {
  note: NoteItem;
  theme?: AppTheme;
  currentUserName?: string;
  onThemeChange?: (theme: AppTheme) => void;
  onBack: () => void;
  onDelete: (id: string) => Promise<void> | void;
  onRestore?: (id: string) => Promise<void> | void;
  onEdit: (note: NoteItem) => void;
  onTogglePin?: (note: NoteItem) => Promise<void> | void;
  onToggleFavorite?: (note: NoteItem) => Promise<void> | void;
  onToggleArchive?: (note: NoteItem) => Promise<void> | void;
  onOpenShare?: (note: NoteItem) => void;
}

export const NoteReader: React.FC<NoteReaderProps> = ({
  note,
  theme = "light",
  currentUserName,
  onThemeChange,
  onBack,
  onDelete,
  onRestore,
  onEdit,
  onTogglePin,
  onToggleFavorite,
  onToggleArchive,
  onOpenShare,
}) => {
  const [fontSizeLevel, setFontSizeLevel] = useState<"normal" | "large" | "xl">("normal");
  const [showFontSizeMenu, setShowFontSizeMenu] = useState(false);
  const [readingTheme, setReadingTheme] = useState<AppTheme>(theme);
  const styles = THEME_STYLES[readingTheme];
  const [showThemeMenu, setShowThemeMenu] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [pendingAction, setPendingAction] = useState<"favorite" | "pin" | "archive" | "restore" | null>(null);
  const [copiedWa, setCopiedWa] = useState(false);
  const [exportedJson, setExportedJson] = useState(false);

  const handleExportNoteJson = () => {
    exportSingleNoteAsJson(note, currentUserName);
    setExportedJson(true);
    setTimeout(() => setExportedJson(false), 2200);
  };

  const runAction = async (
    action: "favorite" | "pin" | "archive" | "restore",
    fn?: () => Promise<void> | void
  ) => {
    if (!fn || pendingAction) return;
    setPendingAction(action);
    try {
      await fn();
    } finally {
      setPendingAction(null);
    }
  };

  // Kalkulasi statistik waktu baca & kata
  const readingStats = useMemo(() => {
    return calculateReadingStats(note.content || "");
  }, [note.content]);

  React.useEffect(() => {
    if (theme) {
      setReadingTheme(theme);
    }
  }, [theme]);

  const changeTheme = (newTheme: AppTheme) => {
    setReadingTheme(newTheme);
    onThemeChange?.(newTheme);
  };

  const formatForWhatsApp = (n: NoteItem) => {
    let text = `*${n.title}*\n`;
    if (n.speaker) text += `_Pemateri: ${n.speaker}_\n`;
    if (n.category) text += `_Kategori: ${n.category}_\n`;
    const dt = formatFullDateTime(n.date, n.created_at);
    if (dt) text += `_Waktu: ${dt}_\n`;
    text += `\n`;

    let body = n.content || "";
    // Clean Arabic tags
    body = body.replace(/:::arabic\s*([\s\S]*?)\s*:::/g, "$1\n");
    // Clean alignments
    body = body.replace(/:::(?:center|right|justify|left)\s*([\s\S]*?)\s*:::/g, "$1");
    // Clean Markdown links [label](url) -> label (url)
    body = body.replace(/\[([^\]]+)\]\(([^)]+)\)/g, "$1 ($2)");
    // Markdown headers to bold
    body = body.replace(/^#+\s*(.*?)$/gm, "*$1*");
    // Markdown quotes
    body = body.replace(/^>\s*(.*?)$/gm, "“$1”");

    text += body.trim();
    text += `\n\n_— Dicatat via QK Notes_ 📖`;
    return text;
  };

  const handleCopyWhatsApp = async () => {
    const text = formatForWhatsApp(note);
    if (typeof window !== "undefined" && navigator?.clipboard) {
      try {
        await navigator.clipboard.writeText(text);
        setCopiedWa(true);
        setTimeout(() => setCopiedWa(false), 2200);
      } catch (err) {
        console.warn("Clipboard write failed:", err);
      }
    }
  };

  const metaPillText = [note.episode_no, note.title, note.speaker]
    .filter(Boolean)
    .join(" · ");

  // Theme Styling Classes
  const themeClasses = {
    light: "bg-white text-slate-800",
    sepia: "bg-[#faf6ee] text-[#423120]",
    dark: "bg-[#0a231e] text-[#d1e5df]",
    kyutsii: "bg-[#fff5f8] text-[#4a152b]",
  }[readingTheme];

  const headerBarClasses = {
    light: "bg-white/90 border-slate-100 text-slate-700",
    sepia: "bg-[#faf6ee]/90 border-[#ebdcc7] text-[#423120]",
    dark: "bg-[#0a231e]/90 border-[#16443b] text-[#e0ece8]",
    kyutsii: "bg-[#fff5f8]/90 border-[#fbcfe8] text-[#831843]",
  }[readingTheme];

  const pillClasses = {
    light: "bg-slate-50 border-slate-150/70 text-slate-600",
    sepia: "bg-[#f3ebd9] border-[#e2d5bd] text-[#5c462f]",
    dark: "bg-[#0f342d] border-[#1d5247] text-emerald-200",
    kyutsii: "bg-[#ffe4ee] border-[#f9b8d0] text-[#831843]",
  }[readingTheme];

  return (
    <div className={`min-h-screen flex flex-col pb-24 transition-colors duration-200 ${themeClasses}`}>
      {/* Top Bar */}
      <div className={`sticky top-0 z-20 backdrop-blur-md px-4 md:px-8 py-3 flex items-center justify-between border-b ${headerBarClasses}`}>
        <button
          onClick={onBack}
          className="w-9 h-9 rounded-full bg-black/5 hover:bg-black/10 flex items-center justify-center transition active:scale-95"
          title="Kembali"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-1.5">
          {/* Salin ke WhatsApp / Telegram Button */}
          <button
            onClick={handleCopyWhatsApp}
            className={`h-9 px-2.5 rounded-xl flex items-center gap-1.5 text-xs font-semibold transition active:scale-95 ${
              copiedWa
                ? styles.primaryBtn
                : "bg-black/5 hover:bg-black/10"
            }`}
            title="Salin Rapi untuk WhatsApp / Telegram"
          >
            {copiedWa ? (
              <>
                <Check className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Tersalin!</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Salin WA</span>
              </>
            )}
          </button>

          {/* Favorite Star Button */}
          {onToggleFavorite && (
            <button
              onClick={() => runAction("favorite", () => onToggleFavorite(note))}
              disabled={pendingAction !== null}
              className={`w-9 h-9 rounded-xl flex items-center justify-center transition active:scale-95 disabled:opacity-60 ${
                note.is_favorite
                  ? "bg-amber-100 text-amber-600 border border-amber-300 shadow-sm"
                  : "bg-black/5 hover:bg-black/10 text-slate-600"
              }`}
              title={note.is_favorite ? "Hapus dari Favorit" : "Simpan ke Catatan Favorit (⭐)"}
            >
              {pendingAction === "favorite" ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Star className={`w-4 h-4 ${note.is_favorite ? "fill-amber-500 text-amber-500" : ""}`} />
              )}
            </button>
          )}

          {/* Pin Button */}
          {onTogglePin && (
            <button
              onClick={() => runAction("pin", () => onTogglePin(note))}
              disabled={pendingAction !== null}
              className={`w-9 h-9 rounded-xl flex items-center justify-center transition disabled:opacity-60 ${
                note.is_pinned
                  ? "bg-amber-100 text-amber-800"
                  : "bg-black/5 hover:bg-black/10 text-slate-600"
              }`}
              title={note.is_pinned ? "Lepas Sematan (Unpin)" : "Sematkan Catatan (Pin)"}
            >
              {pendingAction === "pin" ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Pin className={`w-4 h-4 ${note.is_pinned ? "fill-amber-600" : ""}`} />
              )}
            </button>
          )}

          {/* Archive / Unarchive Button */}
          {onToggleArchive && note.status !== "Trashed" && (
            <button
              onClick={() => runAction("archive", () => onToggleArchive(note))}
              disabled={pendingAction !== null}
              className={`w-9 h-9 rounded-xl flex items-center justify-center transition active:scale-95 disabled:opacity-60 ${
                note.status === "Archived"
                  ? `${styles.badgeBg} border`
                  : "bg-black/5 hover:bg-black/10"
              }`}
              title={note.status === "Archived" ? "Keluarkan dari Arsip" : "Arsipkan Catatan"}
            >
              {pendingAction === "archive" ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : note.status === "Archived" ? (
                <ArchiveRestore className="w-4 h-4" />
              ) : (
                <Archive className="w-4 h-4" />
              )}
            </button>
          )}

          {/* Restore Button if Trashed */}
          {onRestore && note.status === "Trashed" && (
            <button
              onClick={() => runAction("restore", () => onRestore(note.id))}
              disabled={pendingAction !== null}
              className={`h-9 px-2.5 rounded-xl flex items-center gap-1 text-xs font-semibold transition active:scale-95 disabled:opacity-60 ${styles.primaryBtn}`}
              title="Pulihkan dari Tong Sampah"
            >
              {pendingAction === "restore" ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <RotateCcw className="w-3.5 h-3.5" />
              )}
              <span>{pendingAction === "restore" ? "Memulihkan..." : "Pulihkan"}</span>
            </button>
          )}

          {/* Export Note (.json) Button */}
          <button
            onClick={handleExportNoteJson}
            className={`w-9 h-9 rounded-xl flex items-center justify-center transition active:scale-95 ${
              exportedJson ? styles.primaryBtn : "bg-black/5 hover:bg-black/10"
            }`}
            title="Export Catatan (.json) untuk dibagikan"
          >
            {exportedJson ? (
              <Check className="w-4 h-4" />
            ) : (
              <Download className="w-4 h-4" />
            )}
          </button>

          {/* Share Faidah Button */}
          {onOpenShare && (
            <button
              onClick={() => onOpenShare(note)}
              className={`w-9 h-9 rounded-xl bg-black/5 hover:bg-black/10 flex items-center justify-center transition ${styles.accentIcon}`}
              title="Bagikan Faidah ke Gambar / Story"
            >
              <Sparkles className="w-4 h-4" />
            </button>
          )}

          {/* Edit Button */}
          <button
            onClick={() => onEdit(note)}
            className="w-9 h-9 rounded-xl bg-black/5 hover:bg-black/10 flex items-center justify-center transition"
            title="Edit Catatan"
          >
            <Edit3 className="w-4 h-4" />
          </button>

          {/* Delete Button */}
          <button
            onClick={() => setConfirmDelete(true)}
            className="w-9 h-9 rounded-xl bg-black/5 hover:bg-rose-500/15 hover:text-rose-600 flex items-center justify-center transition"
            title="Hapus Catatan"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main Reader View */}
      <div className="px-6 md:px-8 pt-5 flex-1 max-w-prose md:max-w-2xl lg:max-w-3xl mx-auto w-full select-text">
        {/* Title */}
        <h1 className={`text-2xl font-extrabold tracking-tight leading-snug ${
          readingTheme === "dark"
            ? "text-white"
            : readingTheme === "kyutsii"
            ? "text-[#4a152b]"
            : "text-slate-900"
        }`}>
          {note.is_pinned && <span className="mr-1.5 text-amber-500">📌</span>}
          {note.title || "Untitled"}
        </h1>

        {/* Tags */}
        {note.tags && note.tags.length > 0 && (
          <div className="flex flex-wrap gap-2 mt-2">
            {note.tags.map((tag) => (
              <span
                key={tag}
                className={`text-xs font-semibold hover:underline cursor-pointer ${styles.accentText}`}
              >
                #{tag}
              </span>
            ))}
          </div>
        )}

        {/* Timestamp with seconds precision, Reading Stats & Creator */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-2.5 text-xs opacity-70 font-mono">
          {formatFullDateTime(note.date, note.created_at) && (
            <div className="flex items-center gap-1.5">
              <Clock className={`w-3.5 h-3.5 shrink-0 ${styles.accentIcon}`} />
              <span>{formatFullDateTime(note.date, note.created_at)}</span>
            </div>
          )}
          <div className={`flex items-center gap-1.5 font-semibold ${styles.accentText}`}>
            <span>⏱️ {readingStats.minutes} mnt baca</span>
            <span>·</span>
            <span>{readingStats.words} kata</span>
          </div>
          {note.created_by && (
            <div className="flex items-center gap-1 font-sans font-semibold">
              <UserCheck className={`w-3.5 h-3.5 shrink-0 ${styles.accentIcon}`} />
              <span>Created by {note.created_by}</span>
            </div>
          )}
        </div>

        {/* Meta pill dropdown */}
        <div className="mt-4 mb-6">
          <div className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl border text-xs font-medium ${pillClasses}`}>
            <span className="truncate pr-2">{metaPillText}</span>
            <ChevronDown className="w-3.5 h-3.5 opacity-50 shrink-0" />
          </div>
        </div>

        {/* Body Content */}
        <div className="prose max-w-none">
          <NoteContentRenderer
            content={note.content || "Belum ada isi catatan..."}
            readingTheme={readingTheme}
            fontSizeLevel={fontSizeLevel}
          />
        </div>
      </div>

      {/* Bottom Floating Tools */}
      <div className={`fixed bottom-6 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2.5 backdrop-blur-md px-3.5 py-2 rounded-full shadow-lg border ${
        readingTheme === "dark"
          ? "bg-[#0e342c]/95 border-[#1d5247] text-white"
          : readingTheme === "kyutsii"
          ? "bg-[#fff5f8]/95 border-[#fbcfe8] text-[#831843]"
          : "bg-white/95 border-slate-200 text-slate-800"
      }`}>
        {/* Quick Edit */}
        <button
          onClick={() => onEdit(note)}
          className="w-9 h-9 rounded-full bg-black/5 hover:bg-black/10 flex items-center justify-center font-bold text-lg active:scale-95 transition"
          title="Tambah / Edit Teks"
        >
          +
        </button>

        {/* Font size toggle Aa */}
        <div className="relative">
          <button
            onClick={() => {
              setShowFontSizeMenu(!showFontSizeMenu);
              setShowThemeMenu(false);
            }}
            className="px-3 h-9 rounded-full bg-black/5 hover:bg-black/10 flex items-center gap-1 font-bold text-xs active:scale-95 transition"
            title="Ukuran Tulisan"
          >
            <span>Aa</span>
          </button>

          {showFontSizeMenu && (
            <div className={`absolute bottom-12 -left-6 rounded-2xl shadow-xl border p-2 min-w-[140px] flex flex-col gap-1 z-40 ${styles.modalBg}`}>
              <button
                onClick={() => {
                  setFontSizeLevel("normal");
                  setShowFontSizeMenu(false);
                }}
                className="flex items-center justify-between px-3 py-1.5 text-xs hover:bg-black/5 rounded-lg text-left"
              >
                <span>Standar</span>
                {fontSizeLevel === "normal" && <Check className={`w-3.5 h-3.5 ${styles.accentIcon}`} />}
              </button>
              <button
                onClick={() => {
                  setFontSizeLevel("large");
                  setShowFontSizeMenu(false);
                }}
                className="flex items-center justify-between px-3 py-1.5 text-xs hover:bg-black/5 rounded-lg text-left"
              >
                <span>Besar</span>
                {fontSizeLevel === "large" && <Check className={`w-3.5 h-3.5 ${styles.accentIcon}`} />}
              </button>
              <button
                onClick={() => {
                  setFontSizeLevel("xl");
                  setShowFontSizeMenu(false);
                }}
                className="flex items-center justify-between px-3 py-1.5 text-xs hover:bg-black/5 rounded-lg text-left"
              >
                <span>Sangat Besar</span>
                {fontSizeLevel === "xl" && <Check className={`w-3.5 h-3.5 ${styles.accentIcon}`} />}
              </button>
            </div>
          )}
        </div>

        {/* Theme Mode Toggle (Light / Sepia / Dark / Kyutsii) */}
        <div className="relative">
          <button
            onClick={() => {
              setShowThemeMenu(!showThemeMenu);
              setShowFontSizeMenu(false);
            }}
            className="px-3 h-9 rounded-full bg-black/5 hover:bg-black/10 flex items-center gap-1 text-xs font-semibold active:scale-95 transition"
            title="Tema Membaca (Terang, Sepia, Gelap, Kyutsii)"
          >
            {readingTheme === "light" && <Sun className="w-3.5 h-3.5 text-amber-500" />}
            {readingTheme === "sepia" && <BookOpen className="w-3.5 h-3.5 text-amber-700" />}
            {readingTheme === "dark" && <Moon className="w-3.5 h-3.5 text-emerald-300" />}
            {readingTheme === "kyutsii" && <Heart className="w-3.5 h-3.5 text-pink-500 fill-pink-400" />}
            <span className="capitalize text-[11px]">{readingTheme}</span>
          </button>

          {showThemeMenu && (
            <div className={`absolute bottom-12 -right-4 rounded-2xl shadow-xl border p-2 min-w-[140px] flex flex-col gap-1 z-40 ${styles.modalBg}`}>
              <button
                onClick={() => {
                  changeTheme("light");
                  setShowThemeMenu(false);
                }}
                className="flex items-center justify-between px-3 py-1.5 text-xs hover:bg-black/5 rounded-lg text-left"
              >
                <span className="flex items-center gap-2">☀️ <span>Terang</span></span>
                {readingTheme === "light" && <Check className={`w-3.5 h-3.5 ${styles.accentIcon}`} />}
              </button>
              <button
                onClick={() => {
                  changeTheme("sepia");
                  setShowThemeMenu(false);
                }}
                className="flex items-center justify-between px-3 py-1.5 text-xs hover:bg-black/5 rounded-lg text-left"
              >
                <span className="flex items-center gap-2">📜 <span>Sepia</span></span>
                {readingTheme === "sepia" && <Check className={`w-3.5 h-3.5 ${styles.accentIcon}`} />}
              </button>
              <button
                onClick={() => {
                  changeTheme("dark");
                  setShowThemeMenu(false);
                }}
                className="flex items-center justify-between px-3 py-1.5 text-xs hover:bg-black/5 rounded-lg text-left"
              >
                <span className="flex items-center gap-2">🌙 <span>Malam</span></span>
                {readingTheme === "dark" && <Check className={`w-3.5 h-3.5 ${styles.accentIcon}`} />}
              </button>
              <button
                onClick={() => {
                  changeTheme("kyutsii");
                  setShowThemeMenu(false);
                }}
                className="flex items-center justify-between px-3 py-1.5 text-xs hover:bg-pink-100/70 rounded-lg text-left"
              >
                <span className="flex items-center gap-2">🌸 <span>Kyutsii</span></span>
                {readingTheme === "kyutsii" && <Check className={`w-3.5 h-3.5 ${styles.accentIcon}`} />}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Delete confirmation dialog */}
      {confirmDelete && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className={`rounded-3xl p-6 w-full max-w-sm shadow-xl border animate-in fade-in zoom-in-95 ${styles.modalBg}`}>
            <h3 className="text-base font-bold mb-2">
              {note.status === "Trashed" ? "Hapus Permanen?" : "Pindahkan ke Tong Sampah?"}
            </h3>
            <p className="text-xs opacity-75 mb-5 leading-relaxed">
              {note.status === "Trashed"
                ? `Catatan "${note.title}" akan dihapus secara permanen dan tidak dapat dipulihkan.`
                : `Catatan "${note.title}" akan dipindahkan ke Tong Sampah dan masih bisa dipulihkan kapan saja.`}
            </p>
            <div className="flex gap-2 justify-end">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setConfirmDelete(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold opacity-75 hover:opacity-100 hover:bg-black/5 transition disabled:opacity-40"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={async () => {
                  if (isDeleting) return;
                  setIsDeleting(true);
                  try {
                    await onDelete(note.id);
                    setConfirmDelete(false);
                  } finally {
                    setIsDeleting(false);
                  }
                }}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-rose-600 text-white hover:bg-rose-700 transition flex items-center gap-1.5 disabled:opacity-60"
              >
                {isDeleting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Menghapus...</span>
                  </>
                ) : (
                  <span>{note.status === "Trashed" ? "Hapus Permanen" : "Buang ke Sampah"}</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
