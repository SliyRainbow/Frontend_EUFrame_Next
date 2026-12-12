import { defineStore } from 'pinia'
import type { SignInCalendarVO, SignInResultVO } from '../features/user/api/growth'

export interface CheckInState {
  calendar: SignInCalendarVO | null
  pending: boolean
  error: unknown
  lastResult: SignInResultVO | null
  initializedUserId: string | null
}

export const useCheckInStore = defineStore('check-in', {
  state: (): CheckInState => ({
    calendar: null,
    pending: false,
    error: null,
    lastResult: null,
    initializedUserId: null
  }),

  getters: {
    canSignIn: state => Boolean(state.calendar) && !state.calendar!.signedToday
  },

  actions: {
    resetForAccount() {
      this.$reset()
    },

    applyOptimisticSignIn(result: SignInResultVO) {
      const current = this.calendar
      if (!current) return
      const today = new Date()
      if (today.getFullYear() !== current.year || today.getMonth() + 1 !== current.month) return
      const day = today.getDate()
      const signedDays = current.signedDays.includes(day)
        ? current.signedDays
        : [...current.signedDays, day].sort((a, b) => a - b)
      this.calendar = {
        ...current,
        signedDays,
        signedToday: true,
        continueDays: result.continueDays
      }
    }
  }
})
