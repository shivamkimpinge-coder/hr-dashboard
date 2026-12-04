import { useCallback, useEffect, useMemo, useState } from 'react'
import { Doughnut } from 'react-chartjs-2'
import useApi from '../../../hooks/useApi'
import { CHART_COLORS, baseChartOptions, registerCharts } from '../../../utils/chartTheme'
import { GOAL_STATUSES } from '../../../utils/Performance/performanceStore'

registerCharts()

function PerformanceTab({ employeeId }) {
  const { listGoals } = useApi()

  const [goals, setGoals] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const refresh = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const goalData = await listGoals({ employeeId })
      setGoals(goalData.goals || [])
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [listGoals, employeeId])

  useEffect(() => {
    refresh()
  }, [refresh])

  const goalCounts = useMemo(
    () => GOAL_STATUSES.map((status) => goals.filter((g) => g.status === status).length),
    [goals]
  )

  const goalDoughnutData = {
    labels: GOAL_STATUSES,
    datasets: [
      {
        data: goalCounts,
        backgroundColor: [CHART_COLORS.inkMuted, CHART_COLORS.amber, CHART_COLORS.green],
        borderWidth: 0,
      },
    ],
  }

  const goalDoughnutOptions = baseChartOptions({

    scales: { x: { display: false }, y: { display: false } },
    plugins: {
      legend: {
        display: true,
        position: 'bottom',
        labels: { color: CHART_COLORS.inkMuted, font: { size: 10.5 }, boxWidth: 10, boxHeight: 10 },
      },
      tooltip: { backgroundColor: CHART_COLORS.ink, cornerRadius: 8, padding: 8, displayColors: false },
    },
  })

  return (
    <div className="panel mt-3">
      <div className="panel-heading">
        <div>
          <p className="eyebrow">Performance</p>
          <h3>Performance</h3>
        </div>
      </div>

      {error ? <div className="feedback-banner feedback-banner-error">{error}</div> : null}

      <div className="panel mt-3">
        <p className="eyebrow">Goals</p>
        <h4>Goals by Status</h4>
        <div className="chart-container">
          {loading ? (
            <p className="form-hint">Loading goals...</p>
          ) : goals.length === 0 ? (
            <div className="empty-state">
              <p>No goals found for this employee.</p>
            </div>
          ) : (
            <Doughnut data={goalDoughnutData} options={goalDoughnutOptions} />
          )}
        </div>
      </div>
    </div>
  )
}

export default PerformanceTab
