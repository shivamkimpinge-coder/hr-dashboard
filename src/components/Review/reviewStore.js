// Constants and helpers for the Reviews feature. Data comes from the
// backend (/api/reviews) via useApi; nothing is stored in the browser.

export const KIND = { EMPLOYEE: 'employee', COMPANY: 'company' }

export const EMPLOYEE_CATEGORIES = [
  { key: 'quality', label: 'Quality of work' },
  { key: 'teamwork', label: 'Teamwork' },
  { key: 'communication', label: 'Communication' },
  { key: 'punctuality', label: 'Punctuality' },
  { key: 'initiative', label: 'Initiative' },
]

export const COMPANY_CATEGORIES = [
  { key: 'culture', label: 'Culture & values' },
  { key: 'management', label: 'Management' },
  { key: 'growth', label: 'Career growth' },
  { key: 'compensation', label: 'Pay & benefits' },
  { key: 'workLife', label: 'Work-life balance' },
]

export const categoriesFor = (kind) => (kind === KIND.EMPLOYEE ? EMPLOYEE_CATEGORIES : COMPANY_CATEGORIES)

// Who may write what, and which tabs each role sees.
export const canReviewEmployees = (role) => role === 'Admin' || role === 'HR'
export const canReviewCompany = (role) => role === 'HR' || role === 'Employee'

export const average = (list, pick = (r) => r.rating) =>
  list.length ? list.reduce((sum, r) => sum + Number(pick(r) || 0), 0) / list.length : 0

export const ratingLabel = (value) => ['', 'Poor', 'Needs work', 'Good', 'Great', 'Outstanding'][Math.round(value)] || ''

export const formatDate = (value) =>
  value ? new Date(value).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '—'

export const initials = (name = '') => {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (!parts.length) return '?'
  return (parts.length === 1 ? parts[0].slice(0, 2) : parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

// Hides the reviewer's name on anonymous reviews unless it is your own.
export const displayName = (review, me) =>
  review.anonymous && review.reviewerEmail !== me?.email ? 'Anonymous' : review.reviewerName
