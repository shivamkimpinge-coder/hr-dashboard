import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, Outlet, useNavigate, useOutletContext, useSearchParams } from 'react-router-dom'
import toast from 'react-hot-toast'
import Button from '../../../utils/Button/button'
import Header from '../../Layout/Header'
import Sidebar from '../../Layout/Sidebar'
import EmployeeList from '../../Empolyee/employeeList'
import { formatDateDisplay, statusPillClass as leaveStatusPillClass } from '../../Leave/leaveFormConfig'
import { MAX_SESSIONS_PER_DAY, canStartNewSession, formatTimeDisplay, getDateKey } from '../../../utils/AttendanceUtils/attendanceStore'
import { TASK_STATUS, formatDateDisplay as taskFormatDate, priorityPillClass as taskPriorityPillClass } from '../../Tasks/taskStore'
import PerfAvatar from '../../Performance/PerfAvatar'
import useApi from '../../../hooks/useApi'
import ImpersonationBanner from '../../SuperAdmin/ImpersonationBanner'
import { isManagerRole } from '../../../utils/roles'
import Pager from '../../../utils/Pagination/pager'
import { usePagination } from '../../../utils/Pagination/usePagination'
import { HeadcountChart } from './charts'

// import useApi from './useApi'

import {
  IconAlertTriangle,
  IconCalendar,
  IconClock,
  IconKanban,
  IconUserCheck,
  IconUserPlus,
  IconUsers,
  IconWallet,
} from '../../Layout/Sidebar/icons'

const ACTIVITY_PAGE_SIZE = 5

const HEADCOUNT_RANGES = [
  { value: 'monthly', label: 'Monthly' },
  { value: 'quarterly', label: 'Quarterly' },
  { value: 'annually', label: 'Annually' },
]

function useLiveClock() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30000)
    return () => clearInterval(id)
  }, [])
  return now
}

function greetingForHour(hour) {
  if (hour < 12) return 'Good morning'
  if (hour < 17) return 'Good afternoon'
  return 'Good evening'
}

