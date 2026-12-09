// Google Drive REST API helpers.
// All files stored in appDataFolder — hidden from user, app-private.

import { exportBackup } from './storage'
import { recordBackupTime } from './driveAuth'

const API = 'https://www.googleapis.com/drive/v3'
const UPLOAD_API = 'https://www.googleapis.com/upload/drive/v3'
const FILENAME = 'heath-ledger-backup-latest.json'

async function driveRequest(url, method, accessToken, headers = {}, body = undefined) {
  const res = await fetch(url, {
    method,
    headers: { Authorization: `Bearer ${accessToken}`, ...headers },
    body,
  })
  if (!res.ok) {
    const text = await res.text().catch(() => '')
    if (res.status === 401) throw new Error('auth_expired')
    throw new Error(`Drive ${res.status}: ${text.slice(0, 120)}`)
  }
  return res
}

function buildMultipart(metadata, content) {
  const boundary = 'hl_' + Math.random().toString(36).slice(2)
  const nl = '\r\n'
  const body =
    `--${boundary}${nl}Content-Type: application/json; charset=UTF-8${nl}${nl}` +
    `${JSON.stringify(metadata)}${nl}` +
    `--${boundary}${nl}Content-Type: application/json${nl}${nl}` +
    `${content}${nl}` +
    `--${boundary}--`
  return { body, contentType: `multipart/related; boundary=${boundary}` }
}

async function findFileId(accessToken) {
  const res = await driveRequest(
    `${API}/files?spaces=appDataFolder&fields=files(id)&q=name%3D'${encodeURIComponent(FILENAME)}'`,
    'GET', accessToken,
  )
  const { files } = await res.json()
  return files?.[0]?.id ?? null
}

export async function uploadBackup(accessToken, jsonString) {
  const existingId = await findFileId(accessToken)

  if (existingId) {
    const { body, contentType } = buildMultipart({}, jsonString)
    await driveRequest(
      `${UPLOAD_API}/files/${existingId}?uploadType=multipart`,
      'PATCH', accessToken,
      { 'Content-Type': contentType },
      body,
    )
  } else {
    const { body, contentType } = buildMultipart(
      { name: FILENAME, parents: ['appDataFolder'] },
      jsonString,
    )
    await driveRequest(
      `${UPLOAD_API}/files?uploadType=multipart`,
      'POST', accessToken,
      { 'Content-Type': contentType },
      body,
    )
  }

  await recordBackupTime()
}

export async function downloadLatestBackup(accessToken) {
  const fileId = await findFileId(accessToken)
  if (!fileId) throw new Error('No backup found in your Drive')
  const res = await driveRequest(`${API}/files/${fileId}?alt=media`, 'GET', accessToken)
  return res.text()
}

export async function performBackup(accessToken) {
  const json = await exportBackup()
  await uploadBackup(accessToken, json)
}

// ── Monthly summary images (drive.file scope — user-visible folder) ─────────────
// Lives in the user's real Drive at: Heath Ledger / Monthly Summaries
// Created and accessed via drive.file, so the app only ever touches files it made.

const FOLDER_MIME = 'application/vnd.google-apps.folder'
const APP_FOLDER_NAME = 'Heath Ledger'
const IMAGES_FOLDER_NAME = 'Monthly Summaries'

async function findFolderId(accessToken, name, parentId) {
  let q = `name='${name.replace(/'/g, "\\'")}' and mimeType='${FOLDER_MIME}' and trashed=false`
  if (parentId) q += ` and '${parentId}' in parents`
  const res = await driveRequest(
    `${API}/files?q=${encodeURIComponent(q)}&fields=files(id)&spaces=drive`,
    'GET', accessToken,
  )
  const { files } = await res.json()
  return files?.[0]?.id ?? null
}

async function ensureFolder(accessToken, name, parentId) {
  const existing = await findFolderId(accessToken, name, parentId)
  if (existing) return existing
  const metadata = { name, mimeType: FOLDER_MIME }
  if (parentId) metadata.parents = [parentId]
  const res = await driveRequest(
    `${API}/files?fields=id`, 'POST', accessToken,
    { 'Content-Type': 'application/json' }, JSON.stringify(metadata),
  )
  const { id } = await res.json()
  return id
}

// Resolve (creating if needed) the Monthly Summaries folder id.
async function ensureImagesFolder(accessToken) {
  const root = await ensureFolder(accessToken, APP_FOLDER_NAME, null)
  return ensureFolder(accessToken, IMAGES_FOLDER_NAME, root)
}

async function findImage(accessToken, folderId, filename) {
  const q = `name='${filename.replace(/'/g, "\\'")}' and '${folderId}' in parents and trashed=false`
  const res = await driveRequest(
    `${API}/files?q=${encodeURIComponent(q)}&fields=files(id,size)&spaces=drive`,
    'GET', accessToken,
  )
  const { files } = await res.json()
  return files?.[0] ?? null
}

// Idempotent + retry-safe single-image upload:
//   • if a non-empty file with this name already exists → skip (already backed up)
//   • if an empty file exists (an earlier upload was interrupted) → re-upload to it
//   • otherwise create the file then upload its media
// Uses the simple two-step (metadata, then media) flow so we never have to encode
// binary into a multipart string body.
export async function uploadMonthlyImage(accessToken, filename, blob) {
  const folderId = await ensureImagesFolder(accessToken)
  const existing = await findImage(accessToken, folderId, filename)
  if (existing && Number(existing.size) > 0) return { skipped: true }

  let fileId = existing?.id
  if (!fileId) {
    const res = await driveRequest(
      `${API}/files?fields=id`, 'POST', accessToken,
      { 'Content-Type': 'application/json' },
      JSON.stringify({ name: filename, parents: [folderId], mimeType: 'image/png' }),
    )
    fileId = (await res.json()).id
  }

  await driveRequest(
    `${UPLOAD_API}/files/${fileId}?uploadType=media`,
    'PATCH', accessToken,
    { 'Content-Type': 'image/png' },
    blob,
  )
  return { uploaded: true }
}
