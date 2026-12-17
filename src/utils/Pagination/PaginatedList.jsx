import { useState } from 'react'
import Pager from './pager'
import { usePagination } from './usePagination'

export default function PaginatedList({ items, label = 'records', children }) {
  const [pageSize, setPageSize] = useState(10)
  const pagination = usePagination(items, pageSize)
  return (
    <>
      {children(pagination.pageItems)}
      {items.length > 0 && (
        <div className="list-pagination">
          <label>
            Per page
            <select aria-label={`${label} per page`} value={pageSize} onChange={(event) => {
              setPageSize(Number(event.target.value))
              pagination.setPage(1)
            }}>
              {[10, 25, 50].map(size => <option key={size} value={size}>{size}</option>)}
            </select>
          </label>
          <Pager {...pagination} onChange={pagination.setPage} label={label} />
        </div>
      )}
    </>
  )
}
