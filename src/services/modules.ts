import type { ModuleId } from '../types'

/**
 * Extensible Dashboard Module Registry.
 * Add new modules here to expose additional top-level pages on the Dashboard.
 */
export interface PortalModuleDefinition {
  id: ModuleId
  title: string
  tagline: string
  category: 'core' | 'extension'
  status: 'active' | 'planned'
  actionLabel: string
  iconName: 'folder' | 'manual' | 'settings' | 'network'
}

export const PORTAL_MODULES: PortalModuleDefinition[] = [
  {
    id: 'library',
    title: '学习笔记',
    tagline: '课程目录 · 多标签页阅读 · 划词翻译 · 原位注释',
    category: 'core',
    status: 'active',
    actionLabel: '开始学习',
    iconName: 'folder',
  },
  {
    id: 'manual',
    title: '使用手册',
    tagline: '功能介绍 · 支持格式 · 快捷键说明',
    category: 'core',
    status: 'active',
    actionLabel: '查阅手册',
    iconName: 'manual',
  },
  {
    id: 'settings',
    title: '系统设置',
    tagline: '导出目录 · 翻译与 OCR · 本地服务连接',
    category: 'core',
    status: 'active',
    actionLabel: '打开设置',
    iconName: 'settings',
  },
]
