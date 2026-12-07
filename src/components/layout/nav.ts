import {
  Camera,
  ClipboardCheck,
  ClipboardList,
  Dumbbell,
  FileText,
  HeartPulse,
  House,
  PersonStanding,
  Settings,
  Target,
  TrendingUp,
  Utensils,
  type LucideIcon,
} from 'lucide-react'

export interface NavItem {
  to: string
  label: string
  short?: string
  icon: LucideIcon
  group: 'daily' | 'measure' | 'share' | 'coach' | 'app'
}

/**
 * Four daily destinations first (the phone tab bar), then everything else. Positions
 * never change, so muscle memory holds: Today · Train · Fuel · Progress · More.
 */
export const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Today', icon: House, group: 'daily' },
  { to: '/fitness', label: 'Train', icon: Dumbbell, group: 'daily' },
  { to: '/nutrition', label: 'Fuel', icon: Utensils, group: 'daily' },
  { to: '/progress', label: 'Progress', icon: TrendingUp, group: 'daily' },
  // On phones this sits first under More; Today also has a card that opens it.
  { to: '/check-in', label: 'Check-in', icon: ClipboardCheck, group: 'daily' },
  { to: '/physique', label: 'Body log', icon: PersonStanding, group: 'measure' },
  { to: '/fitness-test', label: 'Fitness test', icon: HeartPulse, group: 'measure' },
  { to: '/goals', label: 'Goals', icon: Target, group: 'measure' },
  { to: '/instagram', label: 'Instagram', icon: Camera, group: 'share' },
  { to: '/report', label: 'Reports', icon: FileText, group: 'share' },
  { to: '/coach', label: 'Coach', icon: ClipboardList, group: 'coach' },
  { to: '/settings', label: 'Settings', icon: Settings, group: 'app' },
]

export const NAV_GROUPS: { id: NavItem['group']; label: string }[] = [
  { id: 'daily', label: 'Daily' },
  { id: 'measure', label: 'Measure' },
  { id: 'share', label: 'Share' },
  { id: 'coach', label: 'Coach' },
  { id: 'app', label: 'App' },
]

export const PRIMARY_MOBILE = NAV_ITEMS.slice(0, 4)
export const SECONDARY_MOBILE = NAV_ITEMS.slice(4)
