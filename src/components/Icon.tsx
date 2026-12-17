"use client";

import {
  LayoutDashboard, Landmark, BookOpenText, ListTree, Scale, TrendingUp, Building2, PiggyBank, Target,
  CalendarClock, Users, UsersRound, Car, FileText, Building, UserCog, ShieldCheck, Wallet, Receipt,
  CircleDollarSign, Bell, Search, Menu, X, LogOut, Languages, Download, ChevronDown, ChevronLeft, ChevronRight,
  ArrowUpRight, ArrowDownRight, Plus, Filter, CheckCircle2, Clock, XCircle, Undo2, Send, FileCheck2,
  Camera, Sun, Moon, Printer, BarChart3, Handshake, HandCoins, ArrowLeftRight, FileSpreadsheet, Presentation, Inbox, Paperclip, Gavel, Palette, LayoutGrid, Settings, LifeBuoy, Sparkles, Route, Upload,
  House, MessageSquareText, CircleQuestionMark, ShoppingCart, Truck, ClipboardCheck, Database, CalendarDays, MonitorCog, NotebookTabs, Boxes, Banknote, CircleCheckBig, FileInput, FileOutput, ChartLine, ChartColumnIncreasing, Calculator,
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
  home: House, chat: MessageSquareText, helpc: CircleQuestionMark, cart: ShoppingCart, truck: Truck, approve: ClipboardCheck, database: Database, calendar: CalendarDays, controlling: MonitorCog, ledger: NotebookTabs, assets: Boxes, cash: Banknote, check: CircleCheckBig, payable: FileOutput, receivable: FileInput, trend: ChartLine, perf: ChartColumnIncreasing, bank: Landmark, calc: Calculator,
};

export function Icon({ name, className = "h-5 w-5", strokeWidth = 1.8 }: { name: string; className?: string; strokeWidth?: number }) {
  const C = ICONS[name] ?? LayoutDashboard;
  return <C className={className} strokeWidth={strokeWidth} aria-hidden />;
}
