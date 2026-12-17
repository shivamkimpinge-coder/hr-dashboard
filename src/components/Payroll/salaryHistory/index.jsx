import ServerPagination from '../../../utils/Pagination/ServerPagination'
import { LoadingRegion, TableLoadingRow } from '../../../utils/Loading/LoadingState'
import { useCallback, useEffect, useRef, useState } from 'react'
import { isManagerRole } from '../../../utils/roles'
import { useLocation, useNavigate } from 'react-router-dom'
import Button from '../../../utils/Button/button'
import SectionTabs from '../../../utils/SectionTabs/sectionTabs'
import EmployeeSearchFilter from '../../../utils/EmployeeSearchFilter'
import useApi from '../../../hooks/useApi'
import Payslip from '../payslip'

import { formatCurrency } from '../payrollFormConfig'

function SalaryHistory({ currentUser }) {
  const isManager = isManagerRole(currentUser)
  const navigate = useNavigate()
  const location = useLocation()
  const { listPayroll, getMyPayroll } = useApi()

  const requestId = useRef(0)
  const [employeeFilter, setEmployeeFilter] = useState('')
  const [payrolls, setPayrolls] = useState([])
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selectedPayroll, setSelectedPayroll] = useState(null)

  const fetchPayrolls = useCallback(async () => {
    const id = ++requestId.current
    setLoading(true)
    setError('')
    try {
      const params = { page, limit: pageSize }
      if (employeeFilter) params.employeeId = employeeFilter
      const data = isManager ? await listPayroll(params) : await getMyPayroll(params)
      if (id !== requestId.current) return
      setTotal(data.total || 0)
      if (page > (data.totalPages || 1)) { setPage(data.totalPages || 1); return }
      setPayrolls(data.payrolls || [])
    } catch (err) {
      if (id === requestId.current) setError(err.message)
    } finally {
      if (id === requestId.current) setLoading(false)
    }
  }, [isManager, employeeFilter, page, pageSize, listPayroll, getMyPayroll])

  useEffect(() => {
    fetchPayrolls()
    return () => { requestId.current += 1 }
  }, [fetchPayrolls])

  useEffect(() => {
    if (location.state?.payroll) {
      setSelectedPayroll(location.state.payroll)
      navigate(location.pathname, { replace: true, state: null })
    }
  }, [location.state, location.pathname, navigate])

  return (
    <div className="panel detail-panel">
      <SectionTabs
        tabs={[
          { label: 'My Payslips', to: '/dashboard/payroll', end: true },
          isManager && { label: 'Salary Structure', to: '/dashboard/payroll/structure' },
          isManager && { label: 'Generate Salary', to: '/dashboard/payroll/generate' },
        ]}
      />

      <div className="panel-heading">
        <div>
          <p className="eyebrow">Payroll</p>
          <h3>{isManager ? 'Salary History' : 'My Salary Slips'}</h3>
        </div>
      </div>

      {isManager ? (
        <EmployeeSearchFilter
          id="history-employee-filter"
          value={employeeFilter}
          onChange={(value) => { setPage(1); setEmployeeFilter(value) }}
        />
      ) : null}

      {error ? <div className="feedback-banner feedback-banner-error">{error}</div> : null}

      <LoadingRegion loading={loading && payrolls.length > 0} label="Updating salary history">
      <div className="table-responsive">
        <table className="table table-dark table-hover align-middle mb-0">
          <thead>
            <tr>
              <th>Payslip No</th>
              {isManager ? <th>Employee</th> : null}
              <th>Period</th>
              <th>Net Salary</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading && payrolls.length === 0 ? (
              <TableLoadingRow columns={isManager ? 6 : 5} label="Loading salary history" />
            ) : payrolls.length === 0 ? (
              <tr>
                <td colSpan={isManager ? 6 : 5}>No payroll records found.</td>
              </tr>
            ) : (
              payrolls.map((payroll) => (
                <tr key={payroll._id}>
                  <td>{payroll.payslipNo}</td>
                  {isManager ? (
                    <td>
                      {payroll.employeeName} <span className="text-muted">({payroll.employeeId})</span>
                    </td>
                  ) : null}
                  <td>
                    {payroll.month} {payroll.year}
                  </td>
                  <td>{formatCurrency(payroll.netSalary)}</td>
                  <td>
                    <span className={`pill ${payroll.status === 'Paid' ? 'pill-success' : 'pill-muted'}`}>
                      {payroll.status}
                    </span>
                  </td>
                  <td>
                    <div className="table-actions">
                      <Button variant="view" onClick={() => setSelectedPayroll(payroll)}>
                        View Payslip
                      </Button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
<ServerPagination page={page} pageSize={pageSize} total={total} onPageChange={setPage} onPageSizeChange={size => { setPageSize(size); setPage(1) }} label="payslips" />
      </LoadingRegion>

      <Payslip payroll={selectedPayroll} onClose={() => setSelectedPayroll(null)} />
    </div>
  )
}

export default SalaryHistory
