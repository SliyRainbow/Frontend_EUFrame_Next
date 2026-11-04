import { useState } from '#imports'

export interface Md3ToastInput {
  title: string
  description?: string
  color?: string
  icon?: string
}

export interface Md3Toast extends Md3ToastInput { id: number }

export type ToastObserver = (input: Md3ToastInput) => void

let sequence = 0
let observer: ToastObserver | null = null

export function setToastObserver(next: ToastObserver | null) {
  observer = next
}

export function useToast() {
  const toasts = useState<Md3Toast[]>('md3-toasts', () => [])

  function add(input: Md3ToastInput) {
    // observer 是"有人请求了 toast"的埋点，去重前通知，保持它能看到每一次请求。
    observer?.(input)
    // 同一条消息在可见期内重复请求时不再入队。后端不可用时，一个详情页会并发发出
    // 详情/评论/推荐/互动状态等多个请求，它们各失败一次就会叠出四五条一模一样的
    // "服务器开小差了"。这里按标题+描述去重，只保留先到的那条。
    const duplicate = toasts.value.find(
      (toast: Md3Toast) => toast.title === input.title && toast.description === input.description
    )
    if (duplicate) return duplicate
    const toast = { ...input, id: ++sequence }
    toasts.value.push(toast)
    if (import.meta.client) window.setTimeout(() => remove(toast.id), 4200)
    return toast
  }

  function remove(id: number) {
    toasts.value = toasts.value.filter((toast: Md3Toast) => toast.id !== id)
  }

  return { toasts, add, remove }
}
