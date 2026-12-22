import { useRouter } from 'expo-router'

import { BattleScreen } from '@/features/battle/ui/battle-screen'

export default function DroneDefensePlayScreen() {
  const router = useRouter()
  return <BattleScreen onExit={() => router.back()} />
}
