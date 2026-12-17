import { lazy, Suspense, useState } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useNavigate } from 'react-router-dom'
import toast, { Toaster } from 'react-hot-toast'

import { LoadingState } from './utils/Loading/LoadingState'
const dashboardModule = () => import('./components/Dashboard/dashboard')
const DashboardLayout = lazy(() => dashboardModule().then(module => ({ default: module.default })))
const DashboardHome = lazy(() => dashboardModule().then(module => ({ default: module.DashboardHome })))
const EmployeeListPage = lazy(() => dashboardModule().then(module => ({ default: module.EmployeeListPage })))
const Profile = lazy(() => import('./components/Dashboard/profile'))
const Settings = lazy(() => import('./components/Dashboard/settings'))
const EmployeeDetails = lazy(() => import('./components/Empolyee/employeeDetails'))
const SalaryHistory = lazy(() => import('./components/Payroll/salaryHistory'))
const SalaryStructure = lazy(() => import('./components/Payroll/salaryStructure'))
const GenerateSalary = lazy(() => import('./components/Payroll/generateSalary'))
const LeaveList = lazy(() => import('./components/Leave/leaveList'))
const ApplyLeave = lazy(() => import('./components/Leave/applyLeave'))
const CheckInOut = lazy(() => import('./components/Attendance/checkInOut'))
const TeamAttendanceOverview = lazy(() => import('./components/Attendance/teamOverview'))
const MarkAttendance = lazy(() => import('./components/Attendance/markAttendance'))
const AttendanceReports = lazy(() => import('./components/Attendance/attendanceReports'))
const TaskBoard = lazy(() => import('./components/Tasks/taskBoard'))
const Goals = lazy(() => import('./components/Performance/goals'))
const GoogleReviews = lazy(() => import('./components/Review/GoogleReviews'))
const AssetRecoveryAdmin = lazy(() => import('./components/AssetRecovery/AssetRecoveryAdmin'))
const MyAssetCharges = lazy(() => import('./components/AssetRecovery/MyAssetCharges'))
const ChatPage = lazy(() => import('./components/Chat/ChatPage'))
const Notifications = lazy(() => import('./components/Notifications'))
const SuperAdminLayout = lazy(() => import('./components/SuperAdmin/layout'))
const SuperAdminDashboard = lazy(() => import('./components/SuperAdmin'))
const SuperAdminCompanyDetail = lazy(() => import('./components/SuperAdmin/companyDetail'))
const SuperAdminEmployeeDetail = lazy(() => import('./components/SuperAdmin/employeeDetail'))

const ForgetPass = lazy(() => import('./components/Auth/forgotpass'))
const Login = lazy(() => import('./components/Auth/login'))
const Signup = lazy(() => import('./components/Auth/signup'))
const ResetPass = lazy(() => import('./components/Auth/resetpass'))
const Setup2FA = lazy(() => import('./components/Auth/Setup2FA/Setup2FA'))

import { canUseChat } from './components/Chat/chatUtils'
import RequireManager from './utils/RequireManager'
import { isManagerRole, isSuperAdmin } from './utils/roles'
import useApi, { clearSession, getStoredUser, getToken, saveSession, saveStoredUser } from './hooks/useApi'

