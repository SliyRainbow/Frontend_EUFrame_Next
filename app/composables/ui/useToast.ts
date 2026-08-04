import { useState } from '#imports'

export interface Md3ToastInput {
  title: string
  description?: string
  color?: string
  icon?: string
}

export interface Md3Toast extends Md3ToastInput { id: number }

let sequence = 0

export function useToast() {
  const toasts = useState<Md3Toast[]>('md3-toasts', () => [])

  function add(input: Md3ToastInput) {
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
