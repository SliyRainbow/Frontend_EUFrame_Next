/**
 * 表单错误状态与无障碍实时区域播报组合式函数。
 *
 * 统一维护表单错误文案、递增播报序号（供 FormErrorAlert 的 announcementKey 重复触发读屏播报）
 * 与失效字段集合，并提供静默 ApiError 的便捷错误展示助手。
 */
import { ref, shallowRef } from 'vue'
import { ApiError } from '../../services/http'
import { resolveErrorMessage, type MessageTranslator } from '../../utils/errorMessage'

export interface ShowApiErrorOptions {
  fallbackKey?: string
  rethrowNonApiError?: boolean
}

export function useFormErrorState<TField extends string = string>() {
  const error = ref('')
  const errorSequence = ref(0)
  const invalidFields = shallowRef<Set<TField>>(new Set())

  function clearFormError() {
    error.value = ''
    invalidFields.value = new Set()
  }

  function setFormError(message: string, fields: readonly TField[] = []) {
    error.value = message
    invalidFields.value = new Set(fields)
    errorSequence.value += 1
  }

  function isFieldInvalid(field: TField) {
    return Boolean(error.value) && invalidFields.value.has(field)
  }

  /**
   * 表单内 FormErrorAlert 已展示后端 message；标 silent 让全局钩子跳过 toast，避免重复。
   */
  function showApiError(
    err: unknown,
    fields: readonly TField[],
    t: MessageTranslator,
    options: ShowApiErrorOptions = {}
  ) {
    const { fallbackKey = 'feedback.error.default', rethrowNonApiError = true } = options
    if (err instanceof ApiError) {
      err.silent = true
    } else if (rethrowNonApiError) {
      throw err
    }
    setFormError(resolveErrorMessage(err, t, fallbackKey), fields)
  }

  return {
    error,
    errorSequence,
    invalidFields,
    clearFormError,
    setFormError,
    isFieldInvalid,
    showApiError
  }
}
