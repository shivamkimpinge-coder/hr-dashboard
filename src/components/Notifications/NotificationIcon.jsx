import {
  Cake, CalendarDays, Clock, Info, ListChecks, Megaphone, MessageCircle, Package, Target, TrendingUp, Wallet,
} from 'lucide-react'
import { typeMeta } from '../../utils/Notifictions/notificationStore'

// One icon per notification type, on a soft coloured badge.
const ICONS = {
  Leave: CalendarDays,
  Payroll: Wallet,
  Attendance: Clock,
  Task: ListChecks,
  Goal: Target,
  Performance: TrendingUp,
  Announcement: Megaphone,
  Birthday: Cake,
  Asset: Package,
  Chat: MessageCircle,
  System: Info,
}

function NotificationIcon({ type, size = 18, className = '' }) {
  const Icon = ICONS[type] || Info
  return (
    <span className={`nf-icon nf-tone--${typeMeta(type).tone} ${className}`.trim()} aria-hidden="true" title={typeMeta(type).label}>
      <Icon size={size} strokeWidth={2} />
    </span>
  )
}

export default NotificationIcon
