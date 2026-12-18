import type { ModuleId } from '../types'

/**
 * Extensible Dashboard Module Registry.
 * Add new modules here to expose additional top-level pages on the Dashboard.
 */
export interface PortalModuleDefinition {
  id: ModuleId
  title: string
  tagline?: string
  category: 'core' | 'extension'
  status: 'active' | 'planned'
  actionLabel: string
  iconName: 'folder' | 'manual' | 'settings' | 'network'
}

export const PORTAL_MODULES: PortalModuleDefinition[] = [
  {
    id: 'library',
    title: '学习笔记',
    category: 'core',
    status: 'active',
    actionLabel: '进入',
    iconName: 'folder',
  },
  {
    id: 'manual',
    title: '使用手册',
    category: 'core',
    status: 'active',
    actionLabel: '查阅',
    iconName: 'manual',
  },
  {
    id: 'settings',
    title: '系统设置',
    category: 'core',
    status: 'active',
    actionLabel: '打开',
    iconName: 'settings',
  },
]
