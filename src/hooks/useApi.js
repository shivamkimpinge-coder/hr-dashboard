import { useCallback, useRef, useState } from 'react'

// ============================================================
// CONFIGURATION
// ============================================================

const defaultApiUrl = () => {
  if (!import.meta.env.DEV) return '/api'
  const url = new URL('/api', window.location.origin)
  url.port = '4000'
  return url.href
}
export const API_BASE_URL = (import.meta.env.VITE_API_URL || defaultApiUrl()).replace(/\/$/, '')

const AUTH_TOKEN_KEY = 'Token'
const CURRENT_USER_KEY = 'hrCurrentUser'
const SESSION_ENDED_KEY = 'hrSessionEndedMessage'
const IMPERSONATOR_SESSION_KEY = 'hrImpersonatorSession'

// ============================================================
// SESSION / TOKEN FUNCTIONS
// ============================================================

// Get JWT token from localStorage
export const getToken = () => {
  return localStorage.getItem(AUTH_TOKEN_KEY)
}

// Save JWT token
export const setToken = (token) => {
  if (token) {
    localStorage.setItem(AUTH_TOKEN_KEY, token)
  }
}

// Remove JWT token
export const clearToken = () => {
  localStorage.removeItem(AUTH_TOKEN_KEY)
}

// Remove complete login session
export const clearSession = () => {
  localStorage.removeItem(AUTH_TOKEN_KEY)
  localStorage.removeItem(CURRENT_USER_KEY)
  // A stale impersonation stash must never survive a normal logout — left
  // behind, it would hand the SuperAdmin's session to whoever next logs
  // into this browser (or just reopens the dashboard) and clicks "Return to
  // Super Admin".
  localStorage.removeItem(IMPERSONATOR_SESSION_KEY)
}

// Save user + token after successful login
export const saveSession = (user, token) => {
  setToken(token)

  localStorage.setItem(
    CURRENT_USER_KEY,
    JSON.stringify(user)
  )
}

// Save only user information
export const saveStoredUser = (user) => {
  localStorage.setItem(
    CURRENT_USER_KEY,
    JSON.stringify(user)
  )
}

// Get currently stored user
export const getStoredUser = () => {
  // User without token is not considered logged in
  if (!getToken()) {
    localStorage.removeItem(CURRENT_USER_KEY)
    return null
  }

  try {
    return JSON.parse(
      localStorage.getItem(CURRENT_USER_KEY) || 'null'
    )
  } catch {
    localStorage.removeItem(CURRENT_USER_KEY)
    return null
  }
}

// ============================================================
// SESSION EXPIRED / DEACTIVATED ACCOUNT
// ============================================================

export const handleDeadSession = (status, data) => {
  // 401 = unauthorised
  // 403 + status = account was rejected/deactivated/etc.
  const accountRejected =
    status === 403 && Boolean(data?.status)

  if (status !== 401 && !accountRejected) {
    return
  }

  if (!getToken()) {
    return
  }

  clearSession()

  try {
    localStorage.setItem(
      SESSION_ENDED_KEY,
      data?.message ||
        'Your session has ended. Please sign in again.'
    )
  } catch {
    // Storage failure should not stop logout
  }

  // Send user to login page
  if (window.location.pathname !== '/') {
    window.location.replace('/')
  }
}

// Get session-ended message
export const takeSessionEndedMessage = () => {
  try {
    const message =
      localStorage.getItem(SESSION_ENDED_KEY)

    if (message) {
      localStorage.removeItem(SESSION_ENDED_KEY)
    }

    return message
  } catch {
    return null
  }
}

// ============================================================
// QUERY BUILDER
// ============================================================

const buildQuery = (params = {}) => {
  const query = new URLSearchParams()

  Object.entries(params).forEach(([key, value]) => {
    if (
      value !== undefined &&
      value !== null &&
      value !== ''
    ) {
      query.set(key, value)
    }
  })

  return query.toString()
}

