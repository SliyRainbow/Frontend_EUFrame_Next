import { useState } from '#imports'

export interface CollectionPickerState {
  open: boolean
  sessionId: number
  articleId: string
  title: string
  apiBase?: string
}

export interface CollectionMembershipSyncPayload {
  collected: boolean
  collectionIds: string[]
}

export interface OpenCollectionPickerOptions {
  articleId: string
  title?: string
  apiBase?: string
  onMembershipChange?: (payload: CollectionMembershipSyncPayload) => void
}

type MembershipCallback = (payload: CollectionMembershipSyncPayload) => void

let nextSessionId = 1
const membershipCallbacks = new Map<number, MembershipCallback>()

function initialState(): CollectionPickerState {
  return {
    open: false,
    sessionId: 0,
    articleId: '',
    title: '',
    apiBase: undefined
  }
}

/**
 * 全站共用的作品收藏夹选择弹窗状态（按 Nuxt 请求实例隔离）。
 *
 * 供五类作品详情页点击收藏按钮时统一唤起；回调仅在客户端触发，不写入 SSR 载荷。
 */
export function useCollectionPicker() {
  const pickerState = useState<CollectionPickerState>('collection-picker', initialState)

  function openCollectionPicker(options: OpenCollectionPickerOptions) {
    const previousId = pickerState.value.sessionId
    if (previousId) membershipCallbacks.delete(previousId)

    const sessionId = nextSessionId++
    if (options.onMembershipChange) {
      membershipCallbacks.set(sessionId, options.onMembershipChange)
    }

    pickerState.value = {
      open: true,
      sessionId,
      articleId: options.articleId,
      title: options.title?.trim() ?? '',
      apiBase: options.apiBase
    }
  }

  function notifyMembershipChange(payload: CollectionMembershipSyncPayload) {
    const sessionId = pickerState.value.sessionId
    if (!sessionId) return
    membershipCallbacks.get(sessionId)?.(payload)
  }

  function closeCollectionPicker() {
    const sessionId = pickerState.value.sessionId
    if (sessionId) membershipCallbacks.delete(sessionId)
    if (!pickerState.value.open) return
    pickerState.value = initialState()
  }

  return {
    pickerState,
    openCollectionPicker,
    notifyMembershipChange,
    closeCollectionPicker
  }
}
