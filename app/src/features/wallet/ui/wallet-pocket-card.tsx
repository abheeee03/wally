import { useStore } from '@nanostores/react'
import type { Address } from '@solana/kit'
import { useQuery } from '@tanstack/react-query'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { useToast } from 'heroui-native/toast'
import { useMemo, useState } from 'react'
import { Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native'
import { createMMKV } from 'react-native-mmkv'
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg'
import { useCSSVariable } from 'uniwind'

import { useWalletSummary } from '@/features/caretaker/data-access/use-wally-data'
import { $demoWalletEnabled, DEMO_TRENCH_WALLET_ADDRESS, setDemoWalletEnabled } from '@/features/caretaker/demo-wallet'
import { triggerTapHaptic } from '@/features/caretaker/lib/feedback'
import { useAppCluster } from '@/features/cluster/data-access/cluster-provider'
import { useHasSeekerGenesisToken } from '@/features/wallet/data-access/use-has-seeker-genesis-token'
import { $seekerSession } from '@/features/wallet/seeker-verification'
import {
  deriveWalletPocketPalette,
  formatCardDigits,
  formatPocketBalance,
  formatPocketPubkey,
  type WalletPocketCurrency,
} from '@/features/wallet/ui/wallet-pocket-utils'
import { formatError, isWalletConnectionCanceled } from '@/features/wallet/util/format-error'
import { resetWallyWidget } from '@/features/widget/sync-widget'

const CARD_HEIGHT = 256
const HIDDEN_STORAGE_KEY = 'wally:wallet-pocket-hidden'
const WALLET_LOGOUT_TOAST_ID = 'settings-wallet-logout-error'
const WALLET_CONNECT_TOAST_ID = 'settings-wallet-connect-error'

const storage = createMMKV({ id: 'wally' })

function readInitialHiddenState(): boolean {
  try {
    return storage.getBoolean(HIDDEN_STORAGE_KEY) ?? false
  } catch {
    return false
  }
}

function persistHiddenState(hidden: boolean): void {
  try {
    storage.set(HIDDEN_STORAGE_KEY, hidden)
  } catch {
    // Ignore storage write errors
  }
}

function LogoutIcon({ color = '#FFFFFF', size = 16 }: { color?: string; size?: number }) {
  return (
    <Svg fill="none" height={size} viewBox="0 0 24 24" width={size}>
      <Path
        d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"
        stroke={color}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={2}
      />
    </Svg>
  )
}

function ConnectWalletIcon({ color = '#FFFFFF', size = 16 }: { color?: string; size?: number }) {
  return (
    <Svg fill="none" height={size} viewBox="0 0 24 24" width={size}>
      <Path
        d="M19 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"
        stroke={color}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={1.9}
      />
      <Path
        d="M21 12a2 2 0 0 0-2-2h-4a2 2 0 0 0 0 4h4a2 2 0 0 0 2-2Z"
        stroke={color}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={1.9}
      />
    </Svg>
  )
}

function SwapCurrencyIcon({ color = '#FFFFFF', size = 18 }: { color?: string; size?: number }) {
  return (
    <Svg fill="none" height={size} viewBox="0 0 24 24" width={size}>
      <Path
        d="M17 3l3 3-3 3M4 10V8a2 2 0 0 1 2-2h14M7 21l-3-3 3-3M20 14v2a2 2 0 0 1-2 2H4"
        stroke={color}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={1.9}
      />
    </Svg>
  )
}

function EyeOffIcon({ color = '#FFFFFF', size = 18 }: { color?: string; size?: number }) {
  return (
    <Svg fill="none" height={size} viewBox="0 0 24 24" width={size}>
      <Path
        d="M9.88 9.88a3 3 0 1 0 4.24 4.24M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68M6.61 6.61A13.53 13.53 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61M2 2l20 20"
        stroke={color}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={1.9}
      />
    </Svg>
  )
}

function EyeOnIcon({ color = '#FFFFFF', size = 18 }: { color?: string; size?: number }) {
  return (
    <Svg fill="none" height={size} viewBox="0 0 24 24" width={size}>
      <Path
        d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7Z"
        stroke={color}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={1.9}
      />
      <Path
        d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z"
        stroke={color}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={1.9}
      />
    </Svg>
  )
}

export function WalletPocketCard() {
  const wallet = useMobileWallet()
  const { toast } = useToast()
  const { client, cluster } = useAppCluster()
  const { width: windowWidth } = useWindowDimensions()
  const accentColor = (useCSSVariable('--accent') as string) || '#02a9ef'

  const [cardWidth, setCardWidth] = useState(() => Math.max(280, windowWidth - 32))
  const [isBusy, setIsBusy] = useState(false)
  const [isHidden, setIsHidden] = useState<boolean>(readInitialHiddenState)
  const [currency, setCurrency] = useState<WalletPocketCurrency>('USD')

  const isDemoEnabled = useStore($demoWalletEnabled)
  const seekerSession = useStore($seekerSession)

  const connectedAccount = wallet.account
  const isConnected = Boolean(connectedAccount)
  const readAddress = connectedAccount
    ? String(connectedAccount.address)
    : isDemoEnabled
      ? DEMO_TRENCH_WALLET_ADDRESS
      : null

  const walletSummaryQuery = useWalletSummary(readAddress)
  const solBalanceQuery = useQuery({
    enabled: Boolean(readAddress),
    queryFn: async () => await client.rpc.getBalance(readAddress as Address, { commitment: 'confirmed' }).send(),
    queryKey: ['get-balance', cluster.id, cluster.url, readAddress],
    staleTime: 15_000,
  })
  const { data: hasOnChainSgt } = useHasSeekerGenesisToken((readAddress ?? DEMO_TRENCH_WALLET_ADDRESS) as Address)

  const isArcServerVerified =
    connectedAccount && seekerSession.activeAddress === connectedAccount.address.toString() && seekerSession.isSeeker
  const isSeekerVerified = Boolean(connectedAccount && (isArcServerVerified || hasOnChainSgt))

  const palette = useMemo(() => deriveWalletPocketPalette(accentColor), [accentColor])

  const nativeSolHolding = useMemo(
    () =>
      walletSummaryQuery.data?.holdings.find(
        (h) => h.symbol.toUpperCase() === 'SOL' || h.mint === 'So11111111111111111111111111111111111111112',
      ) ?? null,
    [walletSummaryQuery.data?.holdings],
  )

  const solBalance = useMemo(() => {
    if (solBalanceQuery.data?.value !== undefined) {
      return Number(solBalanceQuery.data.value) / 1_000_000_000
    }
    if (nativeSolHolding) {
      return nativeSolHolding.balance
    }
    return null
  }, [solBalanceQuery.data?.value, nativeSolHolding])

  const totalUsd = walletSummaryQuery.data?.totalValueUsd ?? null
  const activeAmount = currency === 'USD' ? totalUsd : solBalance
  const isBalanceLoading =
    currency === 'USD' ? walletSummaryQuery.isLoading : solBalanceQuery.isLoading && nativeSolHolding === null

  const formattedBalance = formatPocketBalance({
    amount: activeAmount,
    currency,
    hasAddress: Boolean(readAddress),
    isHidden,
    isLoading: isBalanceLoading,
  })

  const pubkeyText = formatPocketPubkey(readAddress, isHidden)
  const cardDigitsText = formatCardDigits(readAddress, isHidden)
  const walletNameText = isConnected ? connectedAccount?.label?.trim() || 'Solana' : isDemoEnabled ? 'Demo' : 'Wally'
  const walletStatusText = isConnected
    ? isSeekerVerified
      ? 'Seeker · Connected'
      : 'Connected Wallet'
    : isDemoEnabled
      ? 'Preview Wallet'
      : 'Not Connected'

  async function handleConnectWallet() {
    if (isBusy) return
    setIsBusy(true)
    try {
      toast.hide(WALLET_CONNECT_TOAST_ID)
      await wallet.connect()
      setDemoWalletEnabled(false)
    } catch (error) {
      const isCanceled = isWalletConnectionCanceled(error)
      toast.show({
        description: isCanceled
          ? 'The wallet connection request was dismissed before authorization completed.'
          : formatError(error),
        id: WALLET_CONNECT_TOAST_ID,
        label: isCanceled ? 'Wallet connection canceled' : 'Could not connect wallet',
        placement: 'bottom',
        variant: isCanceled ? 'warning' : 'danger',
      })
    } finally {
      setIsBusy(false)
    }
  }

  async function handleLogout() {
    if (isBusy) return
    setIsBusy(true)
    try {
      toast.hide(WALLET_LOGOUT_TOAST_ID)
      await wallet.disconnect()
      setDemoWalletEnabled(false)
      await resetWallyWidget()
    } catch (error) {
      toast.show({
        description: formatError(error),
        id: WALLET_LOGOUT_TOAST_ID,
        label: 'Could not log out wallet',
        placement: 'bottom',
        variant: 'danger',
      })
    } finally {
      setIsBusy(false)
    }
  }

  function handleToggleCurrency() {
    triggerTapHaptic()
    const nextCurrency: WalletPocketCurrency = currency === 'USD' ? 'SOL' : 'USD'
    setCurrency(nextCurrency)
    if (readAddress) {
      if (nextCurrency === 'USD') {
        void walletSummaryQuery.refetch()
      } else {
        void solBalanceQuery.refetch()
      }
    }
  }

  function handleToggleHidden() {
    triggerTapHaptic()
    setIsHidden((prev) => {
      const next = !prev
      persistHiddenState(next)
      return next
    })
  }

  const w = cardWidth
  const h = CARD_HEIGHT
  const lipY = 74
  const lipCtrlY = 108
  const bottomR = 26

  const pocketPath = `M 0 ${lipY} Q ${w / 2} ${lipCtrlY} ${w} ${lipY} L ${w} ${h - bottomR} A ${bottomR} ${bottomR} 0 0 1 ${w - bottomR} ${h} L ${bottomR} ${h} A ${bottomR} ${bottomR} 0 0 1 0 ${h - bottomR} Z`
  const stitchPath = `M 7 ${lipY + 7} Q ${w / 2} ${lipCtrlY + 7} ${w - 7} ${lipY + 7} L ${w - 7} ${h - bottomR} A ${bottomR - 7} ${bottomR - 7} 0 0 1 ${w - bottomR} ${h - 7} L ${bottomR} ${h - 7} A ${bottomR - 7} ${bottomR - 7} 0 0 1 7 ${h - bottomR} Z`
  const lipShadowPath = `M 16 ${lipY} Q ${w / 2} ${lipCtrlY} ${w - 16} ${lipY}`
  const lipHighlightPath = `M 1 ${lipY + 0.5} Q ${w / 2} ${lipCtrlY + 0.5} ${w - 1} ${lipY + 0.5}`

  return (
    <View
      onLayout={(event) => {
        const measured = Math.round(event.nativeEvent.layout.width)
        if (measured > 0 && measured !== cardWidth) {
          setCardWidth(measured)
        }
      }}
      style={[
        styles.container,
        Platform.OS === 'ios'
          ? {
              shadowColor: palette.shadowColor,
              shadowOffset: { width: 0, height: 10 },
              shadowOpacity: 0.24,
              shadowRadius: 18,
            }
          : null,
      ]}
    >
      <Svg height={h} style={StyleSheet.absoluteFill} width={w}>
        <Defs>
          <LinearGradient id="walletBackCardGrad" x1="0%" x2="100%" y1="0%" y2="100%">
            <Stop offset="0%" stopColor={palette.backCardTop} />
            <Stop offset="100%" stopColor={palette.backCardBottom} />
          </LinearGradient>
          <LinearGradient id="walletFrontCardGrad" x1="0%" x2="100%" y1="0%" y2="100%">
            <Stop offset="0%" stopColor={palette.frontCardTop} />
            <Stop offset="55%" stopColor={palette.frontCardMid} />
            <Stop offset="100%" stopColor={palette.frontCardBottom} />
          </LinearGradient>
          <LinearGradient id="walletPocketGrad" x1="50%" x2="50%" y1="0%" y2="100%">
            <Stop offset="0%" stopColor={palette.pocketTop} />
            <Stop offset="48%" stopColor={palette.pocketMid} />
            <Stop offset="100%" stopColor={palette.pocketBottom} />
          </LinearGradient>
        </Defs>

        {/* Back-most peeking card */}
        <Rect fill="url(#walletBackCardGrad)" height={76} rx={16} ry={16} width={Math.max(40, w - 64)} x={32} y={0} />

        {/* Outer wallet back-wall rim (visible at top-left & top-right shoulders) */}
        <Rect fill={palette.pocketRim} height={h - 50} rx={24} ry={24} width={w} x={0} y={50} />

        {/* Front peeking card */}
        <Rect
          fill="url(#walletFrontCardGrad)"
          height={122}
          rx={20}
          ry={20}
          width={Math.max(60, w - 32)}
          x={16}
          y={12}
        />
        <Rect
          fill="none"
          height={121}
          rx={19.5}
          ry={19.5}
          stroke="rgba(255, 255, 255, 0.45)"
          strokeWidth={1}
          width={Math.max(58, w - 33)}
          x={16.5}
          y={12.5}
        />

        {/* Soft pocket shadow cast upward onto front card */}
        <Path d={lipShadowPath} fill="none" stroke="rgba(2, 24, 48, 0.25)" strokeWidth={5} />

        {/* Front pocket body */}
        <Path d={pocketPath} fill="url(#walletPocketGrad)" />

        {/* Subtle lip highlight */}
        <Path d={lipHighlightPath} fill="none" stroke="rgba(255, 255, 255, 0.28)" strokeWidth={1} />

        {/* Dashed stitched perimeter */}
        <Path
          d={stitchPath}
          fill="none"
          stroke="rgba(255, 255, 255, 0.46)"
          strokeDasharray="4.5 4"
          strokeLinecap="round"
          strokeWidth={1.35}
        />
      </Svg>

      {/* Front Card Top Info (above the pocket dip) */}
      <View pointerEvents="none" style={styles.frontCardContent}>
        <View style={styles.frontCardRow}>
          <View style={styles.frontCardLeft}>
            <Text numberOfLines={1} style={[styles.cardPrimaryText, styles.cardTextShadow]}>
              {pubkeyText}
            </Text>
            <Text numberOfLines={1} style={[styles.cardSecondaryText, styles.cardTextShadow]}>
              {cardDigitsText}
            </Text>
          </View>

          <View style={styles.frontCardRight}>
            <Text numberOfLines={1} style={[styles.cardWalletTitle, styles.cardTextShadow]}>
              {walletNameText}
            </Text>
            <Text numberOfLines={1} style={[styles.cardSecondaryText, styles.cardTextShadow]}>
              {walletStatusText}
            </Text>
          </View>
        </View>
      </View>

      {/* Pocket Body Content */}
      <View style={styles.pocketContent}>
        <View>
          <Text style={styles.balanceLabel}>Total Balance</Text>
          <View style={styles.balanceRow}>
            <Text adjustsFontSizeToFit minimumFontScale={0.7} numberOfLines={1} style={styles.balanceValue}>
              {formattedBalance}
            </Text>
            <Text style={styles.balanceCurrency}>{currency}</Text>
          </View>
        </View>

        <View style={styles.actionsRow}>
          {isConnected ? (
            <Pressable
              accessibilityLabel="Logout wallet"
              accessibilityRole="button"
              disabled={isBusy}
              onPress={() => void handleLogout()}
              style={({ pressed }) => [styles.pillButton, { opacity: pressed || isBusy ? 0.72 : 1 }]}
            >
              <LogoutIcon color="#FFFFFF" size={16} />
              <Text style={styles.pillButtonText}>{isBusy ? 'Logging out...' : 'Logout'}</Text>
            </Pressable>
          ) : (
            <Pressable
              accessibilityLabel="Connect wallet"
              accessibilityRole="button"
              disabled={isBusy}
              onPress={() => void handleConnectWallet()}
              style={({ pressed }) => [styles.pillButton, { opacity: pressed || isBusy ? 0.72 : 1 }]}
            >
              <ConnectWalletIcon color="#FFFFFF" size={16} />
              <Text style={styles.pillButtonText}>{isBusy ? 'Connecting...' : 'Connect Wallet'}</Text>
            </Pressable>
          )}

          <View style={styles.circleButtonsGroup}>
            <Pressable
              accessibilityLabel={`Switch balance currency to ${currency === 'USD' ? 'SOL' : 'USD'}`}
              accessibilityRole="button"
              onPress={handleToggleCurrency}
              style={({ pressed }) => [styles.circleButton, { opacity: pressed ? 0.72 : 1 }]}
            >
              <SwapCurrencyIcon color="#FFFFFF" size={18} />
            </Pressable>

            <Pressable
              accessibilityLabel={isHidden ? 'Show wallet details' : 'Hide wallet details'}
              accessibilityRole="button"
              onPress={handleToggleHidden}
              style={({ pressed }) => [styles.circleButton, { opacity: pressed ? 0.72 : 1 }]}
            >
              {isHidden ? <EyeOnIcon color="#FFFFFF" size={18} /> : <EyeOffIcon color="#FFFFFF" size={18} />}
            </Pressable>
          </View>
        </View>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    height: CARD_HEIGHT,
    position: 'relative',
    width: '100%',
  },
  frontCardContent: {
    left: 16,
    paddingHorizontal: 18,
    paddingTop: 14,
    position: 'absolute',
    right: 16,
    top: 12,
  },
  frontCardRow: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    gap: 12,
    justifyContent: 'space-between',
  },
  frontCardLeft: {
    flexShrink: 0,
    gap: 3,
  },
  frontCardRight: {
    alignItems: 'flex-end',
    flex: 1,
    gap: 3,
  },
  cardPrimaryText: {
    color: '#FFFFFF',
    fontFamily: 'Manrope_700Bold',
    fontSize: 16,
    lineHeight: 20,
  },
  cardWalletTitle: {
    color: '#FFFFFF',
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 16,
    letterSpacing: 0.4,
    lineHeight: 20,
  },
  cardSecondaryText: {
    color: 'rgba(255, 255, 255, 0.88)',
    fontFamily: 'Manrope_500Medium',
    fontSize: 11.5,
    lineHeight: 15,
  },
  cardTextShadow: {
    textShadowColor: 'rgba(2, 50, 82, 0.25)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  pocketContent: {
    bottom: 20,
    justifyContent: 'space-between',
    left: 20,
    position: 'absolute',
    right: 20,
    top: 108,
  },
  balanceLabel: {
    color: 'rgba(255, 255, 255, 0.86)',
    fontFamily: 'Manrope_500Medium',
    fontSize: 13,
    lineHeight: 18,
  },
  balanceRow: {
    alignItems: 'baseline',
    flexDirection: 'row',
    gap: 8,
    marginTop: 4,
  },
  balanceValue: {
    color: '#FFFFFF',
    flexShrink: 1,
    fontFamily: 'Manrope_700Bold',
    fontSize: 31,
    letterSpacing: -0.6,
    lineHeight: 37,
  },
  balanceCurrency: {
    color: 'rgba(255, 255, 255, 0.82)',
    fontFamily: 'Manrope_600SemiBold',
    fontSize: 15,
    lineHeight: 20,
  },
  actionsRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  pillButton: {
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    borderColor: 'rgba(255, 255, 255, 0.24)',
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 8,
    height: 42,
    paddingHorizontal: 18,
  },
  pillButtonText: {
    color: '#FFFFFF',
    fontFamily: 'Manrope_600SemiBold',
    fontSize: 14,
  },
  circleButtonsGroup: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 10,
  },
  circleButton: {
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    borderColor: 'rgba(255, 255, 255, 0.24)',
    borderRadius: 21,
    borderWidth: 1,
    height: 42,
    justifyContent: 'center',
    width: 42,
  },
})
