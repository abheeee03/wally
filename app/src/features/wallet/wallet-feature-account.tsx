import { Account } from '@wallet-ui/react-native-kit'
import { Card } from 'heroui-native/card'
import { Chip } from 'heroui-native/chip'
import { useToast } from 'heroui-native/toast'
import { useState } from 'react'
import { Pressable, View } from 'react-native'

import { DuotoneBackIcon, DuotoneWalletIcon } from '@/components/icons/duotone'
import { useCSSVariable } from 'uniwind'
import { useStore } from '@nanostores/react'
import { useGetPrimarySkrDomain } from '@/features/wallet/data-access/use-get-primary-skr-domain'
import { useHasSeekerGenesisToken } from '@/features/wallet/data-access/use-has-seeker-genesis-token'
import { $seekerSession } from '@/features/wallet/seeker-verification'
import { ellipsify } from '@/features/wallet/util/ellipsify'
import { formatError } from '@/features/wallet/util/format-error'
import { resetWallyWidget } from '@/features/widget/sync-widget'

const WALLET_DISCONNECT_TOAST_ID = 'wallet-disconnect-error'

export function WalletFeatureAccount({ account, disconnect }: { account: Account; disconnect: () => Promise<void> }) {
  const label = account.label ?? 'Mobile wallet'
  const foregroundColor = useCSSVariable('--foreground') as string
  const { toast } = useToast()
  const [isDisconnecting, setIsDisconnecting] = useState(false)
  const { data: skrDomain } = useGetPrimarySkrDomain(account.address)
  const { data: hasOnChainSgt } = useHasSeekerGenesisToken(account.address)
  const seekerSession = useStore($seekerSession)
  const isArcServerVerified = seekerSession.activeAddress === account.address.toString() && seekerSession.isSeeker
  const isSeekerVerified = isArcServerVerified || hasOnChainSgt

  async function handleDisconnect() {
    if (isDisconnecting) {
      return
    }

    setIsDisconnecting(true)
    try {
      toast.hide(WALLET_DISCONNECT_TOAST_ID)
      await disconnect()
      await resetWallyWidget()
    } catch (error) {
      toast.show({
        description: formatError(error),
        id: WALLET_DISCONNECT_TOAST_ID,
        label: 'Could not disconnect wallet',
        placement: 'bottom',
        variant: 'danger',
      })
    } finally {
      setIsDisconnecting(false)
    }
  }

  return (
    <Card className="gap-2 p-5">
      <View className="flex-row items-center gap-2">
        <DuotoneWalletIcon color={foregroundColor} size={22} />
        <Card.Title className="flex-1 text-xl font-bold">{label}</Card.Title>
        <Pressable
          accessibilityLabel="Disconnect wallet"
          accessibilityRole="button"
          className="items-center justify-center rounded-full"
          disabled={isDisconnecting}
          onPress={() => void handleDisconnect()}
        >
          <DuotoneBackIcon color={foregroundColor} size={18} />
        </Pressable>
      </View>
      <Card.Description className="leading-relaxed">
        {skrDomain ? `${skrDomain} · ${ellipsify(account.address)}` : ellipsify(account.address)}
      </Card.Description>
      {isSeekerVerified ? (
        <Chip className="self-start" color="success" size="sm" variant="soft">
          {isArcServerVerified ? 'Seeker verified · Arc unlocked' : 'Seeker verified'}
        </Chip>
      ) : null}
    </Card>
  )
}
