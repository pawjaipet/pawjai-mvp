"use client";
import { useEffect, useRef, useState } from "react";
import { PawPrint } from "lucide-react";
import { useLanguage } from "@/components/i18n/LanguageProvider";

export default function DogCardPhoto({ src, originalSrc, showOriginalLink = false, alt, first, active }: { src: string; originalSrc?: string | null; showOriginalLink?: boolean; alt: string; first: boolean; active: boolean }) {
  const { t, language } = useLanguage();
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const [attempt, setAttempt] = useState(0);
  const [useOriginal, setUseOriginal] = useState(false);
  const imageRef = useRef<HTMLImageElement>(null);
  const displayedSrc = useOriginal && originalSrc ? originalSrc : src;
  useEffect(() => {
    // A local cover may finish before React hydrates and attaches onLoad.
    if (imageRef.current?.complete && imageRef.current.naturalWidth > 0) {
      setState("ready");
      return;
    }
    if (state !== "loading" || !first) return;
    const timeout = window.setTimeout(() => {
      if (originalSrc && !useOriginal) setUseOriginal(true);
      else setState("failed");
    }, 15000);
    return () => window.clearTimeout(timeout);
  }, [state, first, attempt, originalSrc, useOriginal]);
  return <div className="relative h-full w-full">
    {state !== "ready" && <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-20 text-center text-sm text-[#65584f]" role="status">
      <PawPrint size={36} />
      <span>{t(state === "failed" ? "Photo could not load." : "Loading photo…")}</span>
      {state === "failed" && <button type="button" onClick={event => { event.preventDefault(); event.stopPropagation(); setState("loading"); setAttempt(value => value + 1); }} className="rounded-full bg-white px-4 py-2 underline">{t("Try again")}</button>}
    </div>}
    {/* First images of mounted neighbours start early; the feed mounts only nearby cards. */}
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img ref={imageRef} key={`${displayedSrc}-${attempt}`} src={displayedSrc} alt={alt} className={`h-full w-full object-cover ${state === "ready" ? "opacity-100" : "opacity-0"}`} decoding="async" draggable={false} fetchPriority={active && first ? "high" : "auto"} loading={first ? "eager" : "lazy"} onLoad={() => setState("ready")} onError={() => {
      if (originalSrc && !useOriginal) { setUseOriginal(true); setState("loading"); }
      else setState("failed");
    }} />
    {originalSrc && !useOriginal && state === "ready" && <div data-i18n-ignore className={`absolute left-4 z-10 rounded-lg bg-black/55 px-2.5 py-1 text-[10px] text-white ${showOriginalLink ? "bottom-12" : "top-4"}`}>
      <span>{language === "th" ? "ปรับฉากหลังด้วย AI" : "AI-edited background"}</span>
      {showOriginalLink && <a href={originalSrc} target="_blank" rel="noopener noreferrer" className="ml-2 underline underline-offset-2">{language === "th" ? "ดูภาพต้นฉบับ" : "View original"}</a>}
    </div>}
  </div>;
}
