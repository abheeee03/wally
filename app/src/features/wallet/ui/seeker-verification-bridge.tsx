import { useStore } from '@nanostores/react'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { useRouter } from 'expo-router'
import { useToast } from 'heroui-native/toast'
import { useEffect, useRef } from 'react'

import { $demoWalletEnabled } from '@/features/caretaker/demo-wallet'
import { setArcUnlocked } from '@/features/caretaker/wally-appearance'
import {
  syncSeekerEntitlementForWallet,
  verifyWalletSeekerOwnership,
} from '@/features/wallet/seeker-verification'

const SEEKER_UNLOCK_TOAST_ID = 'wally-seeker-arc-unlocked'
const POST_ONBOARDING_VERIFY_DELAY_MS = 450
const AUTH_CACHE_HYDRATION_GRACE_MS = 1200

/**
 * Watches wallet onboarding/disconnect transitions so Seeker Genesis Token
 * verification runs automatically after a real wallet connects, unlocking Arc
 * exclusively for verified Seeker holders.
 */
export function SeekerVerificationBridge() {
  const router = useRouter()
  const wallet = useMobileWallet()
  const isDemoEnabled = useStore($demoWalletEnabled)
  const { toast } = useToast()

  const activeAddress = wallet.account ? String(wallet.account.address) : null
  const activeAddressRef = useRef<string | null>(null)

  const hadConnectedWalletRef = useRef(false)
  const sessionPromptedAddressesRef = useRef(new Set<string>())

  useEffect(() => {
    activeAddressRef.current = activeAddress
    if (!activeAddress) {
      // Immediately clear active session so UI shows Arc locked when disconnected or in Demo mode.
      const shouldLockImmediately = hadConnectedWalletRef.current || isDemoEnabled
      syncSeekerEntitlementForWallet(null, { lockSkinIfDisconnected: shouldLockImmediately })

      if (hadConnectedWalletRef.current) {
        hadConnectedWalletRef.current = false
        return
      }

      if (isDemoEnabled) {
        return
      }

      // Wait briefly on initial cold start for AsyncStorage MWA cache hydration before resetting saved 'arc'.
      const hydrationTimer = setTimeout(() => {
        if (!activeAddressRef.current) {
          setArcUnlocked(false)
        }
      }, AUTH_CACHE_HYDRATION_GRACE_MS)

      return () => {
        clearTimeout(hydrationTimer)
      }
    }

    hadConnectedWalletRef.current = true
    const session = syncSeekerEntitlementForWallet(activeAddress)

    if (session.status !== 'unverified' || sessionPromptedAddressesRef.current.has(activeAddress)) {
      return
    }

    let cancelled = false
    const timer = setTimeout(() => {
      if (cancelled || activeAddressRef.current !== activeAddress) return
      sessionPromptedAddressesRef.current.add(activeAddress)

      void verifyWalletSeekerOwnership({
        address: activeAddress,
        signIn: wallet.signIn,
        isCurrentWallet: () => !cancelled && activeAddressRef.current === activeAddress,
      }).then((result) => {
        if (cancelled || activeAddressRef.current !== activeAddress) return
        if (result.isSeeker) {
          toast.show({
            id: SEEKER_UNLOCK_TOAST_ID,
            label: 'Seeker Verified · Arc Unlocked',
            description: 'Your Seeker Genesis Token unlocked the exclusive Arc skin.',
            actionLabel: 'Customize',
            duration: 'persistent',
            placement: 'bottom',
            variant: 'success',
            onActionPress: ({ hide }) => {
              hide(SEEKER_UNLOCK_TOAST_ID)
              router.push('/customize')
            },
          })
        }
      })
    }, POST_ONBOARDING_VERIFY_DELAY_MS)

    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [activeAddress, isDemoEnabled, router, toast, wallet.signIn])

  return null
}
