/**
 * 开发者 OAuth 2.0 接入应用管理状态编排。
 *
 * 错误文案由对应面板就地渲染，所有捕获的 {@link ApiError} 均标记为 `silent` 以抑制重复全局弹窗。
 */
import { ref } from 'vue'
import {
  deleteApplication,
  listApplications,
  registerApplication,
  rotateApplicationSecret,
  updateApplication,
  type ApplicationCredential,
  type DeveloperApplication
} from '../../features/user/api/developerApplications'
import { useAccountCollection } from './useAccountCollection'

export type DeveloperApplicationAction
  = | { kind: 'register', name: string, confidential: boolean, redirectUris: string[] }
    | { kind: 'update', id: string, name: string, redirectUris: string[] }
    | { kind: 'rotate' | 'delete', id: string }

export function useDeveloperApplications() {
  const credential = ref<ApplicationCredential | null>(null)
  const { items: applications, loading, saving, loadError, saveError, load, runWrite } = useAccountCollection<DeveloperApplication>({
    loadItems: listApplications,
    loadErrorKey: 'developer.loadFailed',
    onReset: () => {
      credential.value = null
    }
  })

  function save(action: DeveloperApplicationAction) {
    return runWrite(async (options) => {
      if (action.kind === 'register') {
        return registerApplication({
          name: action.name,
          confidential: action.confidential,
          redirectUris: action.redirectUris
        }, options)
      }
      if (action.kind === 'update') {
        await updateApplication(action.id, {
          name: action.name,
          redirectUris: action.redirectUris
        }, options)
        return null
      }
      if (action.kind === 'rotate') {
        return rotateApplicationSecret(action.id, options)
      }
      await deleteApplication(action.id, options)
      return null
    }, 'developer.saveFailed', (issued) => {
      if (action.kind !== 'update') {
        credential.value = issued
      }
    })
  }

  return { applications, credential, loading, saving, loadError, saveError, load, save }
}
