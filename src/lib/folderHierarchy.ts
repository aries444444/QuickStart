import type { CourseFolder, DocumentItem } from '../types'

export interface FolderTreeNode {
  name: string
  fullPath: string
  depth: number
  directDocCount: number
  totalDocCount: number
  children: FolderTreeNode[]
}

export interface DocMetaPatch {
  folderId?: string
  subPath?: string
  title?: string
}

export type HierarchyResult<T = Record<string, never>> =
  | ({ ok: true } & T)
  | { ok: false; error: string }

type DocumentChanges = {
  folders: CourseFolder[]
  documents: DocumentItem[]
  docPatches: Record<string, DocMetaPatch>
}

type SubfolderChange = HierarchyResult<DocumentChanges & { newSubPath: string }>

export function normalizeSubPath(raw = ''): string {
  return raw
    .split(/[\\/]+/)
    .filter((part) => part && part !== '.')
    .join('/')
}

function failure(error: string) {
  return { ok: false, error } as const
}

export function validateSegmentName(raw: string): HierarchyResult<{ name: string }> {
  const name = raw.trim()
  if (!name) return failure('文件夹名称不能为空')
  if (name === '.' || name === '..') return failure('不能用「.」或「..」作为文件夹名称')
  if (/\p{Cc}/u.test(raw)) return failure('文件夹名称不能包含控制字符')
  if (/[<>:"/\\|?*]/.test(name)) {
    return failure('文件夹名称不能包含 < > : " / \\ | ? *')
  }
  if (name.endsWith('.') || raw.endsWith(' ')) {
    return failure('文件夹名称不能以句点或空格结尾')
  }
  if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9]) *(?:\.|$)/i.test(name)) {
    return failure('这是 Windows 保留名称，请换一个名称')
  }
  if (name.length > 80) return failure('文件夹名称不能超过 80 个字符')
  return { ok: true, name }
}

export function getParentSubPath(subPath: string): string {
  const path = normalizeSubPath(subPath)
  return path.substring(0, path.lastIndexOf('/'))
}

export function getBaseName(subPath: string): string {
  const path = normalizeSubPath(subPath)
  return path.slice(path.lastIndexOf('/') + 1)
}

export function joinSubPath(parent: string, child: string): string {
  return normalizeSubPath(parent + '/' + child)
}

// Internal comparisons use normalized, case-preserving paths.
function within(path: string, ancestor: string): boolean {
  return !ancestor || path === ancestor || path.startsWith(ancestor + '/')
}

export function isSameOrDescendantPath(candidatePath: string, ancestorPath: string): boolean {
  return within(normalizeSubPath(candidatePath), normalizeSubPath(ancestorPath))
}

export function compareNaturalZh(a: string, b: string): number {
  return a.localeCompare(b, 'zh-CN', { numeric: true, sensitivity: 'base' })
}

export function resolveUniqueName(existingNames: string[], baseName: string): string {
  const names = new Set(existingNames.map((name) => name.toLowerCase()))
  let candidate = baseName
  for (let n = 2; names.has(candidate.toLowerCase()); n++) {
    candidate = baseName + ' (' + n + ')'
  }
  return candidate
}

// Insert ancestors first so the tree can be assembled without recursion.
function addPath(paths: Set<string>, path: string): void {
  if (!path) return
  for (let i = path.indexOf('/'); i !== -1; i = path.indexOf('/', i + 1)) {
    paths.add(path.slice(0, i))
  }
  paths.add(path)
}

function knownPaths(folder: CourseFolder, documents: DocumentItem[]): Set<string> {
  const paths = new Set<string>()
  for (const path of folder.subfolders ?? []) addPath(paths, normalizeSubPath(path))
  for (const doc of documents) {
    if (doc.folderId === folder.id) addPath(paths, normalizeSubPath(doc.subPath))
  }
  return paths
}

export function collectAllSubfolders(folder: CourseFolder, folderDocs: DocumentItem[]): string[] {
  return [...knownPaths(folder, folderDocs)].sort(compareNaturalZh)
}

export function buildFolderTree(folder: CourseFolder, folderDocs: DocumentItem[]): FolderTreeNode[] {
  const roots: FolderTreeNode[] = []
  const nodes = new Map<string, FolderTreeNode>()
  for (const fullPath of knownPaths(folder, folderDocs)) {
    const parent = nodes.get(getParentSubPath(fullPath))
    const node: FolderTreeNode = {
      name: getBaseName(fullPath),
      fullPath,
      depth: parent ? parent.depth + 1 : 0,
      directDocCount: 0,
      totalDocCount: 0,
      children: [],
    }
    nodes.set(fullPath, node)
    const siblings = parent?.children ?? roots
    siblings.push(node)
  }
  for (const doc of folderDocs) {
    if (doc.folderId !== folder.id) continue
    const node = nodes.get(normalizeSubPath(doc.subPath))
    if (node) node.directDocCount++
  }

  const byName = (a: FolderTreeNode, b: FolderTreeNode) => compareNaturalZh(a.name, b.name)
  // Reverse insertion order visits every child before its parent.
  for (const node of [...nodes.values()].reverse()) {
    node.children.sort(byName)
    node.totalDocCount = node.children.reduce(
      (sum, child) => sum + child.totalDocCount,
      node.directDocCount,
    )
  }
  return roots.sort(byName)
}

