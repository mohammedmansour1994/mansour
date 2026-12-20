"use client";

import {
  LayoutDashboard, Landmark, BookOpenText, ListTree, Scale, TrendingUp, Building2, PiggyBank, Target,
  CalendarClock, Users, UsersRound, Car, FileText, Building, UserCog, ShieldCheck, Wallet, Receipt,
  CircleDollarSign, Bell, Search, Menu, X, LogOut, Languages, Download, ChevronDown, ChevronLeft, ChevronRight,
  ArrowUpRight, ArrowDownRight, Plus, Filter, CheckCircle2, Clock, XCircle, Undo2, Send, FileCheck2,
  Camera, Sun, Moon, Printer, BarChart3, Handshake, HandCoins, ArrowLeftRight, FileSpreadsheet, Presentation, Inbox, Paperclip, Gavel, Palette, LayoutGrid, Settings, LifeBuoy, Sparkles, Route, Upload,
  House, MessageSquareText, CircleQuestionMark, ShoppingCart, Truck, ClipboardCheck, Database, CalendarDays, MonitorCog, NotebookTabs, Boxes, Banknote, CircleCheckBig, FileInput, FileOutput, ChartLine, ChartColumnIncreasing, Calculator, Bot, Cpu, Mail, Phone,
  type LucideIcon,
} from "lucide-react";

const ICONS: Record<string, LucideIcon> = {
  dashboard: LayoutDashboard, finance: Landmark, journal: BookOpenText, accounts: ListTree, trial: Scale,
  income: TrendingUp, balance: Building2, budget: PiggyBank, costcenter: Target, periods: CalendarClock,
  employees: Users, groups: UsersRound, vehicles: Car, documents: FileText, companies: Building,
  users: UserCog, permissions: ShieldCheck, wallet: Wallet, receipt: Receipt, money: CircleDollarSign,
  bell: Bell, search: Search, menu: Menu, close: X, logout: LogOut, lang: Languages, download: Download,
  down: ChevronDown, left: ChevronLeft, right: ChevronRight, up: ArrowUpRight, dn: ArrowDownRight,
  plus: Plus, filter: Filter, ok: CheckCircle2, clock: Clock, bad: XCircle, undo: Undo2, send: Send, post: FileCheck2,
  camera: Camera, sun: Sun, moon: Moon, print: Printer, reports: BarChart3, party: Handshake, request: HandCoins,
  cashflow: ArrowLeftRight, sheet: FileSpreadsheet, board: Presentation, inbox: Inbox, attach: Paperclip, fine: Gavel, palette: Palette, settings: Settings, help: LifeBuoy, apps: LayoutGrid, sparkle: Sparkles, route: Route, upload: Upload,
  home: House, chat: MessageSquareText, helpc: CircleQuestionMark, cart: ShoppingCart, truck: Truck, approve: ClipboardCheck, database: Database, calendar: CalendarDays, controlling: MonitorCog, ledger: NotebookTabs, assets: Boxes, cash: Banknote, check: CircleCheckBig, payable: FileOutput, receivable: FileInput, trend: ChartLine, perf: ChartColumnIncreasing, bank: Landmark, calc: Calculator, ai: Bot, it: Cpu, mail: Mail, phone: Phone,
};

export function Icon({ name, className = "h-5 w-5", strokeWidth = 1.8 }: { name: string; className?: string; strokeWidth?: number }) {
  const C = ICONS[name] ?? LayoutDashboard;
  return <C className={className} strokeWidth={strokeWidth} aria-hidden />;
}

/**
 * A "3D clay" icon: a glossy rounded tile with depth (a darker base under it, a light sheen on top,
 * a coloured glow beneath) and the line icon in white. c1 is the light end of the colour, c2 the deep end.
 */
export function Icon3D({ name, c1, c2, size = 48, className = "" }: { name: string; c1: string; c2: string; size?: number; className?: string }) {
  const C = ICONS[name] ?? LayoutDashboard;
  const r = Math.round(size * 0.3);
  const depth = Math.max(3, Math.round(size * 0.08));
  return (
    <span
      className={`i3d relative inline-grid shrink-0 place-items-center text-white ${className}`}
      style={{
        width: size,
        height: size,
        borderRadius: r,
        background: `linear-gradient(150deg, ${c1} 0%, ${c2} 100%)`,
        boxShadow: `inset 0 ${Math.round(size * 0.05)}px ${Math.round(size * 0.08)}px rgb(255 255 255 / 0.55), inset 0 -${Math.round(size * 0.07)}px ${Math.round(size * 0.12)}px rgb(0 0 0 / 0.22), 0 ${depth}px 0 ${c2}, 0 ${depth + 2}px 0 rgb(0 0 0 / 0.18), 0 ${depth + size * 0.25}px ${size * 0.45}px -${size * 0.15}px ${c2}cc`,
      }}
      aria-hidden
    >
      <span className="pointer-events-none absolute inset-x-[12%] top-[6%] h-[42%] rounded-[40%] bg-gradient-to-b from-white/60 to-white/0" />
      <C className="relative" style={{ width: size * 0.5, height: size * 0.5, filter: "drop-shadow(0 2px 2px rgb(0 0 0 / 0.28))" }} strokeWidth={2.1} />
    </span>
  );
}
