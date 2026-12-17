import ServerPagination from '../../../utils/Pagination/ServerPagination'
import { LoadingRegion, LoadingState } from '../../../utils/Loading/LoadingState'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { isManagerRole } from '../../../utils/roles'
import toast from 'react-hot-toast'
import Button from '../../../utils/Button/button'
import EmployeeSearchFilter from '../../../utils/EmployeeSearchFilter'
import useApi from '../../../hooks/useApi'
import TaskForm from '../taskForm'
import TaskDetails from '../taskDetails'
import { TASK_STATUSES, formatDateDisplay, isOverdue, priorityPillClass } from '../taskStore'

function TaskCard({ task, onOpen, onDragStart }) {
  const overdue = isOverdue(task)

  return (
    <div
      className="task-card"
      draggable
      onDragStart={() => onDragStart(task._id)}
      onClick={() => onOpen(task._id)}
    >
      <div className="task-card-head">
        <span className={`pill ${priorityPillClass(task.priority)}`}>{task.priority}</span>
        {task.comments?.length ? <span className="task-card-comments">💬 {task.comments.length}</span> : null}
      </div>
      <p className="task-card-title">{task.title}</p>
      <p className="task-card-assignee">{task.assigneeName}</p>
      <p className={`task-card-due ${overdue ? 'task-card-due-overdue' : ''}`}>
        {overdue ? 'Overdue: ' : 'Due '}
        {formatDateDisplay(task.dueDate)}
      </p>
    </div>
  )
}

function TaskBoard({ currentUser }) {
  const isManager = isManagerRole(currentUser)
  const { listTasks, getMyTasks, updateTask } = useApi()

  const requestId = useRef(0)
  const [tasks, setTasks] = useState([])
  const [pages, setPages] = useState(() => Object.fromEntries(TASK_STATUSES.map(status => [status, 1])))
  const [pageSize, setPageSize] = useState(10)
  const [totals, setTotals] = useState({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [assigneeFilter, setAssigneeFilter] = useState('')
  const [draggingId, setDraggingId] = useState(null)
  const [formTask, setFormTask] = useState(undefined)
  const [openTaskId, setOpenTaskId] = useState(null)

  const refresh = useCallback(async () => {
    const id = ++requestId.current
    setLoading(true)
    setError('')
    try {
      const lists = await Promise.all(TASK_STATUSES.map(status =>
        isManager
          ? listTasks({ status, page: pages[status], limit: pageSize, assigneeId: assigneeFilter || undefined })
          : getMyTasks({ status, page: pages[status], limit: pageSize })
      ))
      if (id !== requestId.current) return
      const nextPages = { ...pages }
      let needsPageChange = false
      TASK_STATUSES.forEach((status, index) => {
        if (pages[status] > (lists[index].totalPages || 1)) {
          nextPages[status] = lists[index].totalPages || 1
          needsPageChange = true
        }
      })
      if (needsPageChange) { setPages(nextPages); return }
      setTasks(lists.flatMap(data => data.tasks || []))
      setTotals(Object.fromEntries(TASK_STATUSES.map((status, index) => [status, lists[index].total || 0])))
    } catch (err) {
      if (id === requestId.current) setError(err.message)
    } finally {
      if (id === requestId.current) setLoading(false)
    }
  }, [isManager, assigneeFilter, pages, pageSize, listTasks, getMyTasks])

  useEffect(() => {
    refresh()
  }, [refresh])


  const openTask = useMemo(() => tasks.find((task) => task._id === openTaskId) || null, [tasks, openTaskId])

  const handleDrop = async (status) => {
    if (!draggingId) return
    const id = draggingId
    setDraggingId(null)
    try {
      await updateTask(id, { status })
      refresh()
    } catch (err) {
      toast.error(err.message)
    }
  }

  return (
    <div className="panel detail-panel">
      <div className="panel-heading">
        <div>
          <p className="eyebrow">Tasks</p>
          <h3>{isManager ? 'Task Board' : 'My Tasks'}</h3>
        </div>
        {isManager ? <Button onClick={() => setFormTask(null)}>+ Create Task</Button> : null}
      </div>

      {isManager ? (
        <EmployeeSearchFilter
          id="task-employee-filter"
          value={assigneeFilter}
          onChange={(value) => { setPages(Object.fromEntries(TASK_STATUSES.map(status => [status, 1]))); setAssigneeFilter(value) }}
        />
      ) : null}

      {error ? <div className="feedback-banner feedback-banner-error">{error}</div> : null}

      {loading && tasks.length === 0 ? (
        <LoadingState label="Loading task board" rows={3} />
      ) : (
        <LoadingRegion loading={loading} label="Updating tasks">
        <div className="kanban-board">
          {TASK_STATUSES.map((status) => (
            <div
              className="kanban-column"
              key={status}
              onDragOver={(event) => event.preventDefault()}
              onDrop={() => handleDrop(status)}
            >
              <div className="kanban-column-header">
                <h4>{status}</h4>
                <span className="pill pill-muted">{totals[status] || 0}</span>
              </div>
              <div className="kanban-column-body">
                {tasks.filter(task => task.status === status).map(task => (
                  <TaskCard key={task._id} task={task} onOpen={setOpenTaskId} onDragStart={setDraggingId} />
                ))}
                {!totals[status] ? <p className="form-hint">No tasks here.</p> : null}
              </div>
              <ServerPagination page={pages[status]} pageSize={pageSize} total={totals[status] || 0}
                label={`${status} tasks`}
                onPageChange={(next) => setPages(current => ({ ...current, [status]: next }))}
                onPageSizeChange={(size) => { setPageSize(size); setPages(Object.fromEntries(TASK_STATUSES.map(item => [item, 1]))) }} />
            </div>
          ))}
        </div>
        </LoadingRegion>
      )}

      {formTask !== undefined ? (
        <TaskForm
          task={formTask}
          currentUser={currentUser}
          onClose={() => setFormTask(undefined)}
          onSaved={() => {
            setFormTask(undefined)
            refresh()
          }}
        />
      ) : null}

      {openTask ? (
        <TaskDetails
          task={openTask}
          isManager={isManager}
          currentUser={currentUser}
          onClose={() => setOpenTaskId(null)}
          onChanged={refresh}
          onEdit={() => {
            setOpenTaskId(null)
            setFormTask(openTask)
          }}
        />
      ) : null}
    </div>
  )
}

export default TaskBoard
