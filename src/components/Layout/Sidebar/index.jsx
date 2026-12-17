import { useMemo } from 'react'
import { MessagesSquare } from 'lucide-react'
import { canUseChat } from '../../Chat/chatUtils'
import ChatUnreadBadge from '../../Chat/ChatUnreadBadge'
import { NavLink } from 'react-router-dom'
import {
  IconGrid,
  IconUsers,
  IconClock,
  IconKanban,
  IconWallet,
  IconCalendar,
  IconTrendingUp,
  IconSparkle,
  IconBriefcase,
} from './icons'

function buildSuperAdminNavItems() {
  return [{ key: 'companies', label: 'Companies', icon: IconGrid, to: '/superadmin', end: true }]
}

function buildNavItems(canManageEmployees, chatEnabled) {
  return [
    { key: 'dashboard', label: 'Dashboard', icon: IconGrid, to: '/dashboard', end: true },

    canManageEmployees && {
  key: 'employees',
  label: 'Employees',
  icon: IconUsers,
  to: '/dashboard/employees'
},

    { key: 'attendance', label: 'Attendance', icon: IconClock, to: '/dashboard/attendance' },
    { key: 'leaves', label: 'Leaves', icon: IconCalendar, to: '/dashboard/leave' },
    { key: 'performance', label: 'Performance', icon: IconTrendingUp, to: '/dashboard/performance' },
    { key: 'reviews', label: 'Google Reviews', icon: IconSparkle, to: '/dashboard/reviews' },
    { key: 'payroll', label: 'Payroll', icon: IconWallet, to: '/dashboard/payroll' },
    canManageEmployees
      ? { key: 'asset-recovery', label: 'Asset Recovery', icon: IconBriefcase, to: '/dashboard/asset-recovery' }
      : { key: 'my-asset-charges', label: 'My Asset Charges', icon: IconBriefcase, to: '/dashboard/my-asset-charges' },
    { key: 'tasks', label: 'Tasks', icon: IconKanban, to: '/dashboard/tasks' },
    chatEnabled && { key: 'messages', label: 'Messages', icon: MessagesSquare, to: '/dashboard/messages' },
  ].filter(Boolean)
}

function Sidebar({ currentUser, collapsed = false, mobileOpen = false, onNavigate }) {
  const isAdmin = currentUser?.role === 'Admin'
const isHR = currentUser?.role === 'HR'
const isSuperAdmin = currentUser?.role === 'SuperAdmin'

const canManageEmployees = isAdmin || isHR
const chatEnabled = canUseChat(currentUser)

const navItems = useMemo(
  () => (isSuperAdmin ? buildSuperAdminNavItems() : buildNavItems(canManageEmployees, chatEnabled)),
  [isSuperAdmin, canManageEmployees, chatEnabled]
)

  return (
    <aside className={`sidebar-card${collapsed ? ' is-collapsed' : ''}${mobileOpen ? ' is-mobile-open' : ''}`}>
      <div className="sidebar-brand">
        <span className="sidebar-brand-mark" aria-hidden="true">
          HR
        </span>
        <span className="sidebar-brand-text">HR Office</span>
      </div>

      <p className="sidebar-section-label">Menu</p>

      <nav className="sidebar-links" aria-label="Workspace">
        {navItems.map((item) => {
          const Icon = item.icon
          return (
            <NavLink
              key={item.key}
              to={item.to}
              end={item.end}
              aria-label={item.label}
              title={collapsed ? item.label : undefined}
              onClick={onNavigate}
              className={({ isActive }) => `sidebar-nav-item${isActive ? ' active-link' : ''}`}
            >
              <span className="sidebar-nav-icon">
                <Icon />
              </span>
              <span className="sidebar-nav-label">{item.label}</span>
              {item.key === 'messages' && <ChatUnreadBadge collapsed={collapsed} userId={currentUser?._id || currentUser?.id} />}
            </NavLink>
          )
        })}
      </nav>
    </aside>
  )
}

export default Sidebar
