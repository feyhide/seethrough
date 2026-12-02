import { Link } from 'react-router-dom'
import { channels, palettes } from '../../data/catalog.js'

export function Logo({ className = '' }) {
  return <Link className={`logo ${className}`} to="/" aria-label="seethrough home">
    <svg viewBox="0 0 26 18" fill="none" stroke="currentColor" strokeWidth="1.5"><circle cx="9" cy="9" r="7.5" /><circle cx="17" cy="9" r="7.5" /></svg>
    <span>seethrough</span>
  </Link>
}

export function ChannelAvatar({ channel, className = '' }) {
  const name = typeof channel === 'string' ? channel : channels[channel]?.name
  return <div className={`ava ${className}`}>{name?.[0] || '?'}</div>
}

export function Thumbnail({ video, bare = false, live = false, progress = 0, onClick }) {
  const [background, color] = palettes[video.palette ?? 0]
  const handleKeyDown = event => {
    if (!onClick || !['Enter', ' '].includes(event.key)) return
    event.preventDefault()
    onClick()
  }

  return <div className={`thumb ${video.thumbnailUrl ? 'has-image' : ''}`} style={{ background, color }} onClick={onClick} role={onClick ? 'button' : undefined} tabIndex={onClick ? 0 : undefined} onKeyDown={handleKeyDown}>
    {video.thumbnailUrl && <img className="thumb-image" src={video.thumbnailUrl} alt="" loading="lazy" />}
    <span className="pt-top">{video.category || 'Live'}</span>
    <span className="pt-big">{video.poster}</span>
    {!bare && <span className="dur">{live ? 'Planned' : video.duration}</span>}
    {progress > 0 && <div className="progress"><i style={{ width: `${progress}%` }} /></div>}
  </div>
}
