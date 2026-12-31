"use client";

import { RotateCw,
  LayoutDashboard, Landmark, BookOpenText, ListTree, Scale, TrendingUp, Building2, PiggyBank, Target,
  CalendarClock, Users, UsersRound, Car, FileText, Building, UserCog, ShieldCheck, Wallet, Receipt,
  CircleDollarSign, Bell, Search, Menu, X, LogOut, Languages, Download, ChevronDown, ChevronLeft, ChevronRight,
  ArrowUpRight, ArrowDownRight, Plus, Filter, CheckCircle2, Clock, XCircle, Undo2, Send, FileCheck2,
  Camera, Sun, Moon, Printer, BarChart3, Handshake, HandCoins, ArrowLeftRight, FileSpreadsheet, Presentation, Inbox, Paperclip, Gavel, Palette, LayoutGrid, Settings, LifeBuoy, Sparkles, Route, Upload,
  House, MessageSquareText, CircleQuestionMark, ShoppingCart, Truck, ClipboardCheck, Database, CalendarDays, MonitorCog, NotebookTabs, Boxes, Banknote, Star, Flag, CircleCheckBig, FileInput, FileOutput, ChartLine, ChartColumnIncreasing, Calculator, Bot, Cpu, Mail, Phone,
  type LucideIcon,
} from "lucide-react";

const ICONS: Record<string, LucideIcon> = {
  dashboard: LayoutDashboard, finance: Landmark, journal: BookOpenText, accounts: ListTree, trial: Scale,
  income: TrendingUp, balance: Building2, budget: PiggyBank, costcenter: Target, periods: CalendarClock,
  employees: Users, groups: UsersRound, vehicles: Car, documents: FileText, companies: Building,
  users: UserCog, permissions: ShieldCheck, wallet: Wallet, receipt: Receipt, money: CircleDollarSign,
  bell: Bell, search: Search, menu: Menu, close: X, logout: LogOut, lang: Languages, download: Download,
  down: ChevronDown, back: ChevronRight, left: ChevronLeft, right: ChevronRight, up: ArrowUpRight, dn: ArrowDownRight,
  plus: Plus, filter: Filter, ok: CheckCircle2, clock: Clock, bad: XCircle, undo: Undo2, send: Send, post: FileCheck2,
  camera: Camera, sun: Sun, moon: Moon, print: Printer, reports: BarChart3, party: Handshake, request: HandCoins,
  cashflow: ArrowLeftRight, sheet: FileSpreadsheet, board: Presentation, inbox: Inbox, attach: Paperclip, fine: Gavel, palette: Palette, settings: Settings, help: LifeBuoy, apps: LayoutGrid, sparkle: Sparkles, route: Route, upload: Upload,
  refresh: RotateCw, star: Star, flag: Flag, home: House, chat: MessageSquareText, helpc: CircleQuestionMark, cart: ShoppingCart, truck: Truck, approve: ClipboardCheck, database: Database, calendar: CalendarDays, controlling: MonitorCog, ledger: NotebookTabs, assets: Boxes, cash: Banknote, check: CircleCheckBig, payable: FileOutput, receivable: FileInput, trend: ChartLine, perf: ChartColumnIncreasing, bank: Landmark, calc: Calculator, ai: Bot, it: Cpu, mail: Mail, phone: Phone,
};

export function Icon({ name, className = "h-5 w-5", strokeWidth = 1.8 }: { name: string; className?: string; strokeWidth?: number }) {
  const C = ICONS[name] ?? LayoutDashboard;
  return <C className={className} strokeWidth={strokeWidth} aria-hidden />;
}

/**
 * A section icon: the line icon on a soft tinted square with a hairline ring.
 * `dark` is for coloured backgrounds, where c1 is the colour of the lines.
 */
export function Icon3D({ name, c1, size = 48, className = "", dark = false }: { name: string; c1: string; c2?: string; size?: number; className?: string; dark?: boolean }) {
  const C = ICONS[name] ?? LayoutDashboard;
  const base = "#0a5fc2"; // one accent for the whole system
  return (
    <span
      className={`i3d relative inline-grid shrink-0 place-items-center ${className}`}
      style={{
        width: size,
        height: size,
        borderRadius: 6,
        background: dark ? "rgb(255 255 255 / 0.08)" : `${base}14`,
        boxShadow: dark ? "inset 0 0 0 1px rgb(255 255 255 / 0.12)" : `inset 0 0 0 1px ${base}24`,
        color: dark ? c1.slice(0, 7) : "var(--deep)",
      }}
      aria-hidden
    >
      <C style={{ width: size * 0.48, height: size * 0.48 }} strokeWidth={1.9} />
    </span>
  );
}
