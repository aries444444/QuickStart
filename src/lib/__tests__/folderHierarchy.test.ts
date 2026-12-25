import { describe, expect, it } from 'vitest'
import {
  buildFolderTree,
  createSubfolderInState,
  deleteSubfolderInState,
  isSameOrDescendantPath,
  joinSubPath,
  moveSubfolderInState,
  normalizeSubPath,
  remapPathAfterSubfolderDelete,
  remapPathAfterSubfolderRename,
  resolveUniqueName,
  validateSegmentName,
} from '../folderHierarchy'
import type { CourseFolder, DocumentItem } from '../../types'

const sampleFolder: CourseFolder = {
  id: 'course-1',
  name: 'Real Analysis',
  subfolders: ['Lectures/Week1', 'Lectures/Week2', 'Homework'],
  createdAt: '2026-12-01T00:00:00.000Z',
}

const sampleDocs: DocumentItem[] = [
  {
    id: 'doc-1',
    folderId: 'course-1',
    subPath: 'Lectures/Week1',
    title: 'Measure Theory',
    fileName: 'measure.pdf',
    kind: 'pdf',
    url: '',
    sizeBytes: 1024,
  },
  {
    id: 'doc-2',
    folderId: 'course-1',
    subPath: 'Homework',
    title: 'HW1',
    fileName: 'hw1.pdf',
    kind: 'pdf',
    url: '',
    sizeBytes: 512,
  },
]

describe('folderHierarchy', () => {
  it('normalizes Windows/POSIX paths and validates reserved names', () => {
    expect(normalizeSubPath('Lectures\\\\Week1/./Notes/')).toBe('Lectures/Week1/Notes')
    expect(joinSubPath('Lectures', 'Week3')).toBe('Lectures/Week3')
    expect(isSameOrDescendantPath('Lectures/Week1/Sub', 'Lectures')).toBe(true)
    expect(isSameOrDescendantPath('Lectures2', 'Lectures')).toBe(false)

    expect(validateSegmentName('CON').ok).toBe(false)
    expect(validateSegmentName('a:b').ok).toBe(false)
    expect(validateSegmentName('Week 1').ok).toBe(true)
  })

  it('resolves unique sibling names case-insensitively', () => {
    expect(resolveUniqueName(['Notes', 'notes (2)'], 'Notes')).toBe('Notes (3)')
  })

  it('builds nested folder trees with accurate direct and rolled-up document counts', () => {
    const tree = buildFolderTree(sampleFolder, sampleDocs)
    const lectures = tree.find((n) => n.name === 'Lectures')
    expect(lectures?.totalDocCount).toBe(1)
    expect(lectures?.directDocCount).toBe(0)
    expect(lectures?.children.find((c) => c.name === 'Week1')?.directDocCount).toBe(1)
  })

  it('creates, moves, and deletes subfolders while remapping document paths safely', () => {
    const created = createSubfolderInState(
      [sampleFolder],
      sampleDocs,
      'course-1',
      'Lectures',
      'Week3',
    )
    expect(created.ok).toBe(true)
    if (created.ok) {
      expect(created.createdPath).toBe('Lectures/Week3')
    }

    const moved = moveSubfolderInState(
      [sampleFolder],
      sampleDocs,
      'course-1',
      'Lectures/Week1',
      'course-1',
      'Homework',
    )
    expect(moved.ok).toBe(true)
    if (moved.ok) {
      expect(moved.newSubPath).toBe('Homework/Week1')
      expect(moved.documents.find((d) => d.id === 'doc-1')?.subPath).toBe('Homework/Week1')
    }

    // Prevents moving a folder into its own descendant
    const cycle = moveSubfolderInState(
      [sampleFolder],
      sampleDocs,
      'course-1',
      'Lectures',
      'course-1',
      'Lectures/Week1',
    )
    expect(cycle.ok).toBe(false)

    const deleted = deleteSubfolderInState([sampleFolder], sampleDocs, 'course-1', 'Lectures')
    expect(deleted.ok).toBe(true)
    if (deleted.ok) {
      expect(deleted.removedDocIds).toEqual(['doc-1'])
      expect(remapPathAfterSubfolderDelete('Lectures/Week1', 'Lectures')).toBe('')
      expect(remapPathAfterSubfolderRename('Lectures/Week1/A', 'Lectures', 'Slides')).toBe(
        'Slides/Week1/A',
      )
    }
  })
})
