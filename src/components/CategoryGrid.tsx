"use client";

import React, { useState } from "react";
import { Plus, Trash2, Clock, Loader2, UserCheck } from "lucide-react";
import { CategoryItem, NoteItem, AppTheme, formatFullDateTime, calculateReadingStats } from "@/lib/types";
import { THEME_STYLES } from "@/lib/theme";

interface CategoryGridProps {
  categories: CategoryItem[];
  theme?: AppTheme;
  selectedCategoryId: string;
  onSelectCategory: (categoryId: string) => void;
  onAddCategory: (categoryName: string, categoryIcon?: string) => Promise<void> | void;
  onDeleteCategory?: (categoryId: string) => Promise<void> | void;
  notes: NoteItem[];
  onSelectNote: (note: NoteItem) => void;
}

const CATEGORY_ICON_PRESETS = [
  "📌", "📖", "🕌", "🤲", "🌙", "💡", "🌿", "💖",
  "👨‍👩‍👧", "💰", "📜", "🎓", "🛡️", "✨", "🎯", "✍️",
];

export const CategoryGrid: React.FC<CategoryGridProps> = ({
  categories,
  theme = "light",
  selectedCategoryId,
  onSelectCategory,
  onAddCategory,
  onDeleteCategory,
  notes,
  onSelectNote,
}) => {
  const styles = THEME_STYLES[theme];
  const [showAddModal, setShowAddModal] = useState(false);
  const [newCatName, setNewCatName] = useState("");
  const [newCatIcon, setNewCatIcon] = useState("📌");
  const [categoryToDelete, setCategoryToDelete] = useState<CategoryItem | null>(null);
  const [isAdding, setIsAdding] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const titleTextClasses = {
    light: "text-slate-900",
    sepia: "text-[#423120]",
    dark: "text-white",
    kyutsii: "text-[#4a152b]",
  }[theme];

  const cardBaseClasses = {
    light: "bg-white border-slate-200/80 shadow-sm hover:shadow-md hover:border-emerald-300 text-slate-900",
    sepia: "bg-[#faf6ee] border-[#ebdcc7] shadow-sm hover:border-amber-400 text-[#423120]",
    dark: "bg-[#0e2c26] border-[#17443b] shadow-sm hover:border-emerald-500 text-white",
    kyutsii: "bg-[#fff9fb] border-[#fbcfe8] shadow-sm hover:border-pink-400 text-[#4a152b]",
  }[theme];

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim() || isAdding) return;
    setIsAdding(true);
    try {
      await onAddCategory(newCatName.trim(), newCatIcon.trim() || "📌");
      setNewCatName("");
      setNewCatIcon("📌");
      setShowAddModal(false);
    } finally {
      setIsAdding(false);
    }
  };

  const confirmDeleteCategory = async () => {
    if (isDeleting) return;
    if (categoryToDelete && onDeleteCategory) {
      setIsDeleting(true);
      try {
        await onDeleteCategory(categoryToDelete.id);
        setCategoryToDelete(null);
      } finally {
        setIsDeleting(false);
      }
    } else {
      setCategoryToDelete(null);
    }
  };

  const filteredNotes = (
    selectedCategoryId === "all"
      ? notes
      : notes.filter(
          (n) =>
            n.category.toLowerCase() ===
            categories
              .find((c) => c.id === selectedCategoryId)
              ?.name.toLowerCase()
        )
  ).sort((a, b) => {
    if (a.is_pinned && !b.is_pinned) return -1;
    if (!a.is_pinned && b.is_pinned) return 1;
    return 0;
  });

  return (
    <div className="px-5 pt-3 pb-24">
      {/* Title */}
      <h1 className={`text-2xl font-bold mb-4 ${titleTextClasses}`}>Study</h1>

      {/* Responsive Categories Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 mb-6">
        {categories.map((cat) => {
          const isSelected = selectedCategoryId === cat.id;

          return (
            <div
              key={cat.id}
              role="button"
              tabIndex={0}
              onClick={() => onSelectCategory(cat.id)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelectCategory(cat.id);
                }
              }}
              className={`group relative p-3.5 rounded-2xl flex items-center justify-between gap-2 text-left transition-all border cursor-pointer ${
                isSelected
                  ? styles.selectedCard
                  : cat.id === "all" && theme !== "light"
                  ? `${styles.surfaceMuted} hover:shadow-sm`
                  : `${cat.bgColor} border-slate-100 hover:shadow-sm`
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <div className="text-2xl shrink-0 select-none">{cat.icon}</div>
                <div className="min-w-0 flex-1">
                  <div className={`font-semibold text-sm truncate ${
                    cat.id === "all" && (theme === "dark" || theme === "kyutsii" || theme === "sepia")
                      ? ""
                      : "text-slate-900"
                  }`}>
                    {cat.name}
                  </div>
                  <div className={`text-xs ${
                    cat.id === "all" && (theme === "dark" || theme === "kyutsii" || theme === "sepia")
                      ? "opacity-75"
                      : "text-slate-500"
                  }`}>
                    {cat.id === "all"
                      ? `${notes.length} notes`
                      : `${
                          notes.filter(
                            (n) =>
                              n.category.toLowerCase() === cat.name.toLowerCase()
                          ).length
                        } notes`}
                  </div>
                </div>
              </div>

              {/* Tombol Hapus Kategori (hanya untuk kategori selain 'all') */}
              {cat.id !== "all" && onDeleteCategory && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setCategoryToDelete(cat);
                  }}
                  className="p-1.5 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-100/60 transition active:scale-90 shrink-0 opacity-60 md:opacity-0 md:group-hover:opacity-100"
                  title={`Hapus kategori ${cat.name}`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          );
        })}

        {/* Add Category Card */}
        <button
          onClick={() => setShowAddModal(true)}
          className={`p-3.5 rounded-2xl border-2 border-dashed flex items-center justify-center gap-2 text-sm font-semibold transition ${styles.dashedBtn}`}
        >
          <Plus className="w-4 h-4" />
          <span>Add category</span>
        </button>
      </div>

      {/* Notes List under Category */}
      <div className="mt-8">
        <h2 className={`text-base font-bold mb-3.5 ${titleTextClasses}`}>
          {selectedCategoryId === "all"
            ? "All notes"
            : `Notes in ${
                categories.find((c) => c.id === selectedCategoryId)?.name
              }`}
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {filteredNotes.length === 0 ? (
            <div className={`md:col-span-2 xl:col-span-3 text-center py-8 rounded-2xl border border-dashed ${
              theme === "dark"
                ? "bg-[#0b231e] border-[#16443b] text-slate-300"
                : theme === "sepia"
                ? "bg-[#f3ebd9]/60 border-[#e2d5bd] text-[#5c462f]"
                : theme === "kyutsii"
                ? "bg-[#ffe4ee]/60 border-[#f9b8d0] text-[#831843]"
                : "bg-slate-50 border-slate-200 text-slate-500"
            }`}>
              <span className="text-2xl">🌱</span>
              <p className="text-xs font-medium mt-2 opacity-75">
                Belum ada catatan pada kategori ini.
              </p>
            </div>
          ) : (
            filteredNotes.map((note) => {
              const formattedDate = formatFullDateTime(note.date, note.created_at);
              const readingStats = calculateReadingStats(note.content || "");

              return (
                <div
                  key={note.id}
                  onClick={() => onSelectNote(note)}
                  className={`group flex items-start gap-3.5 p-4 rounded-2xl border transition-all cursor-pointer ${cardBaseClasses} ${
                    note.is_pinned
                      ? theme === "dark"
                        ? "border-amber-400/50 bg-[#143a32]"
                        : theme === "sepia"
                        ? "border-amber-400 bg-[#f7eedc]"
                        : "border-amber-300/80 bg-amber-50/20 shadow-[0_2px_10px_rgba(245,158,11,0.08)]"
                      : ""
                  }`}
                >
                  <div
                    className={`w-12 h-12 rounded-2xl flex items-center justify-center text-xl shrink-0 group-hover:scale-105 transition-transform ${
                      note.is_pinned
                        ? "bg-amber-100 border border-amber-300 text-amber-900"
                        : "bg-[#fed7aa]/35 border border-amber-200/40 text-amber-900"
                    }`}
                  >
                    {note.is_pinned ? "📌" : "📖"}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5">
                      {note.is_favorite && <span className="text-amber-500 text-xs shrink-0">⭐</span>}
                      <h3 className="text-sm font-bold truncate">
                        {note.title || "Untitled"}
                      </h3>
                    </div>
                    <p className="text-xs opacity-75 mt-0.5 truncate">
                      {[note.category, note.speaker].filter(Boolean).join(" · ")}
                    </p>

                    {/* Timestamp with seconds precision */}
                    {formattedDate && (
                      <div className="flex items-center gap-1 text-[11px] opacity-65 mt-1 font-mono">
                        <Clock className={`w-3 h-3 shrink-0 ${styles.accentIcon}`} />
                        <span className="truncate">{formattedDate}</span>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-1.5 mt-2">
                      {note.is_pinned && (
                        <span className="inline-flex items-center gap-1 bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-bold px-2 py-0.5 rounded-full">
                          📌 Disematkan
                        </span>
                      )}
                      <span className={`inline-block border text-[10px] font-semibold px-2 py-0.5 rounded-full ${styles.badgeAltBg}`}>
                        {note.status === "Online" ? "Posted" : note.status || "Posted"}
                      </span>
                      <span className={`inline-block border text-[10px] font-semibold px-2 py-0.5 rounded-full ${styles.badgeBg}`}>
                        ⏱️ {readingStats.minutes} mnt
                      </span>
                      {note.created_by && (
                        <span className={`inline-flex items-center gap-1 border text-[10px] font-semibold px-2 py-0.5 rounded-full ${styles.badgeAltBg}`}>
                          <UserCheck className="w-2.5 h-2.5" />
                          <span>by {note.created_by}</span>
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Add Category Dialog */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className={`rounded-3xl p-6 w-full max-w-sm shadow-xl border animate-in fade-in zoom-in-95 ${styles.modalBg}`}>
            <h3 className="text-lg font-bold mb-2">
              Tambah Kategori
            </h3>
            <p className="text-xs opacity-70 mb-4">
              Buat kategori baru untuk mengelompokkan catatan Anda.
            </p>
            <form onSubmit={handleAddSubmit} className="space-y-4">
              {/* Custom Icon Picker + Input */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-xs font-semibold opacity-80">
                    Pilih Icon Kategori
                  </label>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] opacity-65">Atau ketik:</span>
                    <input
                      type="text"
                      maxLength={4}
                      value={newCatIcon}
                      onChange={(e) => setNewCatIcon(e.target.value)}
                      className={`w-11 py-1 text-center rounded-lg border text-base focus:outline-none focus:ring-2 ${styles.inputBg} ${styles.ringFocus}`}
                      aria-label="Custom icon emoji"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-8 gap-1.5">
                  {CATEGORY_ICON_PRESETS.map((icon) => (
                    <button
                      key={icon}
                      type="button"
                      onClick={() => setNewCatIcon(icon)}
                      className={`h-9 rounded-xl flex items-center justify-center text-lg transition hover:scale-110 active:scale-95 ${
                        newCatIcon === icon
                          ? `${styles.pillBadge} ring-2 ring-current`
                          : "bg-black/5 hover:bg-black/10"
                      }`}
                    >
                      {icon}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold opacity-80 mb-1.5">
                  Nama Kategori
                </label>
                <div className="flex items-center gap-2">
                  <span className={`w-10 h-10 rounded-xl border flex items-center justify-center text-xl shrink-0 ${styles.surfaceMuted}`}>
                    {newCatIcon.trim() || "📌"}
                  </span>
                  <input
                    type="text"
                    value={newCatName}
                    onChange={(e) => setNewCatName(e.target.value)}
                    placeholder="Contoh: Muamalah, Sirah..."
                    autoFocus
                    className={`flex-1 px-3.5 py-2.5 rounded-xl border text-sm focus:outline-none focus:ring-2 ${styles.inputBg} ${styles.ringFocus}`}
                  />
                </div>
              </div>

              <div className="flex gap-2 justify-end pt-2">
                <button
                  type="button"
                  disabled={isAdding}
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold opacity-75 hover:opacity-100 hover:bg-black/5 transition disabled:opacity-40"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={!newCatName.trim() || isAdding}
                  className={`px-4 py-2 rounded-xl text-xs font-semibold disabled:opacity-50 transition flex items-center gap-1.5 ${styles.primaryBtn}`}
                >
                  {isAdding ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Menyimpan...</span>
                    </>
                  ) : (
                    <span>Simpan</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Modal Konfirmasi Hapus Kategori */}
      {categoryToDelete && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className={`rounded-3xl p-6 w-full max-w-sm shadow-xl border animate-in fade-in zoom-in-95 ${styles.modalBg}`}>
            <div className="w-12 h-12 rounded-2xl bg-rose-50 border border-rose-100 text-rose-600 flex items-center justify-center text-xl mb-3">
              <Trash2 className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-bold mb-1">
              Hapus Kategori?
            </h3>
            <p className="text-xs opacity-75 mb-5 leading-relaxed">
              Apakah Anda yakin ingin menghapus kategori{" "}
              <span className="font-bold">
                &ldquo;{categoryToDelete.name}&rdquo;
              </span>
              ? Catatan di dalamnya tidak akan terhapus.
            </p>
            <div className="flex gap-2.5 justify-end">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setCategoryToDelete(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold opacity-75 hover:opacity-100 hover:bg-black/5 transition disabled:opacity-40"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={confirmDeleteCategory}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition shadow-sm active:scale-95 flex items-center gap-1.5 disabled:opacity-60"
              >
                {isDeleting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Menghapus...</span>
                  </>
                ) : (
                  <span>Hapus Kategori</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

