// Shared helpers for the notification bell and the notifications page.

// One entry per notification type: the label shown in filters and the colour
// "tone" used by the icon badge (CSS: .nf-tone--<tone>). The icon itself lives
// in components/Notifications/NotificationIcon.jsx.
export const NOTIFICATION_TYPES = [
  { key: 'Leave', label: 'Leave', tone: 'blue' },
  { key: 'Payroll', label: 'Payroll', tone: 'green' },
  { key: 'Attendance', label: 'Attendance', tone: 'teal' },
  { key: 'Task', label: 'Tasks', tone: 'orange' },
  { key: 'Goal', label: 'Goals', tone: 'pink' },
  { key: 'Performance', label: 'Performance', tone: 'purple' },
  { key: 'Announcement', label: 'Announcements', tone: 'indigo' },
  { key: 'Birthday', label: 'Birthdays', tone: 'amber' },
  { key: 'Asset', label: 'Asset charges', tone: 'red' },
  { key: 'Chat', label: 'Messages', tone: 'blue' },
  { key: 'System', label: 'System', tone: 'gray' },
]

const TYPE_BY_KEY = Object.fromEntries(NOTIFICATION_TYPES.map((type) => [type.key, type]))

export const typeMeta = (type) => TYPE_BY_KEY[type] || TYPE_BY_KEY.System

// Kept for backward compatibility with the old class names.
export const typeTone = (type) => typeMeta(type).tone

const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'} ago`

// "just now", "2 minutes ago", "1 hour ago", "3 days ago", then a plain date.
export const timeAgo = (value, now = Date.now()) => {
  const then = new Date(value).getTime()
  if (Number.isNaN(then)) return ''

  const seconds = Math.max(Math.floor((now - then) / 1000), 0)
  if (seconds < 45) return 'just now'

  const minutes = Math.round(seconds / 60)
  if (minutes < 60) return plural(Math.max(minutes, 1), 'minute')

  const hours = Math.floor(minutes / 60)
  if (hours < 24) return plural(hours, 'hour')

  const days = Math.floor(hours / 24)
  if (days < 7) return plural(days, 'day')

  return new Date(value).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: new Date(value).getFullYear() === new Date(now).getFullYear() ? undefined : 'numeric' })
}

export const formatCount = (count) => (count > 99 ? '99+' : String(count))
