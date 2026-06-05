import { ref } from 'vue'

export type AuthDialogMode = 'login' | 'register' | 'forgot-password'

const isAuthDialogOpen = ref(false)
const authDialogMode = ref<AuthDialogMode>('login')

export function useAuthDialog() {
  function openAuthDialog(mode: AuthDialogMode = 'login') {
    authDialogMode.value = mode
    isAuthDialogOpen.value = true
  }

  function switchAuthDialogMode(mode: AuthDialogMode) {
    authDialogMode.value = mode
  }

  function closeAuthDialog() {
    isAuthDialogOpen.value = false
    authDialogMode.value = 'login'
  }

  return {
    isAuthDialogOpen,
    authDialogMode,
    openAuthDialog,
    switchAuthDialogMode,
    closeAuthDialog
  }
}
