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
