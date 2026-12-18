import { useState } from 'react'
import { RefreshCw } from 'lucide-react'
import {
  AI_PROVIDER_PRESETS,
  CUSTOM_MODEL_ID,
  CUSTOM_PROVIDER_ID,
  detectProviderPresetId,
  fetchProviderModels,
  getProviderPreset,
} from '../lib/modelPresets'

interface AiModelConfigFieldsProps {
  baseUrl: string
  model: string
  apiKey: string
  onChange: (patch: { baseUrl?: string; model?: string; apiKey?: string }) => void
  compact?: boolean
}

export function AiModelConfigFields({
  baseUrl,
  model,
  apiKey,
  onChange,
  compact = false,
}: AiModelConfigFieldsProps) {
  const detectedProviderId = detectProviderPresetId(baseUrl)
  const [forceCustomProvider, setForceCustomProvider] = useState(
    () => detectedProviderId === CUSTOM_PROVIDER_ID,
  )
  const [forceCustomModel, setForceCustomModel] = useState(false)
  const [fetchedModelsMap, setFetchedModelsMap] = useState<Record<string, string[]>>({})
  const [fetchingModels, setFetchingModels] = useState(false)
  const [fetchHint, setFetchHint] = useState<string>('')

  const activeProviderId =
    forceCustomProvider || detectedProviderId === CUSTOM_PROVIDER_ID
      ? CUSTOM_PROVIDER_ID
      : detectedProviderId
  const activePreset = getProviderPreset(activeProviderId)

  const cacheKey = baseUrl.trim().replace(/\/+$/, '').toLowerCase()
  const remoteModels = fetchedModelsMap[cacheKey]
  const modelOptions = remoteModels?.length ? remoteModels : (activePreset?.models ?? [])

  const modelMatchesList = modelOptions.includes(model.trim())
  const showCustomModelInput =
    modelOptions.length === 0 || forceCustomModel || !modelMatchesList

  const handleFetchModels = async () => {
    setFetchingModels(true)
    setFetchHint('')
    try {
      const list = await fetchProviderModels(baseUrl, apiKey)
      setFetchedModelsMap((prev) => ({ ...prev, [cacheKey]: list }))
      setForceCustomModel(false)
      if (!list.includes(model.trim()) && list[0]) {
        onChange({ model: list[0] })
      }
      setFetchHint(`已同步 ${list.length} 个可用模型`)
    } catch (err) {
      setFetchHint(err instanceof Error ? `拉取失败：${err.message}` : '拉取失败')
    } finally {
      setFetchingModels(false)
    }
  }

  const selectCls = compact
    ? 'w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-[11px] text-zinc-200 outline-none focus:border-zinc-600'
    : 'w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 outline-none focus:border-zinc-600'

  const inputCls = compact
    ? 'w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 font-mono text-[11px] text-zinc-200 placeholder-zinc-500 outline-none focus:border-zinc-600'
    : 'w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-xs text-zinc-100 placeholder-zinc-500 outline-none focus:border-zinc-600'

  const labelCls = compact
    ? 'mb-1 block text-[10.5px] text-zinc-400'
    : 'mb-1.5 block text-xs text-zinc-400'

  return (
    <div className={compact ? 'space-y-2' : 'space-y-3'}>
      <div className={compact ? 'space-y-2' : 'grid grid-cols-1 gap-3 sm:grid-cols-2'}>
        {/* Provider Preset Dropdown */}
        <div>
          <label className={labelCls}>服务商</label>
          <select
            value={activeProviderId}
            onChange={(e) => {
              const nextId = e.target.value
              setFetchHint('')
              if (nextId === CUSTOM_PROVIDER_ID) {
                setForceCustomProvider(true)
                return
              }
              const preset = getProviderPreset(nextId)
              if (!preset) return
              setForceCustomProvider(false)
              setForceCustomModel(false)
              onChange({
                baseUrl: preset.baseUrl,
                model: preset.models[0] ?? model,
              })
            }}
            className={selectCls}
          >
            {AI_PROVIDER_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
            <option value={CUSTOM_PROVIDER_ID}>自定义</option>
          </select>
        </div>

        {/* Model Dropdown + Live /models Fetch */}
        {modelOptions.length > 0 && (
          <div>
            <div className="flex items-center justify-between">
              <label className={labelCls}>模型</label>
              <button
                type="button"
                disabled={fetchingModels || !baseUrl.trim()}
                onClick={() => void handleFetchModels()}
                className="mb-1 inline-flex items-center gap-1 text-[10.5px] text-zinc-400 transition hover:text-zinc-200 disabled:opacity-35"
                title="从当前接口拉取实时可用模型列表"
              >
                <RefreshCw className={`h-2.5 w-2.5 ${fetchingModels ? 'animate-spin' : ''}`} />
                拉取列表
              </button>
            </div>
            <select
              value={showCustomModelInput ? CUSTOM_MODEL_ID : model.trim()}
              onChange={(e) => {
                const val = e.target.value
                if (val === CUSTOM_MODEL_ID) {
                  setForceCustomModel(true)
                  return
                }
                setForceCustomModel(false)
                onChange({ model: val })
              }}
              className={`${selectCls} font-mono`}
            >
              {modelOptions.map((id) => (
                <option key={id} value={id}>
                  {id}
                </option>
              ))}
              <option value={CUSTOM_MODEL_ID}>自定义</option>
            </select>
          </div>
        )}
      </div>

      {/* Custom Base URL (when Custom provider is selected) */}
      {activeProviderId === CUSTOM_PROVIDER_ID && (
        <div className={compact ? 'space-y-2' : 'grid grid-cols-1 gap-3 sm:grid-cols-2'}>
          <div>
            <label className={labelCls}>Base URL</label>
            <input
              value={baseUrl}
              onChange={(e) => onChange({ baseUrl: e.target.value })}
              placeholder="https://api.example.com/v1"
              className={inputCls}
            />
          </div>
          {modelOptions.length === 0 && (
            <div>
              <div className="flex items-center justify-between">
                <label className={labelCls}>模型</label>
                <button
                  type="button"
                  disabled={fetchingModels || !baseUrl.trim()}
                  onClick={() => void handleFetchModels()}
                  className="mb-1 inline-flex items-center gap-1 text-[10.5px] text-zinc-400 transition hover:text-zinc-200 disabled:opacity-35"
                  title="从当前接口拉取实时可用模型列表"
                >
                  <RefreshCw className={`h-2.5 w-2.5 ${fetchingModels ? 'animate-spin' : ''}`} />
                  拉取列表
                </button>
              </div>
              <input
                value={model}
                onChange={(e) => onChange({ model: e.target.value })}
                placeholder="输入模型 ID"
                className={inputCls}
              />
            </div>
          )}
        </div>
      )}

      {/* Custom Model ID Input (when list exists and user picked Custom) */}
      {modelOptions.length > 0 && showCustomModelInput && (
        <div>
          <label className={labelCls}>模型 ID</label>
          <input
            value={model}
            onChange={(e) => onChange({ model: e.target.value })}
            placeholder="输入完整模型 ID"
            className={inputCls}
          />
        </div>
      )}

      {/* Subtle Base URL & Fetch Feedback */}
      {(activePreset || fetchHint) && (
        <div className="flex items-center justify-between gap-2 text-[10.5px] text-zinc-500">
          {activePreset && <span className="truncate font-mono">{activePreset.baseUrl}</span>}
          {fetchHint && <span className="shrink-0 text-zinc-400">{fetchHint}</span>}
        </div>
      )}

      {/* API Key */}
      <div>
        <label className={labelCls}>API Key</label>
        <input
          type="password"
          value={apiKey}
          onChange={(e) => onChange({ apiKey: e.target.value })}
          placeholder={activePreset?.apiKeyPlaceholder || 'sk-...'}
          className={inputCls}
        />
      </div>
    </div>
  )
}
