import { Button } from 'heroui-native/button'
import { Card } from 'heroui-native/card'
import { Chip } from 'heroui-native/chip'
import { useEffect, useState } from 'react'
import { Text, View } from 'react-native'

import { AnimatedNumber } from '@/components/animated-number'
import { triggerChipHaptic, triggerTapHaptic, useWallyAudio } from '@/features/caretaker/lib/feedback'
import type { WallyMood } from '@/features/caretaker/types'
import { type FaceFeatureOverride, Wally3DView } from '@/features/caretaker/ui/wally-3d-view'
import {
  formatAnimationLabel,
  isPixelClip,
  pickReactionAnimation,
  shouldShowMouth,
  shouldShowTears,
  WALLY_LEGACY_ANIMATION_NAMES,
  WALLY_PIXEL_ANIMATION_NAMES,
  type WallyAnimationName,
} from '@/features/caretaker/wally-animation'
import { ShellUiPage } from '@/features/shell/ui/shell-ui-page'

const DEMO_CYCLE: WallyAnimationName[] = [
  'Wally_Hello',
  'Mixamo_Happy_Idle',
  'Mixamo_Excited',
  'Mixamo_Silly_Dancing',
  'Mixamo_Twist_Dance',
  'Mixamo_Hook_Punch',
  'Mixamo_Nervously_Look_Around',
  'Mixamo_Sad_Idle',
  'Idle',
]

const CLASSIC_DISPLAY_ANIMS = WALLY_LEGACY_ANIMATION_NAMES.filter((anim) => anim !== 'Sleep' && anim !== 'WakeUp')

const MOOD_PRESETS: { mood: WallyMood; anim: WallyAnimationName; label: string }[] = [
  { mood: 'happy', anim: 'Mixamo_Happy_Idle', label: 'Happy' },
  { mood: 'alert', anim: 'Mixamo_Nervously_Look_Around', label: 'Alert' },
  { mood: 'worried', anim: 'Mixamo_Sad_Idle', label: 'Worried' },
  { mood: 'sleeping', anim: 'Wally_Idle', label: 'Calm' },
  { mood: 'celebrating', anim: 'Mixamo_Excited', label: 'Celebrating' },
]

