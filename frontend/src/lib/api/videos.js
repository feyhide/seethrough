import { apiUrlFor, requestAuthorized, requestPublic, uploadMultipart } from './client.js'

export async function listVideos(token) {
  const videos = await requestAuthorized('/api/videos', token)
  if (!Array.isArray(videos)) throw new Error('The API returned an unexpected video list.')
  return videos
}

export function uploadVideo(token, file, onProgress) {
  const form = new FormData()
  form.append('file', file)
  return uploadMultipart('/api/videos', token, form, onProgress)
}

export async function getPlayback(videoId) {
  const playback = await requestPublic(`/api/playback/${encodeURIComponent(videoId)}`)
  if (!playback?.manifest_url || typeof playback.title !== 'string') {
    throw new Error('The API returned unexpected playback details.')
  }
  return { ...playback, manifest_url: apiUrlFor(playback.manifest_url) }
}

export async function listCatalogVideos() {
  const items = await requestPublic('/api/catalog/videos')
  if (!Array.isArray(items)) throw new Error('The API returned an unexpected video catalog.')
  return items.map(item => ({
    id: item.id,
    title: item.title,
    channel: item.creator_name,
    views: '—',
    age: new Date(item.created_at).toLocaleDateString(),
    duration: formatDuration(item.duration_seconds),
    quality: '720p',
    palette: 0,
    category: item.category && item.category !== 'Uncategorized' ? item.category : 'Recently uploaded',
    poster: item.title,
    thumbnailUrl: apiUrlFor(item.thumbnail_url),
    uploaded: true,
  }))
}

function formatDuration(seconds) {
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  const remainder = String(seconds % 60).padStart(2, '0')
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, '0')}:${remainder}` : `${minutes}:${remainder}`
}
