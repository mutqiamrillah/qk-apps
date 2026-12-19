"use client";

import React, { useState, useEffect } from "react";
import { Sparkles } from "lucide-react";
import { AppTheme } from "@/lib/types";
import { THEME_STYLES } from "@/lib/theme";
import { toLocalDateString } from "@/lib/storage";

const ANNOUNCEMENT_DATE = "2026-12-19";
const ANNOUNCEMENT_STORAGE_KEY = "qk_feature_announcement_v2026_12_19_r2";

interface AnnouncementState {
  dismissed: boolean;
}

interface FeatureAnnouncementBannerProps {
  theme?: AppTheme;
}

export const FeatureAnnouncementBanner: React.FC<FeatureAnnouncementBannerProps> = ({
  theme = "light",
}) => {
  const [visible, setVisible] = useState(false);
  const styles = THEME_STYLES[theme];

  useEffect(() => {
    if (typeof window === "undefined") return;
    const today = toLocalDateString(new Date());
    if (today !== ANNOUNCEMENT_DATE) {
      setVisible(false);
      return;
    }

    try {
      const raw = localStorage.getItem(ANNOUNCEMENT_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<AnnouncementState>;
        if (parsed.dismissed) {
          setVisible(false);
          return;
        }
      }
      setVisible(true);
    } catch {
      setVisible(true);
    }
  }, []);

  const handleDismiss = () => {
    setVisible(false);
    if (typeof window === "undefined") return;
    try {
      localStorage.setItem(
        ANNOUNCEMENT_STORAGE_KEY,
        JSON.stringify({ dismissed: true } satisfies AnnouncementState)
      );
    } catch {
      // ignore storage errors
    }
  };

  if (!visible) return null;

  return (
    <div className="px-5 mt-3 animate-in fade-in slide-in-from-top-2">
      <div className={`rounded-2xl border p-4 shadow-sm ${styles.modalBg}`}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold border mb-2 ${styles.badgeBg}`}>
              <Sparkles className="w-3 h-3 shrink-0" />
              <span>Update Fitur Terbaru</span>
            </div>

            <ul className="space-y-1 text-xs leading-relaxed opacity-85">
              <li>
                • <strong>Tampilan Responsif Desktop:</strong> Semua halaman, grid catatan, kategori, reader, modal, dan navigasi dock kini nyaman dipakai di layar tablet maupun desktop.
              </li>
              <li>
                • <strong>Auto-Save Real-Time:</strong> Menulis catatan baru maupun edit catatan kini otomatis tersimpan setelah jeda 1,5 detik lengkap dengan status tersimpan.
              </li>
            </ul>
          </div>

          <button
            type="button"
            onClick={handleDismiss}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold shrink-0 transition active:scale-95 shadow-sm ${styles.primaryBtn}`}
          >
            Oke
          </button>
        </div>
      </div>
    </div>
  );
};
