"use client";

import React, { useState, useEffect } from "react";
import { Sparkles } from "lucide-react";
import { AppTheme } from "@/lib/types";
import { THEME_STYLES } from "@/lib/theme";

const ANNOUNCEMENT_STORAGE_KEY = "qk_feature_announcement_v2026_12_12_v2";
const ONE_DAY_MS = 24 * 60 * 60 * 1000;

interface AnnouncementState {
  firstSeenAt: number;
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
    try {
      const raw = localStorage.getItem(ANNOUNCEMENT_STORAGE_KEY);
      const now = Date.now();

      if (!raw) {
        const initialState: AnnouncementState = {
          firstSeenAt: now,
          dismissed: false,
        };
        localStorage.setItem(ANNOUNCEMENT_STORAGE_KEY, JSON.stringify(initialState));
        setVisible(true);
        return;
      }

      const parsed = JSON.parse(raw) as Partial<AnnouncementState>;
      if (parsed.dismissed) {
        setVisible(false);
        return;
      }

      const firstSeenAt = typeof parsed.firstSeenAt === "number" ? parsed.firstSeenAt : now;
      if (now - firstSeenAt >= ONE_DAY_MS) {
        setVisible(false);
        return;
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
      const raw = localStorage.getItem(ANNOUNCEMENT_STORAGE_KEY);
      const parsed = raw ? (JSON.parse(raw) as Partial<AnnouncementState>) : {};
      const nextState: AnnouncementState = {
        firstSeenAt: typeof parsed.firstSeenAt === "number" ? parsed.firstSeenAt : Date.now(),
        dismissed: true,
      };
      localStorage.setItem(ANNOUNCEMENT_STORAGE_KEY, JSON.stringify(nextState));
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
                • <strong>Catat via Suara (Gratis):</strong> Rekam suara dari tombol Mic atau toolbar Editor untuk langsung disaring menjadi poin-poin penting yang rapi (ID / EN / AR).
              </li>
              <li>
                • <strong>Berbagi Catatan (.json):</strong> Export catatan &amp; import dari user lain dengan nama pembuat (<em>Created by</em>) tetap terjaga.
              </li>
              <li>
                • <strong>Logo &amp; Ikon Baru:</strong> Tampilan ikon aplikasi diperbarui (untuk PWA di HP, hapus &amp; pasang ulang agar ikon launcher ikut berubah).
              </li>
              <li>
                • <strong>Animasi Loading:</strong> Indikator proses saat simpan, hapus, dan sinkronisasi data.
              </li>
              <li>
                • <strong>Seleksi Teks di Mode Baca:</strong> Teks catatan (termasuk ayat &amp; kutipan) kini bisa diblok dan disalin langsung saat membaca.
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
