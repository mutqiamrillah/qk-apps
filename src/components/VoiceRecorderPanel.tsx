"use client";

import React, { useState, useEffect, useRef } from "react";
import { Mic, Square, Sparkles, Check, Trash2, AlertCircle } from "lucide-react";
import { AppTheme } from "@/lib/types";
import { THEME_STYLES } from "@/lib/theme";
import {
  VoiceLang,
  VOICE_LANGUAGE_OPTIONS,
  isSpeechRecognitionSupported,
  createSpeechRecognition,
  formatVoiceTranscriptToKeyPoints,
  suggestTitleFromVoicePoints,
} from "@/lib/voiceNotes";

interface VoiceRecorderPanelProps {
  theme?: AppTheme;
  autoStart?: boolean;
  onInsertPoints: (formattedText: string, suggestedTitle?: string) => void;
  onClose?: () => void;
}

export const VoiceRecorderPanel: React.FC<VoiceRecorderPanelProps> = ({
  theme = "light",
  autoStart = false,
  onInsertPoints,
  onClose,
}) => {
  const styles = THEME_STYLES[theme];
  const [supported, setSupported] = useState(true);
  const [lang, setLang] = useState<VoiceLang>("id-ID");
  const [onlyImportant, setOnlyImportant] = useState(true);
  const [isRecording, setIsRecording] = useState(false);
  const [finalTranscript, setFinalTranscript] = useState("");
  const [interimTranscript, setInterimTranscript] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [insertedSuccess, setInsertedSuccess] = useState(false);

  const recognitionRef = useRef<any>(null);
  const isRecordingRef = useRef(false);
  const finalChunksRef = useRef<string[]>([]);
  const lastChunkRef = useRef("");

  useEffect(() => {
    setSupported(isSpeechRecognitionSupported());
    return () => {
      isRecordingRef.current = false;
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
    };
  }, []);

  const stopRecording = () => {
    isRecordingRef.current = false;
    setIsRecording(false);
    setInterimTranscript("");
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
  };

  const startRecording = () => {
    if (!isSpeechRecognitionSupported()) {
      setSupported(false);
      setErrorMsg("Browser ini belum mendukung pengenalan suara gratis (coba Chrome / Safari).");
      return;
    }

    setErrorMsg("");
    setInsertedSuccess(false);

    const recognition = createSpeechRecognition();
    if (!recognition) {
      setErrorMsg("Gagal menginisialisasi mikrofon browser.");
      return;
    }

    recognition.lang = lang;
    recognition.continuous = true;
    recognition.interimResults = true;

    recognition.onresult = (event: any) => {
      let interim = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        const transcript = (result[0]?.transcript || "").trim();
        if (!transcript) continue;

        if (result.isFinal) {
          // Hindari duplikasi chunk berurutan di Android Chrome
          if (transcript.toLowerCase() !== lastChunkRef.current.toLowerCase()) {
            lastChunkRef.current = transcript;
            const punctuated = /[.!?]$/.test(transcript) ? transcript : `${transcript}.`;
            finalChunksRef.current.push(punctuated);
            setFinalTranscript(finalChunksRef.current.join(" "));
          }
        } else {
          interim += (interim ? " " : "") + transcript;
        }
      }
      setInterimTranscript(interim);
    };

    recognition.onerror = (event: any) => {
      const code = event?.error;
      if (code === "not-allowed" || code === "service-not-allowed") {
        setErrorMsg("Izin mikrofon ditolak. Aktifkan izin mikrofon di pengaturan browser.");
        isRecordingRef.current = false;
        setIsRecording(false);
      } else if (code === "no-speech") {
        // Jangan matikan jika masih aktif mendengarkan
      } else if (code === "network") {
        setErrorMsg("Pengenalan suara browser butuh koneksi internet aktif.");
        isRecordingRef.current = false;
        setIsRecording(false);
      } else if (code && code !== "aborted") {
        setErrorMsg(`Gangguan suara: ${code}`);
      }
    };

    recognition.onend = () => {
      // Auto-restart jika user belum menekan Stop (browser mobile suka stop tiap jeda)
      if (isRecordingRef.current) {
        try {
          recognition.start();
        } catch {
          isRecordingRef.current = false;
          setIsRecording(false);
        }
      } else {
        setIsRecording(false);
        setInterimTranscript("");
      }
    };

    recognitionRef.current = recognition;
    isRecordingRef.current = true;
    setIsRecording(true);
    try {
      recognition.start();
    } catch {
      isRecordingRef.current = false;
      setIsRecording(false);
      setErrorMsg("Mikrofon sedang sibuk atau tidak dapat dimulai.");
    }
  };

  useEffect(() => {
    if (autoStart && supported && !isRecordingRef.current) {
      startRecording();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoStart]);

  const combinedRaw = [finalTranscript, interimTranscript].filter(Boolean).join(" ").trim();
  const previewResult = formatVoiceTranscriptToKeyPoints(combinedRaw, lang, onlyImportant);

  const handleInsert = () => {
    if (!previewResult.formatted) return;
    if (isRecording) {
      stopRecording();
    }
    const suggestedTitle = suggestTitleFromVoicePoints(previewResult.formatted);
    onInsertPoints(previewResult.formatted, suggestedTitle);
    setInsertedSuccess(true);
    setTimeout(() => setInsertedSuccess(false), 1800);
  };

  const handleClear = () => {
    finalChunksRef.current = [];
    lastChunkRef.current = "";
    setFinalTranscript("");
    setInterimTranscript("");
    setErrorMsg("");
  };

  return (
    <div className={`p-3.5 rounded-2xl border space-y-2.5 animate-in fade-in ${styles.badgeBg}`}>
      {/* Header + Language Selector */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <span
            className={`w-2.5 h-2.5 rounded-full ${
              isRecording ? "bg-rose-500 animate-ping" : "bg-emerald-500"
            }`}
          />
          <span className="text-xs font-bold">
            {isRecording ? "Mendengarkan Suara..." : "Voice Note Otomatis"}
          </span>
        </div>

        <div className="flex items-center gap-1">
          {VOICE_LANGUAGE_OPTIONS.map((opt) => (
            <button
              key={opt.code}
              type="button"
              disabled={isRecording}
              onClick={() => setLang(opt.code)}
              className={`px-2 py-0.5 rounded-lg text-[10px] font-bold border transition disabled:opacity-50 ${
                lang === opt.code ? styles.primaryBtn : "bg-white/70 text-slate-700 border-black/10"
              }`}
              title={`Bahasa ${opt.label}`}
            >
              {opt.short}
            </button>
          ))}
          {onClose && (
            <button
              type="button"
              onClick={() => {
                stopRecording();
                onClose();
              }}
              className="ml-1 text-[11px] opacity-70 hover:opacity-100 px-1"
            >
              ✕
            </button>
          )}
        </div>
      </div>

      {!supported && (
        <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-[11px] flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>Browser Anda belum mendukung Web Speech API gratis. Gunakan Chrome atau Safari terbaru.</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-[11px] flex items-center gap-1.5">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Controls: Start/Stop + Mode Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          {!isRecording ? (
            <button
              type="button"
              disabled={!supported}
              onClick={startRecording}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm transition active:scale-95 disabled:opacity-50 ${styles.primaryBtn}`}
            >
              <Mic className="w-3.5 h-3.5" />
              <span>{finalTranscript ? "Lanjut Rekam" : "Mulai Rekam"}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={stopRecording}
              className="px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition active:scale-95"
            >
              <Square className="w-3 h-3 fill-white" />
              <span>Stop</span>
            </button>
          )}

          {combinedRaw && (
            <button
              type="button"
              onClick={handleClear}
              className="p-1.5 rounded-xl bg-black/5 hover:bg-rose-500/15 hover:text-rose-600 transition"
              title="Bersihkan transkrip"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => setOnlyImportant((prev) => !prev)}
          className={`px-2.5 py-1 rounded-xl text-[10px] font-bold border flex items-center gap-1 transition ${
            onlyImportant
              ? styles.primaryBtn
              : "bg-white/80 text-slate-700 border-black/10"
          }`}
          title="Saring hanya kalimat/poin penting dan buang basa-basi"
        >
          <Sparkles className="w-3 h-3" />
          <span>{onlyImportant ? "Poin Penting Saja" : "Semua Kalimat"}</span>
        </button>
      </div>

      {/* Live Preview of Filtered Key Points */}
      {combinedRaw ? (
        <div className="space-y-1.5">
          {interimTranscript && (
            <p className="text-[11px] italic opacity-70 px-1">
              &ldquo;{interimTranscript}...&rdquo;
            </p>
          )}
          <div className={`p-2.5 rounded-xl border text-xs whitespace-pre-wrap leading-relaxed max-h-36 overflow-y-auto ${styles.inputBg}`}>
            {previewResult.formatted || "Terus berbicara untuk menangkap poin penting..."}
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] opacity-75">
              {onlyImportant
                ? `Disaring ${previewResult.keptCount} poin penting dari ${previewResult.totalSegments} kalimat`
                : `${previewResult.totalSegments} kalimat dirapikan`}
            </span>
            <button
              type="button"
              disabled={!previewResult.formatted}
              onClick={handleInsert}
              className={`px-3 py-1.5 rounded-xl text-[11px] font-bold flex items-center gap-1 transition active:scale-95 disabled:opacity-50 ${styles.primaryBtn}`}
            >
              {insertedSuccess ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>Disisipkan!</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-3 h-3" />
                  <span>Sisipkan ke Catatan</span>
                </>
              )}
            </button>
          </div>
        </div>
      ) : (
        <p className="text-[11px] opacity-75 leading-relaxed">
          Tekan <strong>Mulai Rekam</strong> lalu bicara secara natural. Ucapkan kata seperti{" "}
          <em>&ldquo;pertama...&rdquo;</em>, <em>&ldquo;penting...&rdquo;</em>, atau{" "}
          <em>&ldquo;kesimpulannya...&rdquo;</em> untuk otomatis disusun jadi poin rapi.
        </p>
      )}
    </div>
  );
};
