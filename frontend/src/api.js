export const TOKEN_KEY = 'ruang-cetak-token'
const configuredApiUrl = import.meta.env.VITE_API_URL
export const API_URL = (configuredApiUrl || (import.meta.env.DEV ? 'http://localhost:3000' : '')).replace(/\/$/, '')

export async function apiRequest(path, { method = 'GET', body, token } = {}) {
  let response
  const isFormData = body instanceof FormData
  try {
    response = await fetch(`${API_URL}${path}`, {
      method,
      headers: {
        ...(!isFormData && body ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      ...(body ? { body: isFormData ? body : JSON.stringify(body) } : {}),
    })
  } catch {
    throw new Error(`Tidak dapat terhubung ke server di ${API_URL}.`)
  }

  const text = await response.text()
  let data = null
  if (text) {
    try {
      data = JSON.parse(text)
    } catch {
      throw new Error('Server mengirim respons yang tidak dapat dibaca.')
    }
  }
  if (!response.ok) throw new Error(data?.message || `Permintaan gagal (${response.status}).`)
  return data
}

export async function fetchProtectedFile(path, token) {
  let response
  try {
    response = await fetch(`${API_URL}${path}`, { headers: { Authorization: `Bearer ${token}` } })
  } catch {
    throw new Error('File tidak dapat diunduh. Periksa koneksi server.')
  }
  if (!response.ok) {
    const result = await response.json().catch(() => null)
    throw new Error(result?.message || 'File tidak dapat diunduh.')
  }

  return response.blob()
}

export async function downloadFile(path, token, filename) {
  const url = URL.createObjectURL(await fetchProtectedFile(path, token))
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export const formatCurrency = (value) => new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
}).format(value || 0)

export const formatDate = (value) => value
  ? new Intl.DateTimeFormat('id-ID', { day: '2-digit', month: 'short', year: 'numeric' }).format(new Date(value))
  : '—'
