import { useState } from '#imports'

export interface Md3ToastAction {
  label: string
  to?: string
  onClick?: () => void
}

export interface Md3ToastInput {
  title: string
  description?: string
  color?: string
  icon?: string
  action?: Md3ToastAction
}

export interface Md3Toast extends Md3ToastInput { id: number }

export function useToast() {
  const toasts = useState<Md3Toast[]>('md3-toasts', () => [])
  const sequence = useState<number>('md3-toast-sequence', () => 0)

  function add(input: Md3ToastInput) {
    // 可见期内按标题和描述去重，多个失败请求共享同一条提示。
    const duplicate = toasts.value.find(
      (toast: Md3Toast) => toast.title === input.title && toast.description === input.description
    )
    if (duplicate) return duplicate
    const toast = { ...input, id: ++sequence.value }
    toasts.value.push(toast)
    if (import.meta.client) window.setTimeout(() => remove(toast.id), 4200)
    return toast
  }

  function remove(id: number) {
    toasts.value = toasts.value.filter((toast: Md3Toast) => toast.id !== id)
  }

  return { toasts, add, remove }
}