export default function ExpressionsScreen() {
  const { playTapSound } = useWallyAudio()

  const [selectedAnim, setSelectedAnim] = useState<WallyAnimationName>('Wally_Hello')
  const [selectedMood, setSelectedMood] = useState<WallyMood>('happy')
  const [mouthOverride, setMouthOverride] = useState<FaceFeatureOverride>('auto')
  const [tearsOverride, setTearsOverride] = useState<FaceFeatureOverride>('auto')
  const [questionFace, setQuestionFace] = useState(false)
  const [isAutoCycling, setIsAutoCycling] = useState(false)
  const [tapCount, setTapCount] = useState(0)
  const [oneShotTrigger, setOneShotTrigger] = useState<{
    name: WallyAnimationName
    nonce: number
  } | null>(null)

  useEffect(() => {
    if (!isAutoCycling) return
    const timer = setInterval(() => {
      setSelectedAnim((prev) => {
        const idx = DEMO_CYCLE.indexOf(prev)
        return DEMO_CYCLE[(idx + 1) % DEMO_CYCLE.length]!
      })
    }, 3000)
    return () => clearInterval(timer)
  }, [isAutoCycling])

  function handleSelectAnim(anim: WallyAnimationName) {
    setIsAutoCycling(false)
    if (anim === 'WakeUp') {
      const next = tapCount + 1
      setTapCount(next)
      setSelectedAnim('Idle')
      setOneShotTrigger({ name: 'WakeUp', nonce: next })
    } else {
      setSelectedAnim(anim)
    }
    triggerChipHaptic()
  }

  function handleTapWally() {
    const next = tapCount + 1
    setTapCount(next)
    setOneShotTrigger({ name: pickReactionAnimation(next), nonce: next })
    triggerTapHaptic()
    playTapSound()
  }

  const isPixel = isPixelClip(selectedAnim)
  const mouthActive = mouthOverride === 'show' || (mouthOverride === 'auto' && shouldShowMouth(selectedAnim))
  const tearsActive = tearsOverride === 'show' || (tearsOverride === 'auto' && shouldShowTears(selectedAnim))

  return (
    <ShellUiPage>
      <Wally3DView
        animationName={selectedAnim}
        mood={selectedMood}
        mouthOverride={mouthOverride}
        onPressWally={handleTapWally}
        oneShotTrigger={oneShotTrigger}
        questionFace={questionFace}
        tearsOverride={tearsOverride}
      />

      <Card className="gap-3 p-4">
        <View className="flex-row items-center justify-between gap-2">
          <View className="flex-row gap-2">
            <Chip color={isPixel ? 'accent' : 'default'} size="sm" variant="soft">
              <Chip.Label>{isPixel ? 'Face: Pixel LED' : 'Face: Classic'}</Chip.Label>
            </Chip>
            {!isPixel ? (
              <>
                <Chip color={mouthActive ? 'success' : 'default'} size="sm" variant="soft">
                  <Chip.Label>{`Mouth: ${mouthActive ? 'On' : 'Off'}`}</Chip.Label>
                </Chip>
                <Chip color={tearsActive ? 'accent' : 'default'} size="sm" variant="soft">
                  <Chip.Label>{`Tears: ${tearsActive ? 'On' : 'Off'}`}</Chip.Label>
                </Chip>
              </>
            ) : null}
          </View>
          <Button
            onPress={() => {
              triggerChipHaptic()
              setIsAutoCycling((prev) => !prev)
            }}
            size="sm"
            variant={isAutoCycling ? 'primary' : 'outline'}
          >
            <Button.Label>{isAutoCycling ? 'Stop Cycle' : 'Auto Cycle'}</Button.Label>
          </Button>
        </View>

        <View className="flex-row gap-2">
          <Button
            className="flex-1"
            onPress={() => {
              triggerChipHaptic()
              setMouthOverride((prev) => (prev === 'auto' ? 'hide' : prev === 'hide' ? 'show' : 'auto'))
            }}
            size="sm"
            variant="outline"
          >
            <Button.Label>{`Mouth: ${mouthOverride}`}</Button.Label>
          </Button>
          <Button
            className="flex-1"
            onPress={() => {
              triggerChipHaptic()
              setTearsOverride((prev) => (prev === 'auto' ? 'hide' : prev === 'hide' ? 'show' : 'auto'))
            }}
            size="sm"
            variant="outline"
          >
            <Button.Label>{`Tears: ${tearsOverride}`}</Button.Label>
          </Button>
          <Button
            className="flex-1"
            onPress={() => {
              triggerChipHaptic()
              setQuestionFace((prev) => !prev)
            }}
            size="sm"
            variant={questionFace ? 'primary' : 'outline'}
          >
            <Button.Label>{questionFace ? 'Face: ?' : 'Face: Eyes'}</Button.Label>
          </Button>
        </View>
      </Card>

      <Card className="gap-3 p-4">
        <View className="flex-row items-center">
          <Text className="text-sm font-bold text-foreground">Pixel-LED Animations (</Text>
          <AnimatedNumber
            className="text-sm font-bold text-foreground"
            format={{ maximumFractionDigits: 0 }}
            value={WALLY_PIXEL_ANIMATION_NAMES.length}
          />
          <Text className="text-sm font-bold text-foreground">)</Text>
        </View>
        <View className="flex-row flex-wrap gap-2">
          {WALLY_PIXEL_ANIMATION_NAMES.map((anim) => {
            const isSelected = selectedAnim === anim
            return (
              <Button
                key={anim}
                onPress={() => handleSelectAnim(anim)}
                size="sm"
                variant={isSelected ? 'primary' : 'outline'}
              >
                <Button.Label>{formatAnimationLabel(anim)}</Button.Label>
              </Button>
            )
          })}
        </View>
      </Card>

      <Card className="gap-3 p-4">
        <View className="flex-row items-center">
          <Text className="text-sm font-bold text-foreground">Classic Animations (</Text>
          <AnimatedNumber
            className="text-sm font-bold text-foreground"
            format={{ maximumFractionDigits: 0 }}
            value={CLASSIC_DISPLAY_ANIMS.length}
          />
          <Text className="text-sm font-bold text-foreground">)</Text>
        </View>
        <View className="flex-row flex-wrap gap-2">
          {CLASSIC_DISPLAY_ANIMS.map((anim) => {
            const isSelected = selectedAnim === anim
            return (
              <Button
                key={anim}
                onPress={() => handleSelectAnim(anim)}
                size="sm"
                variant={isSelected ? 'primary' : 'outline'}
              >
                <Button.Label>{anim}</Button.Label>
              </Button>
            )
          })}
        </View>
      </Card>

      <Card className="gap-3 p-4">
        <Text className="text-sm font-bold text-foreground">Mood Glow Presets</Text>
        <View className="flex-row flex-wrap gap-2">
          {MOOD_PRESETS.map((preset) => {
            const isSelected = selectedMood === preset.mood && selectedAnim === preset.anim
            return (
              <Button
                key={preset.mood}
                onPress={() => {
                  setIsAutoCycling(false)
                  setSelectedMood(preset.mood)
                  setSelectedAnim(preset.anim)
                  triggerChipHaptic()
                }}
                size="sm"
                variant={isSelected ? 'primary' : 'outline'}
              >
                <Button.Label>{preset.label}</Button.Label>
              </Button>
            )
          })}
        </View>
      </Card>
    </ShellUiPage>
  )
}
