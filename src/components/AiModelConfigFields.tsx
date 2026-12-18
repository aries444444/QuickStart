import { useState } from 'react'
import {
  AI_PROVIDER_PRESETS,
  CUSTOM_MODEL_ID,
  CUSTOM_PROVIDER_ID,
  detectProviderPresetId,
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

  const activeProviderId =
    forceCustomProvider || detectedProviderId === CUSTOM_PROVIDER_ID
      ? CUSTOM_PROVIDER_ID
      : detectedProviderId
  const activePreset = getProviderPreset(activeProviderId)

  const modelMatchesPreset = Boolean(activePreset?.models.some((m) => m.id === model.trim()))
  const showCustomModelInput =
    activeProviderId === CUSTOM_PROVIDER_ID || forceCustomModel || !modelMatchesPreset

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
        {/* Provider / Base URL Preset Dropdown */}
        <div>
          <label className={labelCls}>模型平台</label>
          <select
            value={activeProviderId}
            onChange={(e) => {
              const nextId = e.target.value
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
                model: preset.models[0]?.id ?? model,
              })
            }}
            className={selectCls}
          >
            {AI_PROVIDER_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
            <option value={CUSTOM_PROVIDER_ID}>自定义 (Custom URL)...</option>
          </select>
        </div>

        {/* Model Preset Dropdown (when using a built-in provider) */}
        {activePreset && (
          <div>
            <label className={labelCls}>模型名称</label>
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
              className={selectCls}
            >
              {activePreset.models.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
              <option value={CUSTOM_MODEL_ID}>自定义模型名...</option>
            </select>
          </div>
        )}
      </div>

      {/* Custom Base URL input (only shown when Custom provider is selected) */}
      {activeProviderId === CUSTOM_PROVIDER_ID && (
        <div className={compact ? 'space-y-2' : 'grid grid-cols-1 gap-3 sm:grid-cols-2'}>
          <div>
            <label className={labelCls}>自定义 Base URL</label>
            <input
              value={baseUrl}
              onChange={(e) => onChange({ baseUrl: e.target.value })}
              placeholder="https://api.example.com/v1"
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>自定义模型名</label>
            <input
              value={model}
              onChange={(e) => onChange({ model: e.target.value })}
              placeholder="如 gpt-4o-mini / gemini-2.5-flash"
              className={inputCls}
            />
          </div>
        </div>
      )}

      {/* Custom Model input (when built-in provider is chosen, but user picked Custom Model) */}
      {activePreset && showCustomModelInput && (
        <div>
          <label className={labelCls}>自定义模型名</label>
          <input
            value={model}
            onChange={(e) => onChange({ model: e.target.value })}
            placeholder="输入该平台支持的模型 ID"
            className={inputCls}
          />
        </div>
      )}

      {/* Subtle Base URL indicator for built-in presets */}
      {activePreset && (
        <div className="truncate font-mono text-[10.5px] text-zinc-500">
          接口地址：{activePreset.baseUrl}
        </div>
      )}

      {/* API Key */}
      <div>
        <label className={labelCls}>API Key</label>
        <input
          type="password"
          value={apiKey}
          onChange={(e) => onChange({ apiKey: e.target.value })}
          placeholder={activePreset?.apiKeyPlaceholder || 'API Key (sk-...)'}
          className={inputCls}
        />
      </div>
    </div>
  )
}