function AppRoutes() {
  const [isLoggedIn, setIsLoggedIn] = useState(() => Boolean(getToken()))
  const [currentUser, setCurrentUser] = useState(getStoredUser)
  const navigate = useNavigate()
  const { logout } = useApi()

  const handleAuthSuccess = (user, token) => {
    // Without a user object there is no role to enforce against, so signing in
    // would land on a dashboard with every manager route silently redirecting.
    // Fail loudly here instead of writing "undefined" into localStorage.
    if (!user || !token) {
      toast.error('Sign-in response was incomplete. Please try again.')
      return
    }

    saveSession(user, token)
    setCurrentUser(user)
    setIsLoggedIn(true)
    navigate(isSuperAdmin(user) ? '/superadmin' : '/dashboard')
  }

  const handleProfileUpdate = (updatedUser) => {
    setCurrentUser((prev) => {
      const merged = { ...prev, ...updatedUser, id: updatedUser._id || updatedUser.id || prev?.id }
      saveStoredUser(merged)
      return merged
    })
  }

  const handleSignupSuccess = (message, email, phone) => {
    navigate('/verify-2fa', { replace: true, state: { message, email, phone } })
  }

  const handleLogout = () => {
    // Best-effort — the local session is cleared and the user is sent to
    // sign-in regardless of whether this reaches the server (token already
    // expired, offline, etc.). It just means a leaked token would otherwise
    // go on being accepted as the account's active session a bit longer.
    logout().catch(() => {})
    clearSession()
    setCurrentUser(null)
    setIsLoggedIn(false)
    navigate('/')
    toast.success('Signed out successfully.')
  }

  const isManager = isManagerRole(currentUser)

  return (
    <Suspense fallback={<div className="route-loading"><LoadingState label="Loading page" rows={3} /></div>}><Routes>

      <Route path="/" element={<Login onLoginSuccess={handleAuthSuccess} onForgotPassword={() => navigate('/forgot-password')} />} />
      <Route path="/signup" element={<Signup onSignupSuccess={handleSignupSuccess} />} />
      <Route path="/verify-2fa" element={<Setup2FA />} />
      <Route path="/forgot-password" element={<ForgetPass onBack={() => navigate('/')} />} />
      <Route path="/reset-password" element={<ResetPass onBack={() => navigate('/')} />} />

      <Route
        path="/superadmin"
        element={
          !isLoggedIn ? (
            <Navigate to="/" replace />
          ) : isSuperAdmin(currentUser) ? (
            <SuperAdminLayout currentUser={currentUser} onLogout={handleLogout} />
          ) : (
            <Navigate to="/dashboard" replace />
          )
        }
      >
        <Route index element={<SuperAdminDashboard />} />
        <Route path="companies/:companyId" element={<SuperAdminCompanyDetail />} />
        <Route path="companies/:companyId/employees/:userId" element={<SuperAdminEmployeeDetail />} />
      </Route>

      <Route
        path="/dashboard"
        element={
          !isLoggedIn ? (
            <Navigate to="/" replace />
          ) : isSuperAdmin(currentUser) ? (
            <Navigate to="/superadmin" replace />
          ) : (
            <DashboardLayout currentUser={currentUser} onLogout={handleLogout} onProfileUpdate={handleProfileUpdate} />
          )
        }
      >
        <Route index element={<DashboardHome />} />

        <Route
          path="employees"
          element={
            <RequireManager currentUser={currentUser}>
              <EmployeeListPage />
            </RequireManager>
          }
        />
        <Route path="employees/:employeeId/*" element={<EmployeeDetails />} />

        <Route path="attendance" element={isManager ? <TeamAttendanceOverview /> : <CheckInOut currentUser={currentUser} />} />
        <Route
          path="attendance/mark"
          element={
            <RequireManager currentUser={currentUser}>
              <MarkAttendance />
            </RequireManager>
          }
        />
        <Route path="attendance/reports" element={<AttendanceReports currentUser={currentUser} />} />

        <Route path="leave" element={<LeaveList currentUser={currentUser} />} />
        <Route path="leave/apply" element={<ApplyLeave currentUser={currentUser} />} />

        <Route path="payroll" element={<SalaryHistory currentUser={currentUser} />} />
        <Route
          path="payroll/structure"
          element={
            <RequireManager currentUser={currentUser}>
              <SalaryStructure />
            </RequireManager>
          }
        />
        <Route
          path="payroll/generate"
          element={
            <RequireManager currentUser={currentUser}>
              <GenerateSalary />
            </RequireManager>
          }
        />

        <Route path="performance" element={<Goals currentUser={currentUser} />} />

        <Route path="reviews" element={<GoogleReviews />} />
        <Route
          path="asset-recovery"
          element={
            <RequireManager currentUser={currentUser}>
              <AssetRecoveryAdmin currentUser={currentUser} />
            </RequireManager>
          }
        />
        <Route path="my-asset-charges" element={<MyAssetCharges currentUser={currentUser} />} />
        <Route path="tasks" element={<TaskBoard currentUser={currentUser} />} />
        <Route path="messages/:conversationId?" element={canUseChat(currentUser)
          ? <ChatPage currentUser={currentUser} />
          : <Navigate to="/dashboard" replace />} />
        <Route path="notifications" element={<Notifications currentUser={currentUser} />} />
        <Route
          path="profile"
          element={<Profile currentUser={currentUser} onProfileUpdate={handleProfileUpdate} onLogout={handleLogout} />}
        />
        <Route path="settings" element={<Settings currentUser={currentUser} />} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes></Suspense>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <Toaster
        position="top-right"
        gutter={10}
        toastOptions={{
          duration: 2000,
          className: 'app-toast',
          success: {
            className: 'app-toast app-toast-success',
            iconTheme: { primary: '#4ade80', secondary: '#0a1221' },
          },
          error: {
            className: 'app-toast app-toast-error',
            iconTheme: { primary: '#f87171', secondary: '#0a1221' },
          },
        }}
      />
      <AppRoutes />
    </BrowserRouter>
  )
}