function DashboardGreeting({ currentUser, subtitle }) {
  const now = useLiveClock()
  const firstName = (currentUser?.name || 'there').split(' ')[0]

  return (
    <div className="dashboard-greeting">
      <time className="overview-date" dateTime={getDateKey(now)}>{now.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</time>
      <h2>
        {greetingForHour(now.getHours())}, {firstName}
      </h2>
      <p>{subtitle}</p>
    </div>
  )
}

function useCountUp(value, duration = 700) {
  const target = Number(value) || 0
  const [display, setDisplay] = useState(target)
  const fromRef = useRef(target)

  useEffect(() => {
    const from = fromRef.current
    if (from === target) return undefined

    const start = performance.now()
    let raf
    const tick = (now) => {
      const t = Math.min(1, (now - start) / duration)
      const eased = 1 - Math.pow(1 - t, 3)
      setDisplay(Math.round(from + (target - from) * eased))
      if (t < 1) {
        raf = requestAnimationFrame(tick)
      } else {
        fromRef.current = target
      }
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [target, duration])

  return display
}

function QuickActionButton({ action }) {
  const content = (
    <>
      <span className={`quick-action-icon quick-action-icon--${action.tone}`}>
        <action.icon />
      </span>
      <span className="quick-action-text">
        <strong>{action.label}</strong>
        <small>{action.desc}</small>
      </span>
    </>
  )

  if (action.onClick) {
    return (
      <button type="button" className="quick-action-btn" onClick={action.onClick} disabled={action.disabled}>
        {content}
      </button>
    )
  }

  return (
    <Link to={action.to} className="quick-action-btn">
      {content}
    </Link>
  )
}

function QuickActions({ actions }) {
  return (
    <div className="panel h-100">
      <div className="panel-heading">
        <div>
          <p className="eyebrow">Shortcuts</p>
          <h3>Quick Actions</h3>
        </div>
      </div>
      <div className="quick-actions">
        {actions.map((action) => (
          <QuickActionButton key={action.label} action={action} />
        ))}
      </div>
    </div>
  )
}

function PendingApprovals({ leaves, loading, onApprove, onReject }) {
  return (
    <div className="panel h-100">
      <div className="panel-heading">
        <h3>Pending Leave Requests</h3>
      </div>

      {loading ? (
        <div className="skeleton-list" aria-hidden="true">
          <span className="skeleton skeleton-row" />
          <span className="skeleton skeleton-row" />
          <span className="skeleton skeleton-row" />
        </div>
      ) : leaves.length === 0 ? (
        <div className="empty-state">
          <span className="perf-empty-icon">
            <IconUserCheck />
          </span>
          <p>All caught up — no pending leave requests.</p>
        </div>
      ) : (
        <div className="approval-list">
          {leaves.slice(0, 4).map((leave) => (
            <div className="approval-item" key={leave._id}>
              <PerfAvatar name={leave.employeeName} size="sm" />
              <div className="approval-item-body">
                <strong>{leave.employeeName}</strong>
                <span>
                  {leave.leaveType} · {formatDateDisplay(leave.startDate)} – {formatDateDisplay(leave.endDate)} ·{' '}
                  {leave.days} day{leave.days === 1 ? '' : 's'}
                </span>
              </div>
              <div className="table-actions">
                <Button variant="approve" onClick={() => onApprove(leave)}>
                  Approve
                </Button>
                <Button variant="reject" onClick={() => onReject(leave)}>
                  Reject
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

const EMPLOYEE_STAT_META = [
  { icon: IconKanban, tone: 'blue' },
  { icon: IconAlertTriangle, tone: 'amber' },
  { icon: IconCalendar, tone: 'purple' },
  { icon: IconUserCheck, tone: 'green' },
]

function TodayAttendanceCard({ record, onCheckIn, onCheckOut, submitting }) {
  const statusLabel = !record?.checkIn ? 'Not Checked In' : record?.hasOpenSession ? 'Currently Working' : 'Completed'
  const statusClass = !record?.checkIn ? 'pill-muted' : record?.hasOpenSession ? 'pill-warning' : 'pill-success'

  const sessions = record?.sessions || []
  const sessionsUsed = record?.sessionsUsed ?? sessions.length
  const maxSessions = record?.maxSessionsPerDay ?? MAX_SESSIONS_PER_DAY
  const lastSession = sessions[sessions.length - 1] || null
  const canCheckInAgain = canStartNewSession(record)

  return (
    <div className="panel h-100">
      <div className="panel-heading">
        <div>
          <p className="eyebrow">Today</p>
          <h3>Your Attendance</h3>
        </div>
        <Button variant="secondary" to="/dashboard/attendance">
          Details
        </Button>
      </div>

      <div className="attendance-hero-status-head">
        <span className={`pill ${statusClass}`}>{statusLabel}</span>
        <span className="attendance-session-count">
          {sessionsUsed}/{maxSessions} check-ins used
        </span>
      </div>

      <div className="attendance-time-chips" style={{ marginTop: 12 }}>
        <div className="attendance-time-chip">
          <span className="attendance-time-chip-label">{lastSession ? `Session ${sessionsUsed} — In` : 'Check In'}</span>
          <strong>{formatTimeDisplay(lastSession?.checkIn)}</strong>
        </div>
        <span className="attendance-time-chip-arrow" aria-hidden="true">
          →
        </span>
        <div className="attendance-time-chip">
          <span className="attendance-time-chip-label">Out</span>
          <strong>{lastSession?.checkOut ? formatTimeDisplay(lastSession.checkOut) : '—'}</strong>
        </div>
      </div>

      <div className="action-row">
        {record?.hasOpenSession ? (
          <Button onClick={onCheckOut} disabled={submitting}>
            {submitting ? 'Checking Out...' : 'Check Out'}
          </Button>
        ) : canCheckInAgain ? (
          <Button onClick={onCheckIn} disabled={submitting}>
            {submitting ? 'Checking In...' : sessionsUsed === 0 ? 'Check In' : 'Check In Again'}
          </Button>
        ) : (
          <span className="form-hint">All {maxSessions} check-ins used for today.</span>
        )}
      </div>
    </div>
  )
}

function MyTasksPreview({ tasks, loading }) {
  const openTasks = tasks
    .filter((task) => task.status !== TASK_STATUS.DONE)
    .sort((a, b) => (a.dueDate || '9999-12-31').localeCompare(b.dueDate || '9999-12-31'))
    .slice(0, 4)

  return (
    <div className="panel h-100">
      <div className="panel-heading">
        <div>
          <p className="eyebrow">Assigned to you</p>
          <h3>My Tasks</h3>
        </div>
        <Button variant="secondary" to="/dashboard/tasks">
          View all
        </Button>
      </div>

      {loading ? (
        <p className="form-hint">Loading...</p>
      ) : openTasks.length === 0 ? (
        <div className="empty-state">
          <span className="perf-empty-icon">
            <IconKanban />
          </span>
          <p>No open tasks — you're all caught up.</p>
        </div>
      ) : (
        <div className="approval-list">
          {openTasks.map((task) => (
            <div className="approval-item" key={task._id}>
              <span className={`pill ${taskPriorityPillClass(task.priority)}`}>{task.priority}</span>
              <div className="approval-item-body">
                <strong>{task.title}</strong>
                <span>
                  {taskFormatDate(task.dueDate)} · {task.status}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function MyLeavePreview({ leaves, loading }) {
  const recent = [...leaves]
    .sort((a, b) => new Date(b.appliedOn || b.createdAt || b.startDate) - new Date(a.appliedOn || a.createdAt || a.startDate))
    .slice(0, 4)

  return (
    <div className="panel h-100">
      <div className="panel-heading">
        <div>
          <p className="eyebrow">Time off</p>
          <h3>My Leave Requests</h3>
        </div>
        <Button to="/dashboard/leave/apply">Apply Leave</Button>
      </div>

      {loading ? (
        <p className="form-hint">Loading...</p>
      ) : recent.length === 0 ? (
        <div className="empty-state">
          <span className="perf-empty-icon">
            <IconCalendar />
          </span>
          <p>No leave requests yet.</p>
        </div>
      ) : (
        <div className="approval-list">
          {recent.map((leave) => (
            <div className="approval-item" key={leave._id}>
              <span className={`pill ${leaveStatusPillClass(leave.status)}`}>{leave.status}</span>
              <div className="approval-item-body">
                <strong>{leave.leaveType}</strong>
                <span>
                  {formatDateDisplay(leave.startDate)} – {formatDateDisplay(leave.endDate)} · {leave.days} day
                  {leave.days === 1 ? '' : 's'}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function EmployeeOverview({ currentUser }) {
  const navigate = useNavigate()
  const { getMyAttendance, checkInAttendance, checkOutAttendance, getMyTasks, getMyLeaves } = useApi()

  const [todayRecord, setTodayRecord] = useState(null)
  const [monthPresentCount, setMonthPresentCount] = useState(0)
  const [tasks, setTasks] = useState([])
  const [taskStats, setTaskStats] = useState({ openTasks: 0, dueSoonTasks: 0 })
  const [leaves, setLeaves] = useState([])
  const [pendingLeaveCount, setPendingLeaveCount] = useState(0)
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)

  const todayKey = getDateKey()

  const refresh = useCallback(async () => {
    setLoading(true)
    try {
      const [attendanceData, taskData, leaveData, pendingData] = await Promise.all([getMyAttendance(), getMyTasks({ openOnly: true, limit: 10 }), getMyLeaves({ limit: 4 }), getMyLeaves({ status: 'Pending', limit: 1 })])
      const history = attendanceData.attendance || []
      setTodayRecord(history.find((item) => item.date === todayKey) || null)
      const monthPrefix = todayKey.slice(0, 7)
      setMonthPresentCount(history.filter((item) => item.date.startsWith(monthPrefix) && item.status === 'Present').length)
      setTasks(taskData.tasks || [])
      setTaskStats(taskData.stats || { openTasks: 0, dueSoonTasks: 0 })
      setLeaves(leaveData.leaves || [])
      setPendingLeaveCount(pendingData.total || 0)
    } catch {
    } finally {
      setLoading(false)
    }
  }, [getMyAttendance, getMyTasks, getMyLeaves, todayKey])

  useEffect(() => {
    refresh()
  }, [refresh])

  const handleCheckIn = async () => {
    if (submitting) return
    setSubmitting(true)
    try {
      await checkInAttendance()
      toast.success('Checked in successfully.')
      refresh()
    } catch (error) {
      toast.error(error.message)
    } finally {
      setSubmitting(false)
    }
  }

  const handleCheckOut = async () => {
    if (submitting) return
    setSubmitting(true)
    try {
      await checkOutAttendance()
      toast.success('Checked out successfully.')
      refresh()
    } catch (error) {
      toast.error(error.message)
    } finally {
      setSubmitting(false)
    }
  }

  const openTasksCount = taskStats.openTasks
  const dueSoonCount = taskStats.dueSoonTasks

  const stats = [
    { label: 'Open Tasks', value: openTasksCount, trend: 'Assigned to you', to: '/dashboard/tasks' },
    { label: 'Due This Week', value: dueSoonCount, trend: 'Needs attention', to: '/dashboard/tasks' },
    { label: 'Pending Leave', value: pendingLeaveCount, trend: 'Awaiting approval', to: '/dashboard/leave' },
    { label: 'Present This Month', value: monthPresentCount, trend: 'Days marked present', to: '/dashboard/attendance/reports' },
  ]

  const todaySessionsUsed = todayRecord?.sessionsUsed ?? (todayRecord?.checkIn ? 1 : 0)
  const todayMaxSessions = todayRecord?.maxSessionsPerDay ?? 3

  const employeeQuickActions = [
    todayRecord?.hasOpenSession
      ? {
          label: submitting ? 'Checking Out...' : 'Check Out',
          desc: 'End your current session',
          icon: IconClock,
          onClick: handleCheckOut,
          disabled: submitting,
          tone: 'primary',
        }
      : canStartNewSession(todayRecord)
        ? {
            label: submitting ? 'Checking In...' : todaySessionsUsed === 0 ? 'Check In' : 'Check In Again',
            desc: todaySessionsUsed === 0 ? 'Start your work day' : `Session ${todaySessionsUsed + 1} of ${todayMaxSessions}`,
            icon: IconClock,
            onClick: handleCheckIn,
            disabled: submitting,
            tone: 'primary',
          }
        : {
            label: 'Attendance',
            desc: `All ${todayMaxSessions} check-ins used today`,
            icon: IconClock,
            to: '/dashboard/attendance',
            tone: 'primary',
          },
    { label: 'Apply Leave', desc: 'Request time off', icon: IconCalendar, to: '/dashboard/leave/apply', tone: 'amber' },
    { label: 'My Tasks', desc: 'View assigned tasks', icon: IconKanban, to: '/dashboard/tasks', tone: 'blue' },
    { label: 'My Payslips', desc: 'View salary history', icon: IconWallet, to: '/dashboard/payroll', tone: 'green' },
  ]

  return (
    <>
      <section className="row g-3">
        <div className="col-lg-12">
          <DashboardGreeting currentUser={currentUser} subtitle="Here's your workspace for today." />
        </div>
      </section>

      <section className="stats-grid">
        {stats.map((item, index) => {
          const meta = EMPLOYEE_STAT_META[index] || EMPLOYEE_STAT_META[0]
          return (
            <StatCard key={item.label} item={item} icon={meta.icon} tone={meta.tone} onClick={() => navigate(item.to)} />
          )
        })}
      </section>

      <section className="row g-3">
        <div className="col-lg-4">
          <QuickActions actions={employeeQuickActions} />
        </div>
        <div className="col-lg-8">
          <TodayAttendanceCard
            record={todayRecord}
            onCheckIn={handleCheckIn}
            onCheckOut={handleCheckOut}
            submitting={submitting}
          />
        </div>
      </section>

      <section className="row g-3">
        <div className="col-lg-6">
          <MyTasksPreview tasks={tasks} loading={loading} />
        </div>
        <div className="col-lg-6">
          <MyLeavePreview leaves={leaves} loading={loading} />
        </div>
      </section>
    </>
  )
}

const STAT_META = [
  { icon: IconUsers, tone: 'blue' },
  { icon: IconUserCheck, tone: 'green' },
  { icon: IconCalendar, tone: 'amber' },
  { icon: IconUserPlus, tone: 'purple' },
]

function StatCard({ item, icon: Icon, tone, onClick }) {
  const displayValue = useCountUp(item.value)

  return (
    <article
      className={`stat-card stat-card--clickable stat-card--${tone}`}
      onClick={onClick}
      role="button"
      tabIndex={0}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          onClick()
        }
      }}
    >
      <div className="stat-card-head">
        <span className="stat-card-icon">
          <Icon />
        </span>
        <p>{item.label}</p>
      </div>
      <h2>{displayValue.toLocaleString()}</h2>
      <span className="stat-card-trend">{item.trend}</span>
    </article>
  )
}

function OverviewContent({
  currentUser,
  employees,
  stats,
  loading,
  headcountSeries,
  workforce,
  statsLoading,
  statsError,
  retryStats,
  headcountRange,
  onHeadcountRangeChange,
  pendingLeaves,
  pendingLoading,
  onApproveLeave,
  onRejectLeave,
}) {
  const navigate = useNavigate()
  const activity = usePagination(employees, ACTIVITY_PAGE_SIZE)

  return (
    <>
      <section className="row g-3">
        <div className="col-lg-12">
          <DashboardGreeting currentUser={currentUser} subtitle="Here’s what’s happening with your team today." />
        </div>
      </section>

      <section className="stats-grid">
        {stats.map((item, index) => {
          const meta = STAT_META[index] || STAT_META[0]
          return (
            <StatCard
              key={item.label}
              item={item}
              icon={meta.icon}
              tone={meta.tone}
              onClick={() => navigate('/dashboard/employees')}
            />
          )
        })}
      </section>

      <section className="row g-3">
        <div className="col-lg-12">
          <div className="panel chart-card">
            <div className="panel-heading chart-card-head">
              <div><h3>Workforce growth</h3><p className="headcount-description">Team size and new hires over time</p></div>
              <div className="range-toggle">
                {HEADCOUNT_RANGES.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={headcountRange === option.value}
                    className={headcountRange === option.value ? 'is-active' : ''}
                    onClick={() => onHeadcountRangeChange(option.value)}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>
            {statsLoading ? <p role="status" className="headcount-feedback">Loading workforce data…</p>
              : statsError ? <div role="alert" className="headcount-feedback"><p>{statsError}</p><Button variant="secondary" onClick={retryStats}>Try again</Button></div>
              : <>
                <div className="headcount-coverage">
                  <span><strong>{workforce?.dated ?? 0}</strong> employees with recorded joining dates</span>
                  <span>As of {workforce?.asOf}</span>
                </div>
                {workforce?.dated > 0 ? <HeadcountChart data={headcountSeries} /> : <p className="headcount-feedback">Add employee joining dates to see your workforce trend.</p>}
                <p className="headcount-description">Based on the current employee roster and recorded joining dates. Includes active and inactive employees. Deleted records are excluded.</p>
              </>}

          </div>
        </div>
      </section>

      <section className="row g-3">
        <div className="col-lg-12">
          <PendingApprovals
            leaves={pendingLeaves}
            loading={pendingLoading}
            onApprove={onApproveLeave}
            onReject={onRejectLeave}
          />
        </div>
      </section>

      <section className="row g-3">
        <div className="col-lg-12">
          <div className="panel">
            <div className="panel-heading">
              <h3>Recent Activity</h3>
            </div>
            <div className="table-responsive">
              <table className="table table-dark table-hover align-middle mb-0">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Department</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    [0, 1, 2, 3, 4].map((row) => (
                      <tr key={row} aria-hidden="true">
                        <td>
                          <span className="skeleton skeleton-text" />
                        </td>
                        <td>
                          <span className="skeleton skeleton-text skeleton-text--sm" />
                        </td>
                        <td>
                          <span className="skeleton skeleton-pill" />
                        </td>
                      </tr>
                    ))
                  ) : employees.length === 0 ? (
                    <tr>
                      <td colSpan={3}>No employees yet.</td>
                    </tr>
                  ) : (
                    activity.pageItems.map((employee) => (
                      <tr
                        key={employee._id}
                        className="activity-row"
                        onClick={() => navigate(`/dashboard/employees?search=${encodeURIComponent(employee.name)}`)}
                      >
                        <td>
                          <span className="activity-row-name">
                            <PerfAvatar name={employee.name} size="sm" />
                            {employee.name}
                          </span>
                        </td>
                        <td>{employee.department}</td>
                        <td>
                          <span
                            className={`pill pill-dot ${employee.status === 'Active' ? 'pill-success' : 'pill-muted'}`}
                          >
                            <i aria-hidden="true" />
                            {employee.status || 'Active'}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {!loading ? (
              <Pager
                page={activity.page}
                pageSize={activity.pageSize}
                totalItems={activity.totalItems}
                totalPages={activity.totalPages}
                onChange={activity.setPage}
                label="employees"
              />
            ) : null}
          </div>
        </div>
      </section>
    </>
  )
}

function DashboardLayout({ onLogout, currentUser, onProfileUpdate }) {
  const isManager = isManagerRole(currentUser)
  const requestIds = useRef({ employees: 0, stats: 0, pending: 0, onLeave: 0 })
  const [searchParams] = useSearchParams()
  const employeeSearch = searchParams.get('search')?.trim() || ''

  const [employees, setEmployees] = useState([])
  const [statsData, setStatsData] = useState({ total: 0, active: 0, inactive: 0, newEmployees: 0 })
  const [loading, setLoading] = useState(true)
  const [statsLoading, setStatsLoading] = useState(true)
  const [statsError, setStatsError] = useState('')
  const [listError, setListError] = useState('')
  const [headcountRange, setHeadcountRange] = useState('monthly')
  const [pendingLeaves, setPendingLeaves] = useState([])
  const [pendingLoading, setPendingLoading] = useState(true)
  const [onLeaveToday, setOnLeaveToday] = useState(0)

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [sidebarMobileOpen, setSidebarMobileOpen] = useState(false)

  const toggleSidebar = () => {
    if (window.matchMedia('(max-width: 960px)').matches) {
      setSidebarMobileOpen((prev) => !prev)
    } else {
      setSidebarCollapsed((prev) => !prev)
    }
  }

  const { listEmployees, getEmployeeStats, listLeaves, approveLeave, rejectLeave } = useApi()

  const fetchEmployees = useCallback(
    async ({ silent = false } = {}) => {
      const id = ++requestIds.current.employees
      if (!silent) setLoading(true)
      setListError('')
      try {
        const params = { allPages: true }
        if (employeeSearch) params.search = employeeSearch

        const data = await listEmployees(params)
        if (id === requestIds.current.employees) setEmployees(data.employees || [])
      } catch (error) {
        if (error.status === 401) {
          onLogout?.()
          return
        }
        if (id === requestIds.current.employees) setListError(error.message)
      } finally {
        if (id === requestIds.current.employees) setLoading(false)
      }
    },
    [employeeSearch, listEmployees, onLogout]
  )

  const fetchStats = useCallback(async () => {
    const id = ++requestIds.current.stats
    setStatsLoading(true)
    setStatsError('')
    try {
      const data = await getEmployeeStats()
      if (!data.workforce) throw new Error('Workforce data is unavailable. Please try again.')
      if (id === requestIds.current.stats) setStatsData(data)
    } catch (error) {
      if (error.status === 401) onLogout?.()
      if (id === requestIds.current.stats) setStatsError(error.message || 'Unable to load workforce data.')
    } finally {
      if (id === requestIds.current.stats) setStatsLoading(false)
    }
  }, [getEmployeeStats, onLogout])

  const fetchPendingLeaves = useCallback(async () => {
    const id = ++requestIds.current.pending
    setPendingLoading(true)
    try {
      const data = await listLeaves({ status: 'Pending' })
      if (id === requestIds.current.pending) setPendingLeaves(data.leaves || [])
    } catch (error) {
      if (error.status === 401) onLogout?.()
    } finally {
      if (id === requestIds.current.pending) setPendingLoading(false)
    }
  }, [listLeaves, onLogout])

  const fetchOnLeaveToday = useCallback(async () => {
    const id = ++requestIds.current.onLeave
    try {
      const data = await listLeaves({ status: 'Approved' })
      const today = getDateKey()
      const count = (data.leaves || []).filter((leave) => {
        const start = getDateKey(new Date(leave.startDate))
        const end = getDateKey(new Date(leave.endDate))
        return start <= today && today <= end
      }).length
      if (id === requestIds.current.onLeave) setOnLeaveToday(count)
    } catch (error) {
      if (error.status === 401) onLogout?.()
    }
  }, [listLeaves, onLogout])

  useEffect(() => {
    const ids = requestIds.current
    if (!isManager) {
      setLoading(false)
      setPendingLoading(false)
      return
    }
    fetchEmployees()
    fetchStats()
    fetchPendingLeaves()
    fetchOnLeaveToday()
    return () => {
      for (const key of Object.keys(ids)) ids[key] += 1
    }
  }, [isManager, fetchEmployees, fetchStats, fetchPendingLeaves, fetchOnLeaveToday])

  const handleApproveLeave = async (leave) => {
    try {
      await approveLeave(leave._id)
      toast.success(`${leave.employeeName}'s leave approved.`)
      fetchPendingLeaves()
      fetchOnLeaveToday()
    } catch (error) {
      toast.error(error.message)
    }
  }

  const handleRejectLeave = async (leave) => {
    try {
      await rejectLeave(leave._id)
      toast.success(`${leave.employeeName}'s leave rejected.`)
      fetchPendingLeaves()
    } catch (error) {
      toast.error(error.message)
    }
  }

  const stats = [
    { label: 'Total Employees', value: statsData.total, trend: 'All team members' },
    { label: 'Active Employees', value: statsData.active, trend: 'Currently active' },
    { label: 'On Leave', value: onLeaveToday, trend: 'Away today' },
    { label: 'New Hires', value: statsData.newEmployees, trend: 'Joined in the last 7 days' },
  ]

  const headcountSeries = statsData.workforce?.series?.[headcountRange] || []

  const refreshEmployeeData = () => Promise.all([fetchEmployees({ silent: true }), fetchStats()])

  const outletContext = {
    currentUser,
    onLogout,
    onProfileUpdate,
    isManager,
    employees,
    employeeSearch,
    stats,
    loading,
    listError,
    headcountSeries,
    workforce: statsData.workforce,
    statsLoading,
    statsError,
    retryStats: fetchStats,
    headcountRange,
    setHeadcountRange,
    pendingLeaves,
    pendingLoading,
    refreshPendingLeaves: fetchPendingLeaves,
    handleApproveLeave,
    handleRejectLeave,
    refreshEmployeeData,
  }

  return (
    <div className={`dashboard-page${sidebarCollapsed ? ' sidebar-is-collapsed' : ''}`}>
      <Sidebar
        currentUser={currentUser}
        collapsed={sidebarCollapsed}
        mobileOpen={sidebarMobileOpen}
        onNavigate={() => setSidebarMobileOpen(false)}
      />

      {sidebarMobileOpen ? (
        <button
          type="button"
          className="sidebar-backdrop"
          aria-label="Close navigation"
          onClick={() => setSidebarMobileOpen(false)}
        />
      ) : null}

      <main className="dashboard-main">
        <Header currentUser={currentUser} onLogout={onLogout} onToggleSidebar={toggleSidebar} />
        <ImpersonationBanner currentUser={currentUser} />
        <Outlet context={outletContext} />
      </main>
    </div>
  )
}

export function DashboardHome() {
  const ctx = useOutletContext()
  const { isManager, refreshPendingLeaves } = ctx

  // The layout stays mounted while you move between dashboard pages, so its
  // pending-leave list would still show a request that was already approved
  // from the Leaves page. Refresh on every *return* visit, but not on the first
  // one: the layout has just fetched it, and asking twice is wasted.
  const firstVisit = useRef(true)
  useEffect(() => {
    if (firstVisit.current) {
      firstVisit.current = false
      return
    }
    if (isManager) refreshPendingLeaves()
  }, [isManager, refreshPendingLeaves])

  if (!ctx.isManager) return <EmployeeOverview currentUser={ctx.currentUser} />

  return (
    <OverviewContent
      currentUser={ctx.currentUser}
      employees={ctx.employees}
      stats={ctx.stats}
      loading={ctx.loading}
      workforce={ctx.workforce}
      statsLoading={ctx.statsLoading}
      statsError={ctx.statsError}
      retryStats={ctx.retryStats}
      headcountSeries={ctx.headcountSeries}
      headcountRange={ctx.headcountRange}
      onHeadcountRangeChange={ctx.setHeadcountRange}
      pendingLeaves={ctx.pendingLeaves}
      pendingLoading={ctx.pendingLoading}
      onApproveLeave={ctx.handleApproveLeave}
      onRejectLeave={ctx.handleRejectLeave}
    />
  )
}

export function EmployeeListPage() {
  const ctx = useOutletContext()
  const { listEmployees } = useApi()
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [data, setData] = useState({ employees: [], total: 0 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [version, setVersion] = useState(0)

  useEffect(() => { setPage(1) }, [ctx.employeeSearch])

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    listEmployees({ search: ctx.employeeSearch || undefined, page, limit: pageSize })
      .then(result => {
        if (!active) return
        if (page > result.totalPages) { setPage(result.totalPages); return }
        setData({ employees: result.employees || [], total: result.total || 0 })
      })
      .catch(err => { if (active) setError(err.message) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [listEmployees, ctx.employeeSearch, page, pageSize, version])

  const onChanged = async () => {
    setVersion(value => value + 1)
    await ctx.refreshEmployeeData()
  }

  return (
    <EmployeeList
      employees={data.employees}
      loading={loading}
      error={error}
      searchTerm={ctx.employeeSearch}
      currentUser={ctx.currentUser}
      onChanged={onChanged}
      pagination={{
        page, pageSize, total: data.total,
        onPageChange: setPage,
        onPageSizeChange: size => { setPageSize(size); setPage(1) },
      }}
    />
  )
}

export default DashboardLayout
