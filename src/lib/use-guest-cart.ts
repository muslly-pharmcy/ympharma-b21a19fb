import { useSyncExternalStore } from 'react'
import {
  EMPTY_GUEST_LINES,
  getGuestLines,
  subscribeGuestLines,
} from './guest-cart-store'

export function useGuestCart() {
  return useSyncExternalStore(
    subscribeGuestLines,
    getGuestLines,
    () => EMPTY_GUEST_LINES,
  )
}
