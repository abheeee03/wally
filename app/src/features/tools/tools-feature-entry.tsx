import { Link } from 'expo-router'
import { Card } from 'heroui-native/card'
import { Pressable, View } from 'react-native'

import { DuotoneIcon, type DuotoneIconName, DuotoneNextIcon } from '@/components/icons/duotone'
import { useCSSVariable } from 'uniwind'
import { ShellUiPage } from '@/features/shell/ui/shell-ui-page'

type ToolItem = {
  description: string
  href: `/tools/${string}`
  icon: DuotoneIconName
  id: string
  summary: string
  title: string
}

const toolItems = [
  {
    description: 'Run the example wallet requests for signing in, signing messages, and sending transactions.',
    href: '/tools/wallet-actions',
    icon: 'wallet',
    id: 'wallet-actions',
    summary: 'Wallet examples for signing in, signing messages, and sending transactions.',
    title: 'Wallet actions',
  },
] as const satisfies readonly ToolItem[]

export function ToolsFeatureEntry() {
  const [foregroundColor, mutedColor] = useCSSVariable(['--foreground', '--muted']) as [string, string]

  return (
    <ShellUiPage>
      {toolItems.map((item) => (
        <Link asChild href={item.href} key={item.id}>
          <Pressable accessibilityRole="button">
            <Card className="gap-2 p-5">
              <View className="flex-row items-center gap-2">
                <DuotoneIcon color={foregroundColor} name={item.icon} size={22} />
                <Card.Title className="flex-1 text-xl font-bold">{item.title}</Card.Title>
                <DuotoneNextIcon color={mutedColor} size={18} />
              </View>
              <Card.Description className="leading-relaxed">{item.description}</Card.Description>
            </Card>
          </Pressable>
        </Link>
      ))}
    </ShellUiPage>
  )
}
