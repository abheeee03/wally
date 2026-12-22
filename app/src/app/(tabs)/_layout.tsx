import { Tabs } from 'expo-router/js-tabs'
import { useCSSVariable } from 'uniwind'

import { AnimatedTabBar } from '@/features/shell/ui/animated-tab-bar'

export const unstable_settings = {
  initialRouteName: '(wallet)',
}

export default function TabsLayout() {
  const backgroundColor = useCSSVariable('--background') as string

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor },
        tabBarHideOnKeyboard: true,
      }}
      tabBar={(props) => <AnimatedTabBar {...props} />}
    >
      <Tabs.Screen
        name="(wallet)"
        options={{
          title: 'Home',
        }}
      />
      <Tabs.Screen
        name="insights"
        options={{
          title: 'Insights',
        }}
      />
      <Tabs.Screen
        name="battle"
        options={{
          title: 'Play',
        }}
      />
      <Tabs.Screen
        name="expressions"
        options={{
          href: null,
        }}
      />
      <Tabs.Screen
        name="tools"
        options={{
          href: null,
        }}
      />
      <Tabs.Screen
        name="customize"
        options={{
          title: 'Customize',
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: 'Settings',
        }}
      />
    </Tabs>
  )
}
