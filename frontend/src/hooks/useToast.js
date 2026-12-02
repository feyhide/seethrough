import { useCallback, useEffect, useRef, useState } from 'react'

export function useToast() {
  const [message, setMessage] = useState('')
  const timeout = useRef(null)

  const toast = useCallback(text => {
    setMessage(text)
    clearTimeout(timeout.current)
    timeout.current = setTimeout(() => setMessage(''), 1800)
  }, [])

  useEffect(() => () => clearTimeout(timeout.current), [])
  return { message, toast }
}
