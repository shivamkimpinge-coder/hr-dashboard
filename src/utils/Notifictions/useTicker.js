import { useEffect, useState } from 'react'

// Re-renders the caller on an interval so relative times ("2 minutes ago")
// keep moving without any data being refetched.
export default function useTicker(intervalMs = 30000) {
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), intervalMs)
    return () => clearInterval(timer)
  }, [intervalMs])

  return now
}
