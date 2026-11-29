"use client";

import React from "react";
import { AppTheme, sanitizeSafeUrl } from "@/lib/types";
import { THEME_STYLES } from "@/lib/theme";

interface NoteContentRendererProps {
  content: string;
  readingTheme?: AppTheme;
  fontSizeLevel?: "normal" | "large" | "xl";
}

export const NoteContentRenderer: React.FC<NoteContentRendererProps> = ({
  content,
  readingTheme = "light",
  fontSizeLevel = "normal",
}) => {
  const styles = THEME_STYLES[readingTheme];

  const renderInline = (text: string) => {
    const tokens = text.split(
      /(\[[^\]]+\]\([^)\s]+\)|https?:\/\/[^\s<>()]+|\*\*.*?\*\*|==.*?==|\*.*?\*)/g
    );
    return tokens.map((token, i) => {
      const mdLinkMatch = token.match(/^\[([^\]]+)\]\(([^)\s]+)\)$/);
      if (mdLinkMatch) {
        const [, label, rawUrl] = mdLinkMatch;
        const safeUrl = sanitizeSafeUrl(rawUrl);
        if (safeUrl) {
          return (
            <a
              key={i}
              href={safeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={`underline underline-offset-2 font-medium break-words transition ${
                readingTheme === "dark"
                  ? "text-emerald-300 decoration-emerald-400/70 hover:text-emerald-200"
                  : readingTheme === "kyutsii"
                  ? "text-pink-700 decoration-pink-400 hover:text-pink-900"
                  : "text-emerald-700 decoration-emerald-600/60 hover:text-emerald-900"
              }`}
            >
              {label}
            </a>
          );
        }
        return label;
      }

      if (/^https?:\/\/[^\s<>()]+$/.test(token)) {
        const trailingMatch = token.match(/^(.*?)([.,;:!?]+)$/);
        const rawUrl = trailingMatch ? trailingMatch[1] : token;
        const trailing = trailingMatch ? trailingMatch[2] : "";
        const safeUrl = sanitizeSafeUrl(rawUrl);
        if (safeUrl) {
          return (
            <React.Fragment key={i}>
              <a
                href={safeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={`underline underline-offset-2 font-medium break-all transition ${
                  readingTheme === "dark"
                    ? "text-emerald-300 decoration-emerald-400/70 hover:text-emerald-200"
                    : readingTheme === "kyutsii"
                    ? "text-pink-700 decoration-pink-400 hover:text-pink-900"
                    : "text-emerald-700 decoration-emerald-600/60 hover:text-emerald-900"
                }`}
              >
                {rawUrl}
              </a>
              {trailing}
            </React.Fragment>
          );
        }
        return token;
      }

      if (token.startsWith("**") && token.endsWith("**") && token.length >= 4) {
        return (
          <strong
            key={i}
            className={`font-bold ${
              readingTheme === "dark"
                ? "text-emerald-300"
                : readingTheme === "kyutsii"
                ? "text-[#6b1438]"
                : "text-slate-900"
            }`}
          >
            {token.slice(2, -2)}
          </strong>
        );
      }
      if (token.startsWith("==") && token.endsWith("==") && token.length >= 4) {
        return (
          <mark
            key={i}
            className="px-1.5 py-0.5 rounded font-semibold bg-[#FFC5D3] text-[#3d0a15]"
          >
            {token.slice(2, -2)}
          </mark>
        );
      }
      if (token.startsWith("*") && token.endsWith("*") && token.length >= 2) {
        return (
          <em
            key={i}
            className={`italic ${
              readingTheme === "dark"
                ? "text-slate-300"
                : readingTheme === "kyutsii"
                ? "text-[#833455]"
                : "text-slate-600"
            }`}
          >
            {token.slice(1, -1)}
          </em>
        );
      }
      return token;
    });
  };

  const regularTextSizeClass =
    fontSizeLevel === "normal"
      ? "text-sm"
      : fontSizeLevel === "large"
      ? "text-base"
      : "text-lg";

  const parts = content.split(/(:::(?:arabic|center|right|justify|left)[\s\S]*?:::)/g);

  return (
    <>
      {parts.map((part, index) => {
        // 1. ARABIC BLOCK
        if (part.startsWith(":::arabic")) {
          const arabicText = part.replace(/:::arabic/g, "").replace(/:::/g, "").trim();
          return (
            <div
              key={index}
              className={`my-2 px-3 py-2 border-l-4 rounded-r-xl ${
                readingTheme === "dark"
                  ? "border-emerald-400 bg-emerald-950/40"
                  : readingTheme === "kyutsii"
                  ? "border-pink-400 bg-[#ffe4ee]/80"
                  : "border-emerald-600 bg-emerald-50/30"
              }`}
            >
              <div
                dir="rtl"
                className={`font-arabic text-right leading-relaxed tracking-wide ${
                  readingTheme === "dark"
                    ? "text-amber-200"
                    : readingTheme === "kyutsii"
                    ? "text-[#5c1634]"
                    : "text-emerald-950"
                } ${
                  fontSizeLevel === "normal"
                    ? "text-lg"
                    : fontSizeLevel === "large"
                    ? "text-xl"
                    : "text-2xl"
                }`}
              >
                {arabicText}
              </div>
            </div>
          );
        }

        // 2. CENTER ALIGN BLOCK
        if (part.startsWith(":::center")) {
          const text = part.replace(/:::center/g, "").replace(/:::/g, "").trim();
          return (
            <div key={index} className={`my-3 text-center leading-relaxed font-medium ${regularTextSizeClass}`}>
              {renderInline(text)}
            </div>
          );
        }

        // 3. RIGHT ALIGN BLOCK
        if (part.startsWith(":::right")) {
          const text = part.replace(/:::right/g, "").replace(/:::/g, "").trim();
          return (
            <div key={index} className={`my-3 text-right leading-relaxed ${regularTextSizeClass}`}>
              {renderInline(text)}
            </div>
          );
        }

        // 4. JUSTIFY ALIGN BLOCK
        if (part.startsWith(":::justify")) {
          const text = part.replace(/:::justify/g, "").replace(/:::/g, "").trim();
          return (
            <div key={index} className={`my-3 text-justify leading-relaxed ${regularTextSizeClass}`}>
              {renderInline(text)}
            </div>
          );
        }

        // 5. LEFT ALIGN BLOCK
        if (part.startsWith(":::left")) {
          const text = part.replace(/:::left/g, "").replace(/:::/g, "").trim();
          return (
            <div key={index} className={`my-3 text-left leading-relaxed ${regularTextSizeClass}`}>
              {renderInline(text)}
            </div>
          );
        }

        // 6. STANDARD LINES (Headings, Quote, Bullets, Paragraphs)
        const trimmedPart = part.replace(/^\n+|\n+$/g, "");
        if (!trimmedPart) return null;

        const lines = trimmedPart.split("\n");
        return (
          <div key={index} className="space-y-1.5 my-1">
            {lines.map((line, lIdx) => {
              const trimmed = line.trim();
              if (!trimmed) return <div key={lIdx} className="h-1.5" />;

              // Title (# )
              if (trimmed.startsWith("# ")) {
                return (
                  <h1
                    key={lIdx}
                    className={`font-black mt-5 mb-2 tracking-tight ${
                      readingTheme === "dark"
                        ? "text-white"
                        : readingTheme === "kyutsii"
                        ? "text-[#4a152b]"
                        : "text-slate-900"
                    } ${
                      fontSizeLevel === "normal"
                        ? "text-xl"
                        : fontSizeLevel === "large"
                        ? "text-2xl"
                        : "text-3xl"
                    }`}
                  >
                    {renderInline(trimmed.replace("# ", ""))}
                  </h1>
                );
              }

              // Heading (## )
              if (trimmed.startsWith("## ")) {
                return (
                  <h2
                    key={lIdx}
                    className={`font-bold mt-4 mb-1.5 ${
                      readingTheme === "dark"
                        ? "text-emerald-200"
                        : readingTheme === "kyutsii"
                        ? "text-[#831843]"
                        : "text-slate-900"
                    } ${
                      fontSizeLevel === "normal"
                        ? "text-lg"
                        : fontSizeLevel === "large"
                        ? "text-xl"
                        : "text-2xl"
                    }`}
                  >
                    {renderInline(trimmed.replace("## ", ""))}
                  </h2>
                );
              }

              // Subheading (### )
              if (trimmed.startsWith("### ")) {
                return (
                  <h3
                    key={lIdx}
                    className={`font-bold mt-3.5 mb-1 ${
                      readingTheme === "dark"
                        ? "text-emerald-300"
                        : readingTheme === "kyutsii"
                        ? "text-[#9d174d]"
                        : "text-slate-800"
                    } ${
                      fontSizeLevel === "normal"
                        ? "text-base"
                        : fontSizeLevel === "large"
                        ? "text-lg"
                        : "text-xl"
                    }`}
                  >
                    {renderInline(trimmed.replace("### ", ""))}
                  </h3>
                );
              }

              // Quote (> )
              if (trimmed.startsWith("> ")) {
                return (
                  <blockquote
                    key={lIdx}
                    className={`border-l-4 my-2 pl-3.5 py-1.5 rounded-r-xl italic leading-relaxed ${regularTextSizeClass} ${
                      readingTheme === "dark"
                        ? "border-amber-500 bg-amber-950/20 text-slate-200"
                        : readingTheme === "kyutsii"
                        ? "border-pink-400 bg-[#ffeef4] text-[#5c1634]"
                        : "border-amber-400 bg-amber-50/40 text-slate-700"
                    }`}
                  >
                    {renderInline(trimmed.replace("> ", ""))}
                  </blockquote>
                );
              }

              // Bullets (- or • )
              if (trimmed.startsWith("- ") || trimmed.startsWith("• ")) {
                return (
                  <div key={lIdx} className={`flex items-start gap-2.5 ml-2 leading-relaxed ${regularTextSizeClass}`}>
                    <span className={`font-bold select-none shrink-0 ${styles.accentIcon}`}>•</span>
                    <span>{renderInline(trimmed.replace(/^[-•]\s*/, ""))}</span>
                  </div>
                );
              }

              // Numbered (1. , 2. )
              if (/^\d+\.\s/.test(trimmed)) {
                const numMatch = trimmed.match(/^(\d+\.)\s/);
                const numPrefix = numMatch ? numMatch[1] : "";
                const textContent = trimmed.replace(/^\d+\.\s/, "");
                return (
                  <div key={lIdx} className={`flex items-start gap-2 ml-2 leading-relaxed ${regularTextSizeClass}`}>
                    <span className={`font-semibold select-none min-w-[1.2rem] shrink-0 ${styles.accentIcon}`}>
                      {numPrefix}
                    </span>
                    <span>{renderInline(textContent)}</span>
                  </div>
                );
              }

              // Regular Body Paragraph
              return (
                <p key={lIdx} className={`leading-relaxed ${regularTextSizeClass}`}>
                  {renderInline(line)}
                </p>
              );
            })}
          </div>
        );
      })}
    </>
  );
};
