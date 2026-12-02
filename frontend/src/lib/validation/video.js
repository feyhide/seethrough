const maxVideoBytes = 2 * 1024 * 1024 * 1024

export async function validateVideoFile(file) {
  if (!file) return 'Choose an MP4 video file.'
  if (!file.name.toLowerCase().endsWith('.mp4')) return 'Only MP4 files are supported.'
  if (file.size < 12 || file.size > maxVideoBytes) return 'MP4 files must be larger than zero bytes and no larger than 2 GB.'
  if (!['video/mp4', 'application/octet-stream'].includes(file.type)) return 'The selected file must be an MP4.'

  const header = new Uint8Array(await file.slice(0, 12).arrayBuffer())
  if (header.length < 12 || String.fromCharCode(...header.slice(4, 8)) !== 'ftyp') {
    return 'The selected file does not contain an MP4 header.'
  }
  return null
}
