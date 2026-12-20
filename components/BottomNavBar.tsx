"use client";

import { useAuthModal } from "@/components/auth/AuthProvider";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, SlidersHorizontal, Calendar, User, MoreHorizontal } from "lucide-react";
import { useLanguage } from "@/components/i18n/LanguageProvider";

const TABS = [
  { href: "/", label: "Home", Icon: Home },
  { href: "/filter", label: "Filter", Icon: SlidersHorizontal },
  { href: "/appointments", label: "Appointments", Icon: Calendar },
  { href: "/profile", label: "Profile", Icon: User },
  { href: "/more", label: "More", Icon: MoreHorizontal },
] as const;

const HIDDEN_BOTTOM_NAV_PREFIXES = [
  "/admin",
  "/admindraft",
  "/ads",
  "/booking",
  "/doglistings",
  "/onboarding",
  "/shelter",
] as const;

function hidesAdopterNavigation(pathname: string) {
  return HIDDEN_BOTTOM_NAV_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

export default function BottomNavBar() {
  const { closeAuthModal } = useAuthModal();
  const pathname = usePathname();
  const { t } = useLanguage();

  if (hidesAdopterNavigation(pathname)) {
    return null;
  }

  return (
    <nav
      className="fixed bottom-0 z-50 bg-white border-t border-[#d6c8ad] shadow-[0_-2px_10px_rgba(101,88,79,0.1)]"
      style={{ width: "100%", maxWidth: 402, left: "50%", transform: "translateX(-50%)" }}
    >
      <div className="flex items-center justify-around h-[70px] px-2">
        {TABS.map(({ href, label, Icon }) => {
          const highlight = href === "/filter" && (pathname === "/" || pathname === "/swipe");
          const active = href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/");
          return (
            <Link
              key={href}
              href={href}
              onClick={closeAuthModal}
              className={`flex flex-col items-center justify-center flex-1 transition-colors ${highlight
                ? "h-14 rounded-2xl bg-[#a8475a] text-white shadow-md active:bg-[#88394a]"
                : "h-full active:bg-[#d6c8ad]/20"}`}
            >
              <Icon
                size={24}
                className={`mb-1 transition-colors ${highlight ? "text-white font-bold" : active ? "text-[#cd8188]" : "text-[#65584f]/60"}`}
                strokeWidth={2}
                aria-hidden="true"
              />
              <span className={`text-[11px] transition-colors ${highlight ? "text-white font-bold" : active ? "text-[#cd8188] font-semibold" : "text-[#65584f]/60 font-medium"}`}>
                {t(label)}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
