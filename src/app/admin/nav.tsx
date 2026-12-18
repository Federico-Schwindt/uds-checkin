"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  ClipboardList,
  ListChecks,
  MessageSquareText,
  MailCheck,
  History,
  Settings,
  Upload,
  LogOut,
  CalendarClock,
  CalendarRange,
  Inbox,
  Megaphone,
  Users,
  Briefcase,
  BookOpen,
  Timer,
  BadgeDollarSign,
  Undo2,
  FileBarChart,
} from "lucide-react";
import { GROUP_LABEL, groupedAdminScreens } from "@/lib/app-map";
import { cn } from "@/lib/utils";

const ICONS: Record<string, typeof Settings> = {
  "/admin": LayoutDashboard,
  "/admin/floor": Timer,
  "/admin/entries": ClipboardList,
  "/admin/schedule": CalendarRange,
  "/admin/team": Users,
  "/admin/bonus": BadgeDollarSign,
  "/admin/returns": Undo2,
  "/admin/reports": FileBarChart,
  "/admin/assistant": MessageSquareText,
  "/admin/attendance": CalendarClock,
  "/admin/requests": Inbox,
  "/admin/announcements": Megaphone,
  "/admin/activity": History,
  "/admin/messages": MailCheck,
  "/admin/form": ListChecks,
  "/admin/templates": MessageSquareText,
  "/admin/settings": Settings,
  "/admin/import": Upload,
};

export function AdminNav({ userName }: { userName?: string }) {
  const pathname = usePathname();
  const groups = groupedAdminScreens();

  const signOut = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    window.location.href = "/lock";
  };

  return (
    <nav className="py-2 lg:py-3 lg:flex-1 flex lg:flex-col overflow-x-auto lg:overflow-visible">
      {groups.map(({ group, screens }) => (
        <div key={group} className="contents lg:block lg:mb-2">
          {/* The labels only earn their space in the vertical sidebar. */}
          <p className="max-lg:hidden px-5 pb-1 pt-3 text-[12.5px] font-medium text-[#8597ba]">
            {GROUP_LABEL[group]}
          </p>
          {screens.map((s) => {
            const Icon = ICONS[s.href] ?? Briefcase;
            const active = s.exact ? pathname === s.href : pathname === s.href || pathname.startsWith(`${s.href}/`);
            return (
              <Link
                key={s.href}
                href={s.href}
                title={s.purpose}
                className={cn(
                  "flex items-center gap-3 px-4 py-2 text-[14.5px] font-medium whitespace-nowrap border-b-[3px] lg:border-b-0 lg:border-l-4",
                  active ? "bg-[#16264a] text-white border-signal-500" : "border-transparent text-[#d6e2fb] hover:bg-white/5 hover:text-white"
                )}
              >
                <Icon className="w-4 h-4 shrink-0" />
                {s.label}
              </Link>
            );
          })}
        </div>
      ))}

      <div className="lg:mt-auto lg:pt-3 lg:border-t lg:border-white/10 contents lg:block">
        <Link
          href="/"
          title="The jobs list every technician works from"
          className="flex items-center gap-3 px-4 py-2 text-[14.5px] font-medium whitespace-nowrap border-transparent lg:border-l-4 text-[#d6e2fb] hover:bg-white/5 hover:text-white"
        >
          <Briefcase className="w-4 h-4 shrink-0" />
          Jobs
        </Link>
        <Link
          href="/help"
          title="How every part of this app works, with pictures"
          className="flex items-center gap-3 px-4 py-2 text-[14.5px] font-medium whitespace-nowrap border-transparent lg:border-l-4 text-[#d6e2fb] hover:bg-white/5 hover:text-white"
        >
          <BookOpen className="w-4 h-4 shrink-0" />
          Guide
        </Link>
        <button
          onClick={signOut}
          className="w-full flex items-center gap-3 px-4 py-2 text-[14.5px] font-medium whitespace-nowrap border-transparent lg:border-l-4 text-[#d6e2fb] hover:bg-white/5 hover:text-white"
          title={userName ? `Signed in as ${userName}` : undefined}
        >
          <LogOut className="w-4 h-4 shrink-0" />
          Sign out{userName ? <span className="text-[#8597ba] font-normal max-lg:hidden">({userName})</span> : null}
        </button>
      </div>
    </nav>
  );
}
