import { requestAuthorized, uploadMultipart } from './client.js'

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
