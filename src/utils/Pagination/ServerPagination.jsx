import Pager from './pager'

export default function ServerPagination({ page, pageSize, total, onPageChange, onPageSizeChange, label }) {
  if (total === 0) return null
  return (
    <div className="list-pagination">
      <label>Per page
        <select aria-label={`${label} per page`} value={pageSize} onChange={event => onPageSizeChange(Number(event.target.value))}>
          {[10, 25, 50].map(size => <option key={size} value={size}>{size}</option>)}
        </select>
      </label>
      <Pager page={page} pageSize={pageSize} totalItems={total} totalPages={Math.max(1, Math.ceil(total / pageSize))} onChange={onPageChange} label={label} />
    </div>
  )
}
