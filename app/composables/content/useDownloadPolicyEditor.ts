import { computed, toValue, type ComputedRef, type MaybeRefOrGetter } from 'vue'
import { useI18n } from '#imports'
import {
  DOWNLOAD_POLICIES,
  isDownloadPolicy,
  resolveAssetDownloadPolicy,
  type ContentDownloadSettings,
  type DownloadPolicy
} from '../../features/content/model/downloadSettings'

export interface DownloadPolicyOption {
  value: DownloadPolicy
  label: string
}

export type BatchDownloadPolicyValue = DownloadPolicy | 'MIXED'

export interface UseDownloadPolicyEditorOptions {
  /** 当前作品的下载权限配置源（通常为 `() => props.downloadSettings`）。 */
  settings: MaybeRefOrGetter<ContentDownloadSettings | undefined>
  /** 单个资产下载策略变更回调。 */
  onUpdate: (assetId: string, policy: DownloadPolicy) => void
  /** 可选的批量下载策略变更回调（例如图集一键批量设置）。 */
  onBatchUpdate?: (assetIds: string[], policy: DownloadPolicy) => void
}

export interface DownloadPolicyEditor {
  downloadOptions: ComputedRef<DownloadPolicyOption[]>
  policyOf: (assetId: string | undefined) => DownloadPolicy
  setPolicy: (assetId: string | undefined, next: string) => void
  resolveBatchPolicy: (assetIds: readonly (string | undefined)[]) => BatchDownloadPolicyValue
  setBatchPolicy: (assetIds: readonly (string | undefined)[], next: string) => void
}

/**
 * 作品编辑器内共用的资源下载策略辅助逻辑：
 * 统一提供多语言策略选项、单资源策略解析与校验后的单条/批量更新派发。
 */
export function useDownloadPolicyEditor(options: UseDownloadPolicyEditorOptions): DownloadPolicyEditor {
  const { t } = useI18n()

  const downloadOptions = computed<DownloadPolicyOption[]>(() => DOWNLOAD_POLICIES.map(value => ({
    value,
    label: t(`download.settings.policies.${value}`)
  })))

  function policyOf(assetId: string | undefined): DownloadPolicy {
    return resolveAssetDownloadPolicy(toValue(options.settings), assetId)
  }

  function setPolicy(assetId: string | undefined, next: string): void {
    if (assetId && isDownloadPolicy(next)) {
      options.onUpdate(assetId, next)
    }
  }

  function resolveBatchPolicy(assetIds: readonly (string | undefined)[]): BatchDownloadPolicyValue {
    if (!assetIds.length) return 'ALLOW'
    const first = policyOf(assetIds[0])
    return assetIds.every(assetId => policyOf(assetId) === first) ? first : 'MIXED'
  }

  function setBatchPolicy(assetIds: readonly (string | undefined)[], next: string): void {
    if (!options.onBatchUpdate || !isDownloadPolicy(next) || !assetIds.length) return
    const validIds = assetIds.filter((assetId): assetId is string => Boolean(assetId))
    if (!validIds.length) return
    options.onBatchUpdate(validIds, next)
  }

  return {
    downloadOptions,
    policyOf,
    setPolicy,
    resolveBatchPolicy,
    setBatchPolicy
  }
}
