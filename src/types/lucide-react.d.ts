declare module 'lucide-react' {
  import type { SVGProps, FC } from 'react';

  export interface LucideProps extends SVGProps<SVGSVGElement> {
    size?: number | string;
    strokeWidth?: number | string;
    absoluteStrokeWidth?: boolean;
  }

  export type LucideIcon = FC<LucideProps>;

  // Icons used in SellerClip
  export const BookOpen: LucideIcon;
  export const Landmark: LucideIcon;
  export const Gift: LucideIcon;
  export const Receipt: LucideIcon;
  export const Wallet: LucideIcon;
  export const LogOut: LucideIcon;
  export const LayoutDashboard: LucideIcon;
  export const Home: LucideIcon;
  export const ExternalLink: LucideIcon;
  export const Bell: LucideIcon;
  export const CreditCard: LucideIcon;
  export const FileText: LucideIcon;
  export const Settings: LucideIcon;
  export const Tag: LucideIcon;
  export const Package: LucideIcon;
  export const Globe: LucideIcon;
  export const CalendarDays: LucideIcon;
  export const SlidersHorizontal: LucideIcon;
  export const Zap: LucideIcon;
  export const Star: LucideIcon;
  export const Copy: LucideIcon;
  export const Banknote: LucideIcon;
  export const Cpu: LucideIcon;
  export const Inbox: LucideIcon;
  export const PanelLeft: LucideIcon;
  export const ArrowRight: LucideIcon;
  export const ArrowUpRight: LucideIcon;
  export const ArrowLeft: LucideIcon;
  export const ChevronLeft: LucideIcon;
  export const Play: LucideIcon;
  export const Pause: LucideIcon;
  export const XIcon: LucideIcon;
  export const Menu: LucideIcon;
  export const Sparkles: LucideIcon;
  export const ChevronDown: LucideIcon;
  export const Film: LucideIcon;
  export const ShieldCheck: LucideIcon;
  export const Building2: LucideIcon;
  export const UserRound: LucideIcon;
  export const Store: LucideIcon;
  export const Instagram: LucideIcon;
  export const Youtube: LucideIcon;
  export const Heart: LucideIcon;
  export const Bookmark: LucideIcon;
  export const CirclePlay: LucideIcon;
  export const Camera: LucideIcon;
  export const CircleDollarSign: LucideIcon;
  export const ShoppingBag: LucideIcon;
  export const WandSparkles: LucideIcon;
  export const Video: LucideIcon;
  export const Upload: LucideIcon;
  export const Link2: LucideIcon;
  export const PenLine: LucideIcon;
  export const Check: LucideIcon;
  export const ChevronRight: LucideIcon;
  export const MessageSquare: LucideIcon;
  export const X: LucideIcon;
  export const ClipboardList: LucideIcon;
  export const Target: LucideIcon;
  export const PartyPopper: LucideIcon;
  export const CheckCircle2: LucideIcon;
  export const XCircle: LucideIcon;
  export const Clock: LucideIcon;
  export const Send: LucideIcon;
  export const Search: LucideIcon;
  export const Megaphone: LucideIcon;
  export const Users: LucideIcon;
  export const Clapperboard: LucideIcon;
  export const HeartHandshake: LucideIcon;
  export const ShieldOff: LucideIcon;
}