// ============================================================
// MAIN REQUEST FUNCTION
// ============================================================

async function request(
  path,
  {
    method = 'GET',
    body,
    signal,
  } = {}
) {
  const headers = {
    'Content-Type': 'application/json',
  }

  // Add JWT token if user is logged in
  const token = getToken()

  if (token) {
    headers.Authorization = `Bearer ${token}`
  }

  let response

  try {
    response = await fetch(
      `${API_BASE_URL}${path}`,
      {
        method,
        headers,
        signal,
        body:
          body !== undefined
            ? JSON.stringify(body)
            : undefined,
      }
    )
  } catch (error) {
    if (error.name === 'AbortError') throw error
    throw new Error(
      'Unable to reach the server. Please make sure the backend is running.'
    )
  }

  // Convert response to JSON
  const data = await response
    .json()
    .catch(() => ({}))

  // Handle errors
  if (!response.ok) {
    if (token === getToken()) handleDeadSession(response.status, data)

    const error = new Error(
      data.message ||
        'Something went wrong. Please try again.'
    )

    error.status = response.status

    throw error
  }

  return data
}

async function requestAllPages(path, params, key) {
  const first = await request(`${path}?${buildQuery({ ...params, page: 1, limit: 200 })}`)
  const items = [...(first[key] || [])]
  for (let page = 2; page <= first.totalPages; page += 1) {
    const result = await request(`${path}?${buildQuery({ ...params, page, limit: 200 })}`)
    items.push(...(result[key] || []))
  }
  const unique = [...new Map(items.map(item => [item._id || item.id, item])).values()]
  return { ...first, [key]: unique }
}

// ============================================================
// FILE UPLOAD REQUEST
// ============================================================

async function requestWithFile(
  path,
  formData,
  method = 'PUT',
  signal
) {
  const headers = {}

  const token = getToken()

  if (token) {
    headers.Authorization = `Bearer ${token}`
  }

  let response

  try {
    response = await fetch(
      `${API_BASE_URL}${path}`,
      {
        method,
        headers,
        body: formData,
        signal,
      }
    )
  } catch (error) {
    if (error.name === 'AbortError') throw error
    throw new Error(
      'Unable to reach the server. Please make sure the backend is running.'
    )
  }

  const data = await response
    .json()
    .catch(() => ({}))

  if (!response.ok) {
    if (token === getToken()) handleDeadSession(response.status, data)

    const error = new Error(
      data.message ||
        'Something went wrong. Please try again.'
    )

    error.status = response.status

    throw error
  }

  return data
}

// ============================================================
// FILE DOWNLOAD REQUEST (authenticated; saves the response as a file)
// ============================================================

async function requestFile(path, signal) {
  const token = getToken()
  let response

  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      signal,
    })
  } catch (error) {
    if (error.name === 'AbortError') throw error
    throw new Error('Unable to reach the server. Please make sure the backend is running.')
  }

  if (!response.ok) {
    const data = await response.json().catch(() => ({}))
    if (token === getToken()) handleDeadSession(response.status, data)
    const error = new Error(data.message || 'Download failed. Please try again.')
    error.status = response.status
    throw error
  }

  return response
}

async function downloadFile(path, fallbackName) {
  const response = await requestFile(path)
  const disposition = response.headers.get('content-disposition') || ''
  const match = /filename="?([^";]+)"?/i.exec(disposition)
  const url = URL.createObjectURL(await response.blob())
  const link = Object.assign(document.createElement('a'), { href: url, download: match?.[1] || fallbackName })
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

// ============================================================
// PROFILE IMAGE URL
// ============================================================

export const getProfileImageUrl = (
  filename
) => {
  if (!filename) {
    return null
  }

  return `${API_BASE_URL.replace(
    /\/api\/?$/,
    ''
  )}/uploads/${filename}`
}

const chatBlob = async (path, signal) => (await requestFile(`/chat${path}`, signal)).blob()
const downloadChatFile = (path, name) => downloadFile(`/chat${path}`, name)

