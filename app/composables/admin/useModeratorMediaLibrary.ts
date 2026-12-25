import { computed, ref, toValue, type InjectionKey, type MaybeRefOrGetter } from 'vue'
import { useI18n } from '#imports'
import type {
  MediaAssetLibraryPurpose,
  MediaAssetLibraryScopeOption
} from '../../components/content/editor/MediaAssetLibraryDialog.vue'
import type { MediaAssetCatalogLoader } from '../media/useMediaAssetCatalog'
import {
  fetchReviewMediaLibrary,
  type ReviewMediaScope
} from '../../features/content/api/review'
import type { MediaAssetKind, MediaAssetSummary } from '../../features/media/model/asset'
import { siteImageSrc } from '../../features/content/editor/richTextImage'

export interface ModeratorPickedMediaAsset {
  assetId: string
  filename: string
  kind: MediaAssetKind
  previewUrl?: string
}

export interface ModeratorLibrarySingleRequest {
  kinds?: readonly MediaAssetKind[]
  usedIds?: readonly string[]
  title?: string
  onSelect: (asset: ModeratorPickedMediaAsset) => void
}

export interface ModeratorLibraryMultipleRequest {
  kinds?: readonly MediaAssetKind[]
  usedIds?: readonly string[]
  title?: string
  max?: number
  onSelectMany: (assets: ModeratorPickedMediaAsset[]) => void
}

export interface ModeratorMediaPicker {
  pickSingle: (request: ModeratorLibrarySingleRequest) => void
  pickMultiple: (request: ModeratorLibraryMultipleRequest) => void
}

export const MODERATOR_MEDIA_PICKER_KEY: InjectionKey<ModeratorMediaPicker> = Symbol('ModeratorMediaPicker')

function toPickedAsset(asset: MediaAssetSummary): ModeratorPickedMediaAsset {
  return {
    assetId: asset.id,
    filename: asset.originalFilename || `#${asset.id}`,
    kind: asset.kind,
    ...(asset.kind === 'IMAGE' ? { previewUrl: siteImageSrc(asset.id) } : {})
  }
}

/**
 * 审核员原位修订工作区共享媒体库选材控制器：
 * 统一绑定当前稿件 ID 并通过 `GET /api/v1/admin/content/{id}/media` 提供「原作者作品素材」与「我的工作媒体库」双域安全选取。
 */
export function useModeratorMediaLibrary(options: {
  articleId: MaybeRefOrGetter<string>
  authorName: MaybeRefOrGetter<string>
  onAssetPicked?: (asset: ModeratorPickedMediaAsset) => void
  fetchLibrary?: typeof fetchReviewMediaLibrary
}) {
  const { t } = useI18n()
  const open = ref(false)
  const kinds = ref<readonly MediaAssetKind[] | undefined>(undefined)
  const multiple = ref(false)
  const max = ref(Number.POSITIVE_INFINITY)
  const usedIds = ref<readonly string[]>([])
  const purpose = ref<MediaAssetLibraryPurpose>('select')
  const titleOverride = ref<string | undefined>(undefined)

  let singleHandler: ((asset: ModeratorPickedMediaAsset) => void) | null = null
  let multiHandler: ((assets: ModeratorPickedMediaAsset[]) => void) | null = null

  const scopes = computed<readonly MediaAssetLibraryScopeOption[]>(() => [
    {
      value: 'AUTHOR',
      label: t('admin.content.review.moderatorEditor.mediaLibrary.scopeAuthor', {
        author: toValue(options.authorName)
      }),
      hint: t('admin.content.review.moderatorEditor.mediaLibrary.scopeAuthorHint')
    },
    {
      value: 'SELF',
      label: t('admin.content.review.moderatorEditor.mediaLibrary.scopeSelf'),
      hint: t('admin.content.review.moderatorEditor.mediaLibrary.scopeSelfHint')
    }
  ])

  const loader: MediaAssetCatalogLoader = async (query, context) => {
    const fetchFn = options.fetchLibrary ?? fetchReviewMediaLibrary
    const scope: ReviewMediaScope = query.scope === 'SELF' ? 'SELF' : 'AUTHOR'
    return fetchFn(toValue(options.articleId), {
      scope,
      kinds: query.kinds,
      keyword: query.keyword,
      cursor: query.cursor,
      size: query.size
    }, {
      apiBase: context.apiBase,
      signal: context.signal,
      ...(context.fetcher ? { fetcher: context.fetcher } : {})
    })
  }

  function pickSingle(request: ModeratorLibrarySingleRequest): void {
    kinds.value = request.kinds
    usedIds.value = request.usedIds ?? []
    multiple.value = false
    max.value = Number.POSITIVE_INFINITY
    purpose.value = 'select'
    titleOverride.value = request.title
    singleHandler = request.onSelect
    multiHandler = null
    open.value = true
  }

  function pickMultiple(request: ModeratorLibraryMultipleRequest): void {
    kinds.value = request.kinds
    usedIds.value = request.usedIds ?? []
    multiple.value = true
    max.value = request.max ?? Number.POSITIVE_INFINITY
    purpose.value = 'add'
    titleOverride.value = request.title
    multiHandler = request.onSelectMany
    singleHandler = null
    open.value = true
  }

  function onSelect(asset: MediaAssetSummary): void {
    const picked = toPickedAsset(asset)
    options.onAssetPicked?.(picked)
    const handler = singleHandler
    singleHandler = null
    handler?.(picked)
  }

  function onSelectMany(assets: MediaAssetSummary[]): void {
    const pickedList = assets.map(toPickedAsset)
    for (const item of pickedList) {
      options.onAssetPicked?.(item)
    }
    const handler = multiHandler
    multiHandler = null
    handler?.(pickedList)
  }

  return {
    open,
    kinds,
    multiple,
    max,
    usedIds,
    purpose,
    titleOverride,
    scopes,
    loader,
    picker: {
      pickSingle,
      pickMultiple
    } satisfies ModeratorMediaPicker,
    onSelect,
    onSelectMany
  }
}
