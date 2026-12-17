import { useEffect, useRef, useState } from 'react'
import useApi from '../../hooks/useApi'
import { LoadingState } from '../Loading/LoadingState'

// Searches the company employee directory through the paged API.
function EmployeeSearchFilter({
  employees = [],
  value,
  onChange,
  id,
  label = 'Filter by employee',
  placeholder = 'Search by name or employee ID...',
  allowAll = true,
}) {
  const { listEmployees } = useApi()
  const [query, setQuery] = useState('')
  const [results, setResults] = useState([])
  const [selected, setSelected] = useState(null)
  const [searching, setSearching] = useState(false)
  const [searchError, setSearchError] = useState('')
  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(-1)
  const wrapperRef = useRef(null)

  const current = selected?.employeeId === value ? selected : employees.find(employee => employee.employeeId === value) || null

  useEffect(() => {
    if (!value || current) return undefined
    let active = true
    listEmployees({ search: value, limit: 10 })
      .then(data => {
        const match = (data.employees || []).find(employee => employee.employeeId === value)
        if (active && match) setSelected(match)
      })
      .catch(() => {})
    return () => { active = false }
  }, [value, current, listEmployees])

  useEffect(() => {
    if (!open) return undefined
    setActiveIndex(-1)
    let active = true
    setSearching(true)
    setResults([])
    setSearchError('')
    const timer = setTimeout(() => {
      listEmployees({ search: query.trim() || undefined, limit: 10 })
        .then(data => { if (active) setResults(data.employees || []) })
        .catch(() => { if (active) { setResults([]); setSearchError('Employee search failed. Try again.') } })
        .finally(() => { if (active) setSearching(false) })
    }, 250)
    return () => { active = false; clearTimeout(timer) }
  }, [open, query, listEmployees])

  useEffect(() => {
    const onClickOutside = (event) => {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', onClickOutside)
    return () => document.removeEventListener('mousedown', onClickOutside)
  }, [])

  const pick = (employee) => {
    setSelected(employee)
    onChange(employee ? employee.employeeId : '')
    setQuery('')
    setOpen(false)
    setActiveIndex(-1)
  }

  const displayValue = open ? query : current ? `${current.employeeId} — ${current.name}` : value || ''
  const options = allowAll ? [null, ...results] : results
  const listId = `${id}-listbox`

  return (
    <div className="form-field filter-field employee-search-filter" ref={wrapperRef}>
      {label ? <label htmlFor={id}>{label}</label> : null}

      <div className="employee-search-box">
        <input
          id={id}
          type="text"
          autoComplete="off"
          placeholder={current ? current.name : placeholder}
          value={displayValue}
          role="combobox"
          aria-expanded={open}
          aria-autocomplete="list"
          aria-controls={open ? listId : undefined}
          aria-activedescendant={open && activeIndex >= 0 ? `${listId}-option-${activeIndex}` : undefined}
          onFocus={() => {
            setOpen(true)
            setQuery('')
          }}
          onClick={() => { if (!open) { setOpen(true); setQuery('') } }}
          onChange={(event) => { setOpen(true); setQuery(event.target.value); setActiveIndex(-1) }}
          onKeyDown={(event) => {
            if (event.key === 'Escape') { setOpen(false); setActiveIndex(-1) }
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
              event.preventDefault()
              if (!open) { setOpen(true); return }
              if (options.length) setActiveIndex(index => event.key === 'ArrowDown' ? (index + 1) % options.length : (index <= 0 ? options.length - 1 : index - 1))
            }
            if (event.key === 'Enter' && open && !searching && options.length) {
              event.preventDefault()
              pick(options[activeIndex >= 0 ? activeIndex : (allowAll && results.length ? 1 : 0)])
            }
          }}
        />
        {value ? (
          <button
            type="button"
            className="employee-search-clear"
            aria-label="Clear selected employee"
            onClick={() => pick(null)}
          >
            ×
          </button>
        ) : null}
      </div>

      {open ? (
        <div className="employee-search-results" id={listId} role="listbox" aria-label={label || 'Employees'}>
          {allowAll ? <div id={`${listId}-option-0`} role="option" aria-selected={activeIndex === 0} className="employee-search-result-item" onMouseDown={(event) => event.preventDefault()} onClick={() => pick(null)}>All employees</div> : null}
          {searching ? <div className="employee-search-empty"><LoadingState variant="inline" label="Searching employees" /></div> : searchError ? <div className="employee-search-empty" role="alert">{searchError}</div> : results.length === 0 ? (
            <div className="employee-search-empty">No employees match "{query}".</div>
          ) : (
            results.map((employee, index) => (
              <div
                key={employee._id}
                id={`${listId}-option-${index + (allowAll ? 1 : 0)}`}
                role="option"
                aria-selected={activeIndex === index + (allowAll ? 1 : 0)}
                className="employee-search-result-item"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => pick(employee)}
              >
                {employee.employeeId} — {employee.name}
              </div>
            ))
          )}
        </div>
      ) : null}
    </div>
  )
}

export default EmployeeSearchFilter
