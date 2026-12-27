import { useEffect, useState } from 'react'

export function UtcClock() {
  const [now, setNow] = useState(new Date())

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(timer)
  }, [])

  return (
    <div className="clock">
      {now.toISOString().slice(11, 19)} UTC
      <small>
        {now.toISOString().slice(8, 10)}/{now.toISOString().slice(5, 7)}/
        {now.toISOString().slice(0, 4)}
      </small>
    </div>
  )
}
