import type { DocumentItem } from '../types'

const DB_NAME = 'quickstart_local_library_v1'
const DB_VERSION = 2
const STORE_DOCS = 'uploaded_docs'
const STORE_BLOBS = 'uploaded_blobs'
const STORE_SKETCHES = 'note_sketches'

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(STORE_DOCS)) {
        db.createObjectStore(STORE_DOCS, { keyPath: 'id' })
      }
      if (!db.objectStoreNames.contains(STORE_BLOBS)) {
        db.createObjectStore(STORE_BLOBS)
      }
      if (!db.objectStoreNames.contains(STORE_SKETCHES)) {
        db.createObjectStore(STORE_SKETCHES)
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

export async function saveUploadedDocument(doc: DocumentItem, file: File): Promise<void> {
  try {
    const db = await openDb()
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([STORE_DOCS, STORE_BLOBS], 'readwrite')
      // Strip transient objectUrl before saving
      const { objectUrl: _unused, ...cleanDoc } = doc
      void _unused
      tx.objectStore(STORE_DOCS).put(cleanDoc)
      tx.objectStore(STORE_BLOBS).put(file, doc.id)
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })
    db.close()
  } catch (err) {
    console.warn('IndexedDB saveUploadedDocument failed:', err)
  }
}

export async function updateUploadedDocumentMeta(
  docId: string,
  patch: Partial<DocumentItem>,
): Promise<void> {
  try {
    const db = await openDb()
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_DOCS, 'readwrite')
      const store = tx.objectStore(STORE_DOCS)
      const getReq = store.get(docId)
      getReq.onsuccess = () => {
        const existing = getReq.result as DocumentItem | undefined
        if (existing) {
          const { objectUrl: _unused, ...cleanPatch } = patch
          void _unused
          store.put({ ...existing, ...cleanPatch })
        }
      }
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })
    db.close()
  } catch {
    // Ignore
  }
}

export async function deleteUploadedDocuments(docIds: string[]): Promise<void> {
  if (docIds.length === 0) return
  try {
    const db = await openDb()
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([STORE_DOCS, STORE_BLOBS], 'readwrite')
      const docStore = tx.objectStore(STORE_DOCS)
      const blobStore = tx.objectStore(STORE_BLOBS)
      for (const id of docIds) {
        docStore.delete(id)
        blobStore.delete(id)
      }
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })
    db.close()
  } catch {
    // Ignore
  }
}

export async function loadAllUploadedDocuments(): Promise<{
  docs: DocumentItem[]
  fileMap: Record<string, File>
}> {
  try {
    const db = await openDb()
    const result = await new Promise<{ docs: DocumentItem[]; fileMap: Record<string, File> }>(
      (resolve, reject) => {
        const tx = db.transaction([STORE_DOCS, STORE_BLOBS], 'readonly')
        const docsReq = tx.objectStore(STORE_DOCS).getAll()
        const blobStore = tx.objectStore(STORE_BLOBS)
        const fileMap: Record<string, File> = {}
        let docs: DocumentItem[] = []

        docsReq.onsuccess = () => {
          docs = (docsReq.result as DocumentItem[]) ?? []
          for (const d of docs) {
            const bReq = blobStore.get(d.id)
            bReq.onsuccess = () => {
              const blob = bReq.result as Blob | File | undefined
              if (blob) {
                const file =
                  blob instanceof File
                    ? blob
                    : new File([blob], d.fileName, { type: blob.type || 'application/octet-stream' })
                fileMap[d.id] = file
                if (d.kind === 'image') {
                  d.objectUrl = URL.createObjectURL(file)
                }
              }
            }
          }
        }

        tx.oncomplete = () => resolve({ docs, fileMap })
        tx.onerror = () => reject(tx.error)
      },
    )
    db.close()
    return result
  } catch {
    return { docs: [], fileMap: {} }
  }
}

/** Persist heavy hand-drawn PNG data URLs in IndexedDB instead of localStorage */
export async function saveNoteSketch(noteId: string, dataUrl: string): Promise<void> {
  if (typeof indexedDB === 'undefined') return
  try {
    const db = await openDb()
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_SKETCHES, 'readwrite')
      tx.objectStore(STORE_SKETCHES).put(dataUrl, noteId)
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })
    db.close()
  } catch {
    // Ignore IndexedDB unavailability
  }
}

export async function deleteNoteSketch(noteId: string): Promise<void> {
  if (typeof indexedDB === 'undefined') return
  try {
    const db = await openDb()
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_SKETCHES, 'readwrite')
      tx.objectStore(STORE_SKETCHES).delete(noteId)
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })
    db.close()
  } catch {
    // Ignore
  }
}

export async function loadAllNoteSketches(): Promise<Record<string, string>> {
  if (typeof indexedDB === 'undefined') return {}
  try {
    const db = await openDb()
    const result = await new Promise<Record<string, string>>((resolve, reject) => {
      const tx = db.transaction(STORE_SKETCHES, 'readonly')
      const store = tx.objectStore(STORE_SKETCHES)
      const map: Record<string, string> = {}
      const cursorReq = store.openCursor()
      cursorReq.onsuccess = () => {
        const cursor = cursorReq.result
        if (cursor) {
          if (typeof cursor.key === 'string' && typeof cursor.value === 'string') {
            map[cursor.key] = cursor.value
          }
          cursor.continue()
        }
      }
      tx.oncomplete = () => resolve(map)
      tx.onerror = () => reject(tx.error)
    })
    db.close()
    return result
  } catch {
    return {}
  }
}

export async function syncNoteSketchesToDb(
  notes: Array<{ id: string; sketchDataUrl?: string }>,
): Promise<void> {
  if (typeof indexedDB === 'undefined') return
  try {
    const db = await openDb()
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_SKETCHES, 'readwrite')
      const store = tx.objectStore(STORE_SKETCHES)
      const activeIds = new Set<string>()
      for (const note of notes) {
        if (note.sketchDataUrl && note.sketchDataUrl.startsWith('data:')) {
          activeIds.add(note.id)
          store.put(note.sketchDataUrl, note.id)
        }
      }
      // Clean up sketches belonging to deleted notes or cleared canvases
      const keyReq = store.getAllKeys()
      keyReq.onsuccess = () => {
        for (const k of keyReq.result) {
          if (typeof k === 'string' && !activeIds.has(k)) {
            store.delete(k)
          }
        }
      }
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })
    db.close()
  } catch {
    // Ignore
  }
}
