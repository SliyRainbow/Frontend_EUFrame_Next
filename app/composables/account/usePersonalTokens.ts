/**
 * 个人访问令牌（PAT）列表加载、一次性签发回显与吊销状态编排。
 */
import { ref } from 'vue'
import {
  issuePersonalToken,
  listPersonalTokens,
  revokePersonalToken,
  type IssuedPersonalAccessToken,
  type PersonalAccessToken
} from '../../features/user/api/personalTokens'
import { useAccountCollection } from './useAccountCollection'

export function usePersonalTokens() {
  const issuedToken = ref<IssuedPersonalAccessToken | null>(null)
  const { items: tokens, loading, saving, loadError, saveError, load, runWrite } = useAccountCollection<PersonalAccessToken>({
    loadItems: listPersonalTokens,
    loadErrorKey: 'developer.tokens.loadFailed',
    onReset: () => {
      issuedToken.value = null
    }
  })

  function issue(name: string, expiresInDays: number) {
    return runWrite(
      options => issuePersonalToken({ name, expiresInDays }, options),
      'developer.tokens.saveFailed',
      (created) => {
        issuedToken.value = created
      }
    )
  }

  function revoke(id: string) {
    return runWrite(
      options => revokePersonalToken(id, options),
      'developer.tokens.saveFailed',
      () => {
        if (issuedToken.value?.id === id) issuedToken.value = null
      }
    )
  }

  return { tokens, issuedToken, loading, saving, loadError, saveError, load, issue, revoke }
}