export function remapPathAfterSubfolderRename(
  currentPath: string,
  oldSubPath: string,
  newSubPath: string,
): string {
  const path = normalizeSubPath(currentPath)
  const old = normalizeSubPath(oldSubPath)
  return old && within(path, old) ? joinSubPath(newSubPath, path.slice(old.length)) : path
}

export function remapPathAfterSubfolderDelete(currentPath: string, deletedSubPath: string): string {
  const path = normalizeSubPath(currentPath)
  const deleted = normalizeSubPath(deletedSubPath)
  return deleted && within(path, deleted) ? getParentSubPath(deleted) : path
}

function hasConflict(paths: Set<string>, candidate: string, except?: string): boolean {
  const key = candidate.toLowerCase()
  for (const path of paths) {
    if (path !== except && path.toLowerCase() === key) return true
  }
  return false
}

// Reuse existing parent spelling when a caller supplies a differently cased path.
function destinationPath(paths: Set<string>, raw: string): string {
  const path = normalizeSubPath(raw)
  if (!path || paths.has(path)) return path
  const byCase = new Map([...paths].map((entry) => [entry.toLowerCase(), entry]))
  let prefix = ''
  for (const part of path.split('/')) {
    const next = prefix ? prefix + '/' + part : part
    prefix = paths.has(next) ? next : byCase.get(next.toLowerCase()) ?? next
  }
  return prefix
}

// Persist only explicit paths and the branches affected by the operation.
function explicitPaths(folder: CourseFolder): Set<string> {
  return new Set((folder.subfolders ?? []).map(normalizeSubPath).filter(Boolean))
}

function applyFolders(folders: CourseFolder[], changes: Map<string, Set<string>>): CourseFolder[] {
  return folders.map((folder) => {
    const paths = changes.get(folder.id)
    return paths ? { ...folder, subfolders: [...paths].sort(compareNaturalZh) } : folder
  })
}

function patchDocuments(
  documents: DocumentItem[],
  patchFor: (doc: DocumentItem) => DocMetaPatch | undefined,
) {
  const patches = new Map<string, DocMetaPatch>()
  const updated = documents.map((doc) => {
    const patch = patchFor(doc)
    if (!patch) return doc
    patches.set(doc.id, patch)
    return { ...doc, ...patch }
  })
  return { documents: updated, docPatches: Object.fromEntries(patches) }
}

export function createSubfolderInState(
  folders: CourseFolder[],
  documents: DocumentItem[],
  folderId: string,
  parentSubPath: string,
  desiredName: string,
): HierarchyResult<{ folders: CourseFolder[]; createdPath: string }> {
  const folder = folders.find((f) => f.id === folderId)
  if (!folder) return failure('课程不存在')
  const validated = validateSegmentName(desiredName)
  if (!validated.ok) return validated
  const paths = knownPaths(folder, documents)
  const parent = destinationPath(paths, parentSubPath)
  if (parent.split('/').includes('..')) return failure('文件夹路径无效')
  const createdPath = joinSubPath(parent, validated.name)
  if (hasConflict(paths, createdPath)) return failure('此处已有同名文件夹')

  const next = explicitPaths(folder)
  addPath(next, createdPath)
  return { ok: true, folders: applyFolders(folders, new Map([[folderId, next]])), createdPath }
}

export function renameSubfolderInState(
  folders: CourseFolder[],
  documents: DocumentItem[],
  folderId: string,
  oldSubPath: string,
  newSegmentName: string,
): SubfolderChange {
  const validated = validateSegmentName(newSegmentName)
  if (!validated.ok) return validated
  return relocateSubfolder(
    folders, documents, folderId, oldSubPath, folderId, getParentSubPath(oldSubPath), validated.name,
  )
}

export function moveSubfolderInState(
  folders: CourseFolder[],
  documents: DocumentItem[],
  sourceFolderId: string,
  sourceSubPath: string,
  targetFolderId: string,
  targetParentSubPath: string,
): SubfolderChange {
  return relocateSubfolder(
    folders, documents, sourceFolderId, sourceSubPath, targetFolderId, targetParentSubPath,
  )
}

