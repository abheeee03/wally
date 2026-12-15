import { Button, type ButtonRootProps } from 'heroui-native/button'
import { Spinner } from 'heroui-native/spinner'
import { useToast } from 'heroui-native/toast'
import { useState, type PropsWithChildren } from 'react'

import { formatError, isWalletConnectionCanceled } from '@/features/wallet/util/format-error'

const WALLET_CONNECT_TOAST_ID = 'wallet-connect-error'

export function WalletUiConnectButton({
  children = 'Connect Wallet',
  className,
  connect,
  onConnected,
  size,
}: PropsWithChildren<{
  className?: string
  connect: () => Promise<unknown>
  onConnected?: () => void
  size?: ButtonRootProps['size']
}>) {
  const { toast } = useToast()
  const [isConnecting, setIsConnecting] = useState(false)

  async function handleConnect() {
    if (isConnecting) return
    setIsConnecting(true)
    try {
      toast.hide(WALLET_CONNECT_TOAST_ID)
      await connect()
      onConnected?.()
    } catch (error) {
      const isCanceled = isWalletConnectionCanceled(error)

      toast.show({
        actionLabel: 'Try again',
        description: isCanceled
          ? 'The wallet connection request was dismissed before authorization completed.'
          : formatError(error),
        duration: 'persistent',
        id: WALLET_CONNECT_TOAST_ID,
        label: isCanceled ? 'Wallet connection canceled' : 'Could not connect wallet',
        onActionPress: ({ hide }) => {
          hide(WALLET_CONNECT_TOAST_ID)
          void handleConnect()
        },
        placement: 'bottom',
        variant: isCanceled ? 'warning' : 'danger',
      })
    } finally {
      setIsConnecting(false)
    }
  }

  const labelContent =
    typeof children === 'string' || typeof children === 'number' ? <Button.Label>{children}</Button.Label> : children

  return (
    <Button className={className} isDisabled={isConnecting} size={size} onPress={() => void handleConnect()}>
      {isConnecting ? <Spinner color="#FFFFFF" size="sm" /> : null}
      {labelContent}
    </Button>
  )
}
