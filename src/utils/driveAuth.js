// Google Drive OAuth via Google Identity Services (GIS) token model.
// No backend required — access tokens obtained client-side.
//
// Scopes (both non-sensitive — no Google verification review required):
//   • drive.appdata — hidden app-private folder, used for the JSON backup.
//   • drive.file    — per-file access to files/folders THIS app creates, used for
//                     the user-visible "Heath Ledger / Monthly Summaries" images.
// drive.file only ever exposes files the app itself made; it cannot read the
// user's other Drive content.

import { db } from './db'

export const DRIVE_FILE_SCOPE = 'https://www.googleapis.com/auth/drive.file'
const SCOPES = `https://www.googleapis.com/auth/drive.appdata ${DRIVE_FILE_SCOPE}`
export const DRIVE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID ?? ''

// Returns a Promise resolving with the GIS token response.
// prompt='select_account' → interactive popup
// prompt='none'           → silent (no popup; rejects if auth required)
export function requestToken(prompt = 'select_account') {
  return new Promise((resolve, reject) => {
    if (!window.google?.accounts?.oauth2) {
      reject(new Error('Google services not loaded. Please refresh the page.'))
      return
    }
    if (!DRIVE_CLIENT_ID) {
      reject(new Error('not-configured'))
      return
    }
    const client = window.google.accounts.oauth2.initTokenClient({
      client_id: DRIVE_CLIENT_ID,
      scope: SCOPES,
      callback: response => {
        if (response.error) {
          reject(new Error(response.error === 'access_denied' ? 'cancelled' : (response.error_description || response.error)))
        } else {
          resolve(response)
        }
      },
      error_callback: err => {
        reject(typeof err === 'object' && err?.type === 'popup_closed' ? new Error('cancelled') : (err instanceof Error ? err : new Error(String(err))))
      },
    })
    client.requestAccessToken({ prompt })
  })
}

// ── Stored token ──────────────────────────────────────────────────────────────

export async function getStoredToken() {
  const row = await db.settings.get('driveToken')
  return row?.value ?? null
}

export async function storeToken(response) {
  const expiresAt = Date.now() + ((response.expires_in ?? 3600) * 1000) - 60_000
  // Persist the granted scope string so we can tell whether an existing token is
  // allowed to write user-visible images (drive.file) without probing the API.
  await db.settings.put({
    key: 'driveToken',
    value: { access_token: response.access_token, expiresAt, scope: response.scope ?? '' },
  })
}

export async function clearDriveData() {
  await Promise.all([
    db.settings.delete('driveToken'),
    db.settings.delete('driveEnabled'),
    db.settings.delete('driveLastBackup'),
    db.settings.delete('driveImageMonths'),
  ])
}

export function isTokenValid(token) {
  return !!(token?.access_token && Date.now() < (token.expiresAt ?? 0))
}

// Was drive.file actually granted on this token? Tokens issued before the image
// feature existed only carry drive.appdata, so this stays false until the user
// reconnects once and re-consents.
export function tokenHasDriveFile(token) {
  return !!token?.scope && token.scope.split(' ').includes(DRIVE_FILE_SCOPE)
}

// ── Monthly summary image upload bookkeeping ────────────────────────────────────
// Records 'YYYY-MM' keys already uploaded so repeated app opens never re-upload.
// The Drive-side existence check is the ultimate guard (covers multi-device); this
// is just a fast local skip.

export async function getUploadedImageMonths() {
  const row = await db.settings.get('driveImageMonths')
  return Array.isArray(row?.value) ? row.value : []
}

export async function addUploadedImageMonth(key) {
  const current = await getUploadedImageMonths()
  if (current.includes(key)) return
  await db.settings.put({ key: 'driveImageMonths', value: [...current, key] })
}

// ── Drive settings ─────────────────────────────────────────────────────────────

export async function setDriveEnabled(enabled) {
  await db.settings.put({ key: 'driveEnabled', value: enabled })
}

export async function getDriveEnabled() {
  const row = await db.settings.get('driveEnabled')
  return !!row?.value
}

export async function getLastBackupTime() {
  const row = await db.settings.get('driveLastBackup')
  return row?.value ?? null
}

export async function recordBackupTime() {
  await db.settings.put({ key: 'driveLastBackup', value: new Date().toISOString() })
}
