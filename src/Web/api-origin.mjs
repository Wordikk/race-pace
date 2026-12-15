export const assertPublishApi = (value, publishing) => {
  if (!publishing) return
  let url
  try {
    url = new URL(value ?? '')
  } catch {
    throw new Error('Set VITE_API_BASE_URL to the HTTPS API origin before publishing.')
  }
  if (url.protocol !== 'https:' || url.username || url.password || url.pathname !== '/' || url.search || url.hash)
    throw new Error('VITE_API_BASE_URL must be an HTTPS origin without a path.')
}
