/**
 * 用户已授权的第三方/官方 OAuth 2.0 应用查询与整族撤销状态编排。
 */
import {
  listAuthorizedApplications,
  revokeAuthorizedApplication,
  type AuthorizedOAuthApplication
} from '../../features/user/api/oauthAuthorizations'
import { useAccountCollection } from './useAccountCollection'

export function useAuthorizedApplications() {
  const { items: authorizedApps, loading, saving, loadError, saveError, load, runWrite } = useAccountCollection<AuthorizedOAuthApplication>({
    loadItems: listAuthorizedApplications,
    loadErrorKey: 'developer.authorized.loadFailed'
  })

  function revoke(clientId: string) {
    return runWrite(
      options => revokeAuthorizedApplication(clientId, options),
      'developer.authorized.revokeFailed'
    )
  }

  return { authorizedApps, loading, saving, loadError, saveError, load, revoke }
}