function relocateSubfolder(
  folders: CourseFolder[],
  documents: DocumentItem[],
  sourceFolderId: string,
  sourceSubPath: string,
  targetFolderId: string,
  targetParentSubPath: string,
  renameTo?: string,
): SubfolderChange {
  const source = folders.find((f) => f.id === sourceFolderId)
  const target = folders.find((f) => f.id === targetFolderId)
  if (!source || !target) return failure('课程不存在')
  const old = normalizeSubPath(sourceSubPath)
  if (!old || old.split('/').includes('..')) return failure('请选择有效的子文件夹')
  const sourcePaths = knownPaths(source, documents)
  if (!sourcePaths.has(old)) return failure('文件夹不存在')
  const sameCourse = sourceFolderId === targetFolderId
  const targetPaths = sameCourse ? sourcePaths : knownPaths(target, documents)
  const parent = destinationPath(targetPaths, targetParentSubPath)
  if (parent.split('/').includes('..')) return failure('文件夹路径无效')
  if (sameCourse && within(parent.toLowerCase(), old.toLowerCase())) {
    return failure('不能将文件夹移动到自身或其子目录中')
  }
  const newSubPath = joinSubPath(parent, renameTo ?? getBaseName(old))
  if (sameCourse && newSubPath === old) {
    return { ok: true, folders, documents, newSubPath, docPatches: {} }
  }
  if (hasConflict(targetPaths, newSubPath, sameCourse ? old : undefined)) {
    return failure('此处已有同名文件夹')
  }

  const remaining = explicitPaths(source)
  const destination = sameCourse ? remaining : explicitPaths(target)
  addPath(remaining, getParentSubPath(old))
  addPath(destination, parent)
  // sourcePaths already includes every intermediate directory in the subtree.
  for (const path of sourcePaths) {
    if (!within(path, old)) continue
    remaining.delete(path)
    destination.add(newSubPath + path.slice(old.length))
  }
  const changes = new Map([[sourceFolderId, remaining], [targetFolderId, destination]])
  const updated = patchDocuments(documents, (doc) => {
    if (doc.folderId !== sourceFolderId) return
    const path = normalizeSubPath(doc.subPath)
    if (!within(path, old)) return
    const subPath = newSubPath + path.slice(old.length)
    return renameTo ? { subPath } : { folderId: targetFolderId, subPath }
  })
  return { ok: true, folders: applyFolders(folders, changes), newSubPath, ...updated }
}

export function moveDocumentsInState(
  folders: CourseFolder[],
  documents: DocumentItem[],
  docIds: string[],
  targetFolderId: string,
  targetSubPath: string,
): HierarchyResult<DocumentChanges> {
  const byId = new Map(folders.map((folder) => [folder.id, folder]))
  const target = byId.get(targetFolderId)
  if (!target) return failure('目标课程不存在')
  const subPath = destinationPath(knownPaths(target, documents), targetSubPath)
  if (subPath.split('/').includes('..')) return failure('文件夹路径无效')
  const ids = new Set(docIds)
  const changes = new Map<string, Set<string>>()
  for (const doc of documents) {
    if (!ids.has(doc.id)) continue
    const source = byId.get(doc.folderId)
    if (!source) return failure('原课程不存在')
    const paths = changes.get(source.id) ?? explicitPaths(source)
    addPath(paths, normalizeSubPath(doc.subPath))
    changes.set(source.id, paths)
  }
  if (!changes.size) return { ok: true, folders, documents, docPatches: {} }
  const destination = changes.get(target.id) ?? explicitPaths(target)
  addPath(destination, subPath)
  changes.set(target.id, destination)
  const updated = patchDocuments(documents, (doc) =>
    ids.has(doc.id) ? { folderId: targetFolderId, subPath } : undefined,
  )
  return { ok: true, folders: applyFolders(folders, changes), ...updated }
}

export function deleteSubfolderInState(
  folders: CourseFolder[],
  documents: DocumentItem[],
  folderId: string,
  targetSubPath: string,
): HierarchyResult<{ folders: CourseFolder[]; removedDocIds: string[]; parentSubPath: string }> {
  const folder = folders.find((f) => f.id === folderId)
  if (!folder) return failure('课程不存在')
  const path = normalizeSubPath(targetSubPath)
  if (!path || path.split('/').includes('..')) return failure('请选择有效的子文件夹')
  if (!knownPaths(folder, documents).has(path)) return failure('文件夹不存在')

  const parentSubPath = getParentSubPath(path)
  const remaining = explicitPaths(folder)
  for (const entry of remaining) {
    if (within(entry, path)) remaining.delete(entry)
  }
  addPath(remaining, parentSubPath)
  const removedDocIds = documents
    .filter((doc) => doc.folderId === folderId && within(normalizeSubPath(doc.subPath), path))
    .map((doc) => doc.id)
  const changes = new Map([[folderId, remaining]])
  return { ok: true, folders: applyFolders(folders, changes), removedDocIds, parentSubPath }
}