const chatRequest = (path, { query, ...options } = {}) => {
  const suffix = buildQuery(query)
  const url = `/chat${path}${suffix ? `?${suffix}` : ''}`
  if (options.body instanceof FormData) return requestWithFile(url, options.body, options.method, options.signal)
  return request(url, options)
}

// ============================================================
// CUSTOM HOOK
// ============================================================

export default function useApi() {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const pendingCount = useRef(0)
  const latestCall = useRef(0)

  // ----------------------------------------------------------
  // COMMON API RUNNER
  // ----------------------------------------------------------

  const run = useCallback(
    async (apiCall) => {
      const callId = ++latestCall.current
      pendingCount.current += 1
      setLoading(true)
      setError('')

      try {
        return await apiCall()
      } catch (err) {
        if (callId === latestCall.current) {
          setError(err.message || 'Something went wrong. Please try again.')
        }

        throw err
      } finally {
        pendingCount.current -= 1
        setLoading(pendingCount.current > 0)
      }
    },
    []
  )

  // ==========================================================
  // AUTH
  // ==========================================================

  const register = useCallback(
    (payload) =>
      run(() =>
        request('/auth/register', {
          method: 'POST',
          body: payload,
        })
      ),
    [run]
  )

  const completeSignupVerification = useCallback(
    (payload) =>
      run(() =>
        request('/auth/complete-signup-verification', {
          method: 'POST',
          body: payload,
        })
      ),
    [run]
  )

  const login = useCallback(
    (payload) =>
      run(() =>
        request('/auth/login', {
          method: 'POST',
          body: payload,
        })
      ),
    [run]
  )

  const forgotPassword = useCallback(
    (payload) =>
      run(() =>
        request('/auth/forgot', {
          method: 'POST',
          body: payload,
        })
      ),
    [run]
  )

  const resetPassword = useCallback(
    (token, payload) =>
      run(() =>
        request(`/auth/reset/${token}`, {
          method: 'POST',
          body: payload,
        })
      ),
    [run]
  )

  const sendOtp = useCallback(
    (payload) =>
      run(() =>
        request('/otp/send', {
          method: 'POST',
          body: payload,
        })
      ),
    [run]
  )

  const verifyOtp = useCallback(
    (payload) =>
      run(() =>
        request('/otp/verify', {
          method: 'POST',
          body: payload,
        })
      ),
    [run]
  )

  const getCurrentUser = useCallback(
    () =>
      run(() =>
        request('/auth/me')
      ),
    [run]
  )

  // Best-effort: clears the account's active session server-side so this
  // token can't go on being accepted as "the" active session if it leaked.
  // Local logout (clearSession) always proceeds regardless of this call's
  // outcome — see App.jsx's handleLogout.
  const logout = useCallback(
    () =>
      run(() =>
        request('/auth/logout', { method: 'POST' })
      ),
    [run]
  )

  // ==========================================================
  // EMPLOYEES
  // ==========================================================

  const listEmployees = useCallback(
    (params = {}) => {
      if (params.allPages) {
        const { allPages: _allPages, ...filters } = params
        return run(() => requestAllPages('/employees', filters, 'employees'))
      }
      const query = buildQuery(params)

      return run(() =>
        request(
          `/employees${
            query ? `?${query}` : ''
          }`
        )
      )
    },
    [run]
  )

  const getEmployeeDirectory =
    useCallback(
      () =>
        run(() =>
          request(
            '/employees/directory'
          )
        ),
      [run]
    )

  const getEmployeeStats = useCallback(
    () =>
      run(() =>
        request('/employees/stats')
      ),
    [run]
  )

  const getEmployee = useCallback(
    (id) =>
      run(() =>
        request(`/employees/${id}`)
      ),
    [run]
  )

  const createEmployee = useCallback(
    (payload) =>
      run(() =>
        request('/employees', {
          method: 'POST',
          body: payload,
        })
      ),
    [run]
  )

  const updateEmployee = useCallback(
    (id, payload) =>
      run(() =>
        request(`/employees/${id}`, {
          method: 'PUT',
          body: payload,
        })
      ),
    [run]
  )

  const deleteEmployee = useCallback(
    (id) =>
      run(() =>
        request(`/employees/${id}`, {
          method: 'DELETE',
        })
      ),
    [run]
  )

  // ==========================================================
  // COMPANY
  // ==========================================================

  const getMyCompany = useCallback(
    () =>
      run(() =>
        request('/company/me')
      ),
    [run]
  )

  // ==========================================================
  // SUPER ADMIN
  // ==========================================================

  const getPlatformStats = useCallback(
    () =>
      run(() =>
        request('/superadmin/stats')
      ),
    [run]
  )

  const listCompanies = useCallback(
    () =>
      run(() =>
        request('/superadmin/companies')
      ),
    [run]
  )

  const createCompany = useCallback(
    (payload) =>
      run(() =>
        request('/superadmin/companies', {
          method: 'POST',
          body: payload,
        })
      ),
    [run]
  )


const getCompanyDetail = useCallback(
  (companyId) =>
    run(() =>
      request(
        `/superadmin/companies/${companyId}/getCompanyDetail`
      )
    ),
  [run]
)


  // const getCompanyDetail = useCallback(
  //   (companyId) =>
  //     run(() =>
       
  //       request(`/superadmin/companies/${companyId}`)
  //     ),
  //   [run]
  // )
//////////
// const getCompanyDetail = useCallback(
//   (companyId) =>
//     run(() => {
//       console.log('[API] getCompanyDetail')

//       return request(`/superadmin/companies/${companyId}`)
//     }),
//   [run]
// )
  const updateCompany = useCallback(
    (companyId, payload) =>
      run(() =>
        request(`/superadmin/companies/${companyId}`, {
          method: 'PATCH',
          body: payload,
        })
      ),
    [run]
  )

  const deleteCompany = useCallback(
    (companyId, confirmName) =>
      run(() =>
        request(`/superadmin/companies/${companyId}`, {
          method: 'DELETE',
          body: { confirmName },
        })
      ),
    [run]
  )

  const assignAdmin = useCallback(
    (companyId, payload) =>
      run(() =>
        request(`/superadmin/companies/${companyId}/admins`, {
          method: 'POST',
          body: payload,
        })
      ),
    [run]
  )

  const impersonateAdmin = useCallback(
    (userId, reason) =>
      run(() =>
        request(`/superadmin/users/${userId}/impersonate`, {
          method: 'POST',
          body: { reason },
        })
      ),
    [run]
  )

  const endImpersonation = useCallback(
    (logId) =>
      run(() =>
        request(`/superadmin/impersonation/${logId}/end`, {
          method: 'POST',
        })
      ),
    [run]
  )

  // ==========================================================
  // PROFILE
  // ==========================================================

  const getProfile = useCallback(
    () =>
      run(() =>
        request('/profile')
      ),
    [run]
  )

  const updateProfile = useCallback(
    (payload) =>
      run(() =>
        request('/profile', {
          method: 'PUT',
          body: payload,
        })
      ),
    [run]
  )

  const changePassword = useCallback(
    (payload) =>
      run(() =>
        request('/profile/password', {
          method: 'PUT',
          body: payload,
        })
      ),
    [run]
  )

  const uploadProfileImage =
    useCallback(
      (file) => {
        const formData = new FormData()

        formData.append(
          'profileImage',
          file
        )

        return run(() =>
          requestWithFile(
            '/profile/image',
            formData
          )
        )
      },
      [run]
    )

  // ==========================================================
  // PAYROLL
  // ==========================================================

  const listPayroll = useCallback(
    (params = {}) => {
      if (params.allPages) {
        const { allPages: _allPages, ...filters } = params
        return run(() => requestAllPages('/payroll', filters, 'payrolls'))
      }
      const query = buildQuery(params)

      return run(() =>
        request(
          `/payroll${
            query ? `?${query}` : ''
          }`
        )
      )
    },
    [run]
  )

  const getMyPayroll = useCallback(
    (params = {}) =>
      run(() =>
        request(`/payroll/my?${new URLSearchParams(Object.entries(params).filter(([, value]) => value !== undefined && value !== '')).toString()}`)
      ),
    [run]
  )

  const getSalaryStructure =
    useCallback(
      (employeeId) =>
        run(() =>
          request(
            `/payroll/structure/${employeeId}`
          )
        ),
      [run]
    )

  const saveSalaryStructure =
    useCallback(
      (employeeId, payload) =>
        run(() =>
          request(
            `/payroll/structure/${employeeId}`,
            {
              method: 'PUT',
              body: payload,
            }
          )
        ),
      [run]
    )

  const generateSalary = useCallback(
    (payload) =>
      run(() =>
        request('/payroll/generate', {
          method: 'POST',
          body: payload,
        })
      ),
    [run]
  )

  const getPayslip = useCallback(
    (id) =>
      run(() =>
        request(`/payroll/${id}`)
      ),
    [run]
  )

  // ==========================================================
  // LEAVES
  // ==========================================================

  const applyLeave = useCallback(
    (payload) =>
      run(() =>
        request('/leaves', {
          method: 'POST',
          body: payload,
        })
      ),
    [run]
  )

  const listLeaves = useCallback(
    (params = {}) => {
      if (params.allPages) {
        const { allPages: _allPages, ...filters } = params
        return run(() => requestAllPages('/leaves', filters, 'leaves'))
      }
      const query = buildQuery(params)

      return run(() =>
        request(
          `/leaves${
            query ? `?${query}` : ''
          }`
        )
      )
    },
    [run]
  )

  const getMyLeaves = useCallback(
    (params = {}) =>
      run(() =>
        request(`/leaves/my?${new URLSearchParams(Object.entries(params).filter(([, value]) => value !== undefined && value !== '')).toString()}`)
      ),
    [run]
  )

  const getMyLeaveBalance = useCallback(
    () =>
      run(() =>
        request('/leaves/my/balance')
      ),
    [run]
  )

  const getAllLeaveBalances = useCallback(
    () =>
      run(() =>
        request('/leaves/balance')
      ),
    [run]
  )

  const getEmployeeLeaveBalance = useCallback(
    (employeeId) =>
      run(() =>
        request(`/leaves/balance/${employeeId}`)
      ),
    [run]
  )

  const getLeaveById = useCallback(
    (id) =>
      run(() =>
        request(`/leaves/${id}`)
      ),
    [run]
  )

  const approveLeave = useCallback(
    (id) =>
      run(() =>
        request(
          `/leaves/${id}/approve`,
          {
            method: 'PATCH',
          }
        )
      ),
    [run]
  )

  const rejectLeave = useCallback(
    (id) =>
      run(() =>
        request(
          `/leaves/${id}/reject`,
          {
            method: 'PATCH',
          }
        )
      ),
    [run]
  )

  const cancelLeave = useCallback(
    (id) =>
      run(() =>
        request(
          `/leaves/${id}/cancel`,
          {
            method: 'PATCH',
          }
        )
      ),
    [run]
  )

  // ==========================================================
  // ATTENDANCE
  // ==========================================================

  const checkInAttendance =
    useCallback(
      () =>
        run(() =>
          request(
            '/attendance/check-in',
            {
              method: 'POST',
            }
          )
        ),
      [run]
    )

  const checkOutAttendance =
    useCallback(
      () =>
        run(() =>
          request(
            '/attendance/check-out',
            {
              method: 'POST',
            }
          )
        ),
      [run]
    )

  const getMyAttendance =
    useCallback(
      (params = {}) => {
        const query = buildQuery(params)

        return run(() =>
          request(
            `/attendance/my${
              query ? `?${query}` : ''
            }`
          )
        )
      },
      [run]
    )

  const listAttendance =
    useCallback(
      (params = {}) => {
        const query = buildQuery(params)

        return run(() =>
          request(
            `/attendance${
              query ? `?${query}` : ''
            }`
          )
        )
      },
      [run]
    )

  const markAttendance =
    useCallback(
      (payload) =>
        run(() =>
          request('/attendance/mark', {
            method: 'POST',
            body: payload,
          })
        ),
      [run]
    )

  // ==========================================================
  // ATTENDANCE CORRECTIONS
  // ==========================================================

  const requestAttendanceCorrection = useCallback(
    (payload) =>
      run(() =>
        request('/attendance-corrections', {
          method: 'POST',
          body: payload,
        })
      ),
    [run]
  )

  const listAttendanceCorrections = useCallback(
    (params = {}) => {
      const query = buildQuery(params)
      return run(() => request(`/attendance-corrections${query ? `?${query}` : ''}`))
    },
    [run]
  )

  const getMyAttendanceCorrections = useCallback(
    () => run(() => request('/attendance-corrections/my')),
    [run]
  )

  const approveAttendanceCorrection = useCallback(
    (id) => run(() => request(`/attendance-corrections/${id}/approve`, { method: 'PATCH' })),
    [run]
  )

  const rejectAttendanceCorrection = useCallback(
    (id) => run(() => request(`/attendance-corrections/${id}/reject`, { method: 'PATCH' })),
    [run]
  )

  const cancelAttendanceCorrection = useCallback(
    (id) => run(() => request(`/attendance-corrections/${id}/cancel`, { method: 'PATCH' })),
    [run]
  )

  // ==========================================================
  // TASKS
  // ==========================================================

  const listTasks = useCallback(
    (params = {}) => {
      if (params.allPages) {
        const { allPages: _allPages, ...filters } = params
        return run(() => requestAllPages('/tasks', filters, 'tasks'))
      }
      const query = buildQuery(params)

      return run(() =>
        request(
          `/tasks${
            query ? `?${query}` : ''
          }`
        )
      )
    },
    [run]
  )

  const getMyTasks = useCallback(
    (params = {}) =>
      run(() =>
        request(`/tasks/my?${buildQuery(params)}`)
      ),
    [run]
  )

  const createTask = useCallback(
    (payload) =>
      run(() =>
        request('/tasks', {
          method: 'POST',
          body: payload,
        })
      ),
    [run]
  )

  const updateTask = useCallback(
    (id, payload) =>
      run(() =>
        request(`/tasks/${id}`, {
          method: 'PUT',
          body: payload,
        })
      ),
    [run]
  )

  const deleteTask = useCallback(
    (id) =>
      run(() =>
        request(`/tasks/${id}`, {
          method: 'DELETE',
        })
      ),
    [run]
  )

  const addTaskComment = useCallback(
    (id, payload) =>
      run(() =>
        request(
          `/tasks/${id}/comments`,
          {
            method: 'POST',
            body: payload,
          }
        )
      ),
    [run]
  )

  // ==========================================================
  // GOALS
  // ==========================================================

  const listGoals = useCallback(
    (params = {}) => {
      if (params.allPages) {
        const { allPages: _allPages, ...filters } = params
        return run(() => requestAllPages('/goals', filters, 'goals'))
      }
      const query = buildQuery(params)

      return run(() =>
        request(
          `/goals${
            query ? `?${query}` : ''
          }`
        )
      )
    },
    [run]
  )

  const getMyGoals = useCallback(
    (params = {}) =>
      run(() =>
        request(`/goals/my?${buildQuery(params)}`)
      ),
    [run]
  )

  const createGoal = useCallback(
    (payload) =>
      run(() =>
        request('/goals', {
          method: 'POST',
          body: payload,
        })
      ),
    [run]
  )

  const updateGoal = useCallback(
    (id, payload) =>
      run(() =>
        request(`/goals/${id}`, {
          method: 'PUT',
          body: payload,
        })
      ),
    [run]
  )

  const deleteGoal = useCallback(
    (id) =>
      run(() =>
        request(`/goals/${id}`, {
          method: 'DELETE',
        })
      ),
    [run]
  )

  // ==========================================================
  // ASSET DAMAGE & RECOVERY
  // ==========================================================

  const listAssetRecoveries = useCallback(
    (params = {}) => {
      if (params.allPages) {
        const { allPages: _allPages, ...filters } = params
        return run(() => requestAllPages('/asset-recovery', filters, 'recoveries'))
      }
      const query = buildQuery(params)
      return run(() => request(`/asset-recovery${query ? `?${query}` : ''}`))
    },
    [run]
  )
  const getAssetSummary = useCallback(() => run(() => request('/asset-recovery/summary')), [run])
  const listAssetTransactions = useCallback(
    (params = {}) => {
      const query = buildQuery(params)
      return run(() => request(`/asset-recovery/transactions${query ? `?${query}` : ''}`))
    },
    [run]
  )
  const createAssetRecovery = useCallback(
    (payload) => run(() => request('/asset-recovery', { method: 'POST', body: payload })),
    [run]
  )
  const updateAssetRecovery = useCallback(
    (id, payload) => run(() => request(`/asset-recovery/${id}`, { method: 'PUT', body: payload })),
    [run]
  )
  const approveAssetRecovery = useCallback(
    (id, note) => run(() => request(`/asset-recovery/${id}/approve`, { method: 'PATCH', body: { note } })),
    [run]
  )
  const rejectAssetRecovery = useCallback(
    (id, note) => run(() => request(`/asset-recovery/${id}/reject`, { method: 'PATCH', body: { note } })),
    [run]
  )
  const resolveAssetDispute = useCallback(
    (id, outcome, note) => run(() => request(`/asset-recovery/${id}/dispute/resolve`, { method: 'PATCH', body: { outcome, note } })),
    [run]
  )
  const refundAssetRecovery = useCallback(
    (id) => run(() => request(`/asset-recovery/${id}/refund`, { method: 'POST' })),
    [run]
  )
  const uploadAssetEvidence = useCallback(
    (id, files) =>
      run(() => {
        const formData = new FormData()
        files.forEach((file) => formData.append('files', file))
        return requestWithFile(`/asset-recovery/${id}/evidence`, formData, 'POST')
      }),
    [run]
  )
  const downloadAssetEvidence = useCallback(
    (id, fileId, name) => run(() => downloadFile(`/asset-recovery/${id}/evidence/${fileId}`, name || 'evidence')),
    [run]
  )
  const listMyAssetRecoveries = useCallback((params = {}) => run(() => request(`/asset-recovery/my?${new URLSearchParams(params).toString()}`)), [run])
  const listMyAssetTransactions = useCallback((params = {}) => run(() => request(`/asset-recovery/my/transactions?${new URLSearchParams(params).toString()}`)), [run])
  const getMyAssetRecovery = useCallback((id) => run(() => request(`/asset-recovery/${id}`)), [run])
  const raiseAssetDispute = useCallback(
    (id, reason) => run(() => request(`/asset-recovery/${id}/dispute`, { method: 'POST', body: { reason } })),
    [run]
  )
  const startAssetCheckout = useCallback(
    (id) => run(() => request(`/asset-recovery/${id}/checkout`, { method: 'POST' })),
    [run]
  )
  // After returning from Stripe: the backend asks Stripe whether the session was paid.
  const verifyAssetCheckout = useCallback(
    (id) => run(() => request(`/asset-recovery/${id}/checkout/verify`, { method: 'POST' })),
    [run]
  )
  const downloadAssetReceipt = useCallback(
    (id) => run(() => downloadFile(`/asset-recovery/${id}/receipt`, 'receipt.html')),
    [run]
  )

  // ==========================================================
  // NOTIFICATIONS
  // ==========================================================

  const listNotifications =
    useCallback(
      (params = {}) => {
        const query = buildQuery(params)

        return run(() =>
          request(
            `/notifications${
              query ? `?${query}` : ''
            }`
          )
        )
      },
      [run]
    )

  const markNotificationRead =
    useCallback(
      (id) =>
        run(() =>
          request(
            `/notifications/${id}/read`,
            {
              method: 'PATCH',
            }
          )
        ),
      [run]
    )

  const markAllNotificationsRead =
    useCallback(
      () =>
        run(() =>
          request(
            '/notifications/read-all',
            {
              method: 'PATCH',
            }
          )
        ),
      [run]
    )

  const sendNotification =
    useCallback(
      (payload) =>
        run(() =>
          request('/notifications', {
            method: 'POST',
            body: payload,
          })
        ),
      [run]
    )

  const deleteNotification =
    useCallback(
      (id) =>
        run(() =>
          request(
            `/notifications/${id}`,
            {
              method: 'DELETE',
            }
          )
        ),
      [run]
    )

  // ==========================================================
  // RETURN ALL FUNCTIONS
  // ==========================================================

  return {
    chatRequest,
    chatBlob,
    downloadChatFile,
    // State
    loading,
    error,
    setError,

    // Auth
    register,
    completeSignupVerification,
    login,
    forgotPassword,
    resetPassword,
    getCurrentUser,
    sendOtp,
    verifyOtp,
    logout,

    // Employees
    listEmployees,
    getEmployeeDirectory,
    getEmployeeStats,
    getEmployee,
    createEmployee,
    updateEmployee,
    deleteEmployee,

    // Company
    getMyCompany,

    // Super Admin
    getPlatformStats,
    listCompanies,
    createCompany,
    getCompanyDetail,
    updateCompany,
    deleteCompany,
    assignAdmin,
    impersonateAdmin,
    endImpersonation,

    // Profile
    getProfile,
    updateProfile,
    uploadProfileImage,
    changePassword,

    // Payroll
    listPayroll,
    getMyPayroll,
    getSalaryStructure,
    saveSalaryStructure,
    generateSalary,
    getPayslip,

    // Leaves
    applyLeave,
    listLeaves,
    getMyLeaves,
    getMyLeaveBalance,
    getAllLeaveBalances,
    getEmployeeLeaveBalance,
    getLeaveById,
    approveLeave,
    rejectLeave,
    cancelLeave,

    // Attendance
    checkInAttendance,
    checkOutAttendance,
    getMyAttendance,
    listAttendance,
    markAttendance,
    requestAttendanceCorrection,
    listAttendanceCorrections,
    getMyAttendanceCorrections,
    approveAttendanceCorrection,
    rejectAttendanceCorrection,
    cancelAttendanceCorrection,

    // Tasks
    listTasks,
    getMyTasks,
    createTask,
    updateTask,
    deleteTask,
    addTaskComment,

    // Goals
    listGoals,
    getMyGoals,
    createGoal,
    updateGoal,
    deleteGoal,

    // Asset recovery
    listAssetRecoveries,
    getAssetSummary,
    listAssetTransactions,
    createAssetRecovery,
    updateAssetRecovery,
    approveAssetRecovery,
    rejectAssetRecovery,
    resolveAssetDispute,
    refundAssetRecovery,
    uploadAssetEvidence,
    downloadAssetEvidence,
    listMyAssetRecoveries,
    listMyAssetTransactions,
    getMyAssetRecovery,
    raiseAssetDispute,
    startAssetCheckout,
    verifyAssetCheckout,
    downloadAssetReceipt,

    // Notifications
    listNotifications,
    markNotificationRead,
    markAllNotificationsRead,
    sendNotification,
    deleteNotification,
  }
}
