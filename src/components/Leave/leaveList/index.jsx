import ServerPagination from '../../../utils/Pagination/ServerPagination'
import { LoadingRegion, TableLoadingRow } from '../../../utils/Loading/LoadingState'
import { useCallback, useEffect, useRef, useState } from 'react'
import { isManagerRole } from '../../../utils/roles'
import toast from 'react-hot-toast'
import Button from '../../../utils/Button/button'
import SectionTabs from '../../../utils/SectionTabs/sectionTabs'
import EmployeeSearchFilter from '../../../utils/EmployeeSearchFilter'
import useApi from '../../../hooks/useApi'
import LeaveDetails from '../leaveDetails'
import LeaveBalance from '../leaveBalance'
import TeamLeaveBalance from '../teamBalance'

import { LEAVE_STATUS, formatDateDisplay, getLeaveTabs, statusPillClass } from '../leaveFormConfig'

function LeaveList({ currentUser }) {
  const isManager = isManagerRole(currentUser)
  const { listLeaves, getMyLeaves, getMyLeaveBalance, approveLeave, rejectLeave, cancelLeave } = useApi()

  const requestId = useRef(0)
  const [employeeFilter, setEmployeeFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [leaves, setLeaves] = useState([])
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selectedLeave, setSelectedLeave] = useState(null)
  const [balance, setBalance] = useState(null)
  const [typeFilter, setTypeFilter] = useState('')
  // Approving, rejecting or cancelling a request changes how much leave is
  // left, so every balance view (this employee's cards and the team table)
  // needs to refetch after a decision — bumping this forces both.
  const [balanceVersion, setBalanceVersion] = useState(0)

  // Admin accounts carry no leave balance, so the panel is only fetched for
  // everyone else. A failure here just hides the panel; the list still loads.
  const isAdmin = currentUser?.role === 'Admin'
  useEffect(() => {
    if (isAdmin) return
    let active = true
    getMyLeaveBalance()
      .then((data) => { if (active) setBalance(data.balance || null) })
      .catch(() => { if (active) setBalance(null) })
    return () => { active = false }
  }, [isAdmin, getMyLeaveBalance, balanceVersion])

  const fetchLeaves = useCallback(async () => {
    const id = ++requestId.current
    setLoading(true)
    setError('')
    try {
      const data = isManager
        ? await listLeaves({ page, limit: pageSize, employeeId: employeeFilter || undefined, status: statusFilter || undefined, leaveType: typeFilter || undefined })
        : await getMyLeaves({ page, limit: pageSize, status: statusFilter || undefined, leaveType: typeFilter || undefined })
      if (id !== requestId.current) return
      setTotal(data.total || 0)
      if (page > (data.totalPages || 1)) { setPage(data.totalPages || 1); return }
      setLeaves(data.leaves || [])
    } catch (err) {
      if (id === requestId.current) setError(err.message)
    } finally {
      if (id === requestId.current) setLoading(false)
    }
  }, [isManager, employeeFilter, statusFilter, typeFilter, page, pageSize, listLeaves, getMyLeaves])

  useEffect(() => {
    fetchLeaves()
    return () => { requestId.current += 1 }
  }, [fetchLeaves, balanceVersion])

  const decide = async (leave, action, message) => {
    try {
      await action(leave._id)
      toast.success(message)
      setBalanceVersion((version) => version + 1)
      setSelectedLeave(null)
    } catch (err) {
      toast.error(err.message)
    }
  }

  // Clicking a balance card narrows the table to that leave type. The balance
  // only counts Approved leave, so the drilldown also switches to Approved —
  // otherwise a Pending or Rejected row of the same type sits next to the
  // Approved ones and the total no longer matches the card's "used" figure.
  const selectType = (type) => {
    setPage(1)
    setTypeFilter(type)
    setStatusFilter(type ? LEAVE_STATUS.APPROVED : '')
  }

  const visibleLeaves = leaves

  return (
    <div className="panel detail-panel">
      <SectionTabs tabs={getLeaveTabs(currentUser)} />

      <div className="panel-heading">
        <div>
          <p className="eyebrow">Leave</p>
          <h3>{isManager ? 'Leave Requests' : 'My Leave Requests'}</h3>
          <p className="form-hint">
            {isManager
              ? 'Review, approve and reject time-off requests across the team.'
              : 'Track your requests and see how much leave you have left.'}
          </p>
        </div>
        {isManager ? null : (
          <div className="action-row">
            <Button variant="secondary" to="/dashboard/leave/apply">
              Apply Leave
            </Button>
          </div>
        )}
      </div>

      <div className="row g-3">
        {isManager ? (
          <EmployeeSearchFilter
            id="leave-employee-filter"
            value={employeeFilter}
            onChange={(value) => { setPage(1); setEmployeeFilter(value) }}
          />
        ) : null}

        <div className="form-field filter-field">
          <label htmlFor="leave-status-filter">Filter by status</label>
          <select
            id="leave-status-filter"
            value={statusFilter}
            onChange={(event) => { setPage(1); setStatusFilter(event.target.value) }}
          >
            <option value="">All statuses</option>
            {Object.values(LEAVE_STATUS).map((status) => (
              <option key={status} value={status}>
                {status}
              </option>
            ))}
          </select>
        </div>
      </div>

      {error ? <div className="feedback-banner feedback-banner-error">{error}</div> : null}

      <LeaveBalance balance={balance} activeType={typeFilter} onSelect={selectType} />

      <div className="panel-heading">
        <div>
          <p className="eyebrow">{statusFilter || 'All statuses'}</p>
          <h4>
            {total} request{total === 1 ? '' : 's'}
            {typeFilter ? ` · ${typeFilter}` : ''}
          </h4>
        </div>
      </div>

      <LoadingRegion loading={loading && visibleLeaves.length > 0} label="Updating leave requests">
      <div className="table-responsive">
        <table className="table table-dark table-hover align-middle mb-0">
          <thead>
            <tr>
              {isManager ? <th>Employee</th> : null}
              <th>Leave Type</th>
              <th>Period</th>
              <th>Days</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading && visibleLeaves.length === 0 ? (
              <TableLoadingRow columns={isManager ? 6 : 5} label="Loading leave requests" />
            ) : visibleLeaves.length === 0 ? (
              <tr>
                <td colSpan={isManager ? 6 : 5}>No leave requests found.</td>
              </tr>
            ) : (
              visibleLeaves.map((leave) => (
                <tr key={leave._id}>
                  {isManager ? (
                    <td>
                      {leave.employeeName} <span className="text-muted">({leave.employeeId})</span>
                    </td>
                  ) : null}
                  <td>
                    {leave.leaveType}
                    {leave.isHalfDay ? <span className="pill pill-muted"> Half day</span> : null}
                  </td>
                  <td>
                    {formatDateDisplay(leave.startDate)} – {formatDateDisplay(leave.endDate)}
                  </td>
                  <td>{leave.days}</td>
                  <td>
                    <span className={`pill ${statusPillClass(leave.status)}`}>{leave.status}</span>
                  </td>
                  <td>
                    <div className="table-actions">
                      <Button variant="view" onClick={() => setSelectedLeave(leave)}>
                        View
                      </Button>
                      {isManager && leave.status === LEAVE_STATUS.PENDING ? (
                        <>
                          <Button variant="approve" onClick={() => decide(leave, approveLeave, 'Leave approved.')}>
                            Approve
                          </Button>
                          <Button variant="reject" onClick={() => decide(leave, rejectLeave, 'Leave rejected.')}>
                            Reject
                          </Button>
                        </>
                      ) : null}
                      {!isManager && leave.status === LEAVE_STATUS.PENDING ? (
                        <Button variant="warn" onClick={() => decide(leave, cancelLeave, 'Leave cancelled.')}>
                          Cancel
                        </Button>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
<ServerPagination page={page} pageSize={pageSize} total={total} onPageChange={setPage} onPageSizeChange={size => { setPageSize(size); setPage(1) }} label="leave requests" />
      </LoadingRegion>

      {isManager ? <TeamLeaveBalance refreshSignal={balanceVersion} /> : null}

      <LeaveDetails leave={selectedLeave} onClose={() => setSelectedLeave(null)} currentUser={currentUser} />
    </div>
  )
}

export default LeaveList
