import { useEffect, useState } from 'react'
import { useOutletContext } from 'react-router-dom'
import { getUserHistory } from '../../lib/api/social.js'
import Icon from '../../components/ui/Icon.jsx'
import { Thumbnail } from '../../components/ui/Brand.jsx'

export default function HistoryPage() {
  const { session, toast } = useOutletContext()
  const [history, setHistory] = useState([])
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!session?.token) {
      setHistory([])
      setLoading(false)
      return
    }

    setLoading(true)
    getUserHistory(session.token)
      .then((items) => {
        setHistory(items)
      })
      .catch((error) => {
        toast(error.message || 'Could not load watch history')
      })
      .finally(() => {
        setLoading(false)
      })
  }, [session, toast])

  if (!session?.token) {
    return (
      <section className="view on">
        <p className="empty-state">Sign in to view your watch history.</p>
      </section>
    )
  }

  if (loading) {
    return (
      <section className="view on">
        <p className="empty-state">Loading watch history…</p>
      </section>
    )
  }

  if (history.length === 0) {
    return (
      <section className="view on">
        <div className="page-h">
          <div className="eyebrow" style={{ marginBottom: 14 }}>Library</div>
          <h1>History</h1>
          <p>Videos you've watched will appear here.</p>
        </div>
        <p className="empty-state">No watch history yet.</p>
      </section>
    )
  }

  return (
    <section className="view on">
      <div className="page-h">
        <div className="eyebrow" style={{ marginBottom: 14 }}>Library</div>
        <h1>History</h1>
        <p>Your recently watched videos.</p>
      </div>
      <div className="grid">
        {history.map((item) => (
          <div key={item.video_id} className="card" onClick={() => window.location.href = `/watch/${item.video_id}`}>
            <Thumbnail video={{ thumbnailUrl: item.thumbnail_key ? `/api/playback/${item.video_id}/thumbnail` : null }} bare />
            <div className="meta">
              <b>{item.video_title}</b>
              <div style={{ color: 'var(--muted)', fontSize: 12.5 }}>{item.creator_name}</div>
              <div style={{ color: 'var(--muted)', fontSize: 12.5 }}>
                {Math.floor(item.duration_sec / 60)}:{String(item.duration_sec % 60).padStart(2, '0')}
              </div>
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}
