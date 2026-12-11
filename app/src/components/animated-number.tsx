import { useButton, buttonClassNames } from 'heroui-native/button'
import { useChip, chipClassNames } from 'heroui-native/chip'
import { NumberFlow, type NumberFlowProps } from 'number-flow-react-native'
import { useEffect, useMemo, useState } from 'react'
import { type StyleProp, StyleSheet, Text, type TextStyle } from 'react-native'
import { useCSSVariable, useResolveClassNames } from 'uniwind'

import {
  resolveCompactUsdFlowProps,
  resolveLamportsSolFlowProps,
  resolvePercentFlowProps,
  resolveRelativeTimeParts,
  resolveSolFlowProps,
  resolveTokenPriceFlowProps,
  resolveUsdFlowProps,
  sanitizeFiniteNumber,
} from '@/lib/number-format'

const MOUNT_ANIMATE_DELAY_MS = 120

export interface AnimatedNumberProps extends Omit<NumberFlowProps, 'style' | 'value'> {
  value: number
  className?: string
  style?: StyleProp<TextStyle>
  animateOnMount?: boolean
  initialValue?: number
}

export function AnimatedNumber({
  value,
  className = '',
  style,
  locales = 'en-US',
  animateOnMount = true,
  initialValue = 0,
  continuous = true,
  ...rest
}: AnimatedNumberProps) {
  const resolvedClassStyle = useResolveClassNames(className) as TextStyle
  const foregroundColor = useCSSVariable('--foreground') as string
  const safeValue = sanitizeFiniteNumber(value)
  const safeInitialValue = sanitizeFiniteNumber(initialValue)
  const shouldTriggerMountAnimation = animateOnMount && safeValue !== safeInitialValue
  const [hasMountedForAnimation, setHasMountedForAnimation] = useState(!shouldTriggerMountAnimation)

  useEffect(() => {
    if (!animateOnMount || hasMountedForAnimation) return
    let rafId: number | null = null
    let timerId: ReturnType<typeof setTimeout> | null = null
    rafId = requestAnimationFrame(() => {
      timerId = setTimeout(() => {
        setHasMountedForAnimation(true)
      }, MOUNT_ANIMATE_DELAY_MS)
    })
    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId)
      if (timerId !== null) clearTimeout(timerId)
    }
  }, [animateOnMount, hasMountedForAnimation])

  const mergedStyle = useMemo<TextStyle>(() => {
    const flattened = StyleSheet.flatten([resolvedClassStyle, style]) as TextStyle | undefined
    if (!flattened) {
      return {
        color: foregroundColor,
        fontFamily: 'Manrope_400Regular',
      }
    }
    const { lineHeight: _omitLineHeight, ...withoutLineHeight } = flattened
    return {
      color: foregroundColor,
      fontFamily: 'Manrope_400Regular',
      ...withoutLineHeight,
    }
  }, [resolvedClassStyle, style, foregroundColor])

  const displayValue = hasMountedForAnimation ? safeValue : safeInitialValue

  return <NumberFlow continuous={continuous} locales={locales} style={mergedStyle} value={displayValue} {...rest} />
}

export interface AnimatedUsdProps extends Omit<AnimatedNumberProps, 'format' | 'value'> {
  value: number
  compact?: boolean
  signed?: boolean
  decimals?: number
  thresholdK?: number
  kDecimals?: number
  mDecimals?: number
  smallDecimals?: number
}

export function AnimatedUsd({
  value,
  compact = false,
  signed = false,
  decimals = 2,
  thresholdK,
  kDecimals,
  mDecimals,
  smallDecimals,
  suffix,
  prefix,
  ...rest
}: AnimatedUsdProps) {
  const resolved = useMemo(
    () =>
      compact
        ? resolveCompactUsdFlowProps(value, {
            thresholdK,
            kDecimals,
            mDecimals,
            smallDecimals,
            signed,
            suffix,
          })
        : resolveUsdFlowProps(value, {
            decimals,
            signed,
            suffix,
          }),
    [value, compact, thresholdK, kDecimals, mDecimals, smallDecimals, signed, suffix, decimals],
  )

  return (
    <AnimatedNumber
      format={resolved.format}
      prefix={prefix ?? resolved.prefix}
      suffix={resolved.suffix}
      value={resolved.value}
      {...rest}
    />
  )
}

export function AnimatedTokenPrice({
  value,
  ...rest
}: Omit<AnimatedNumberProps, 'format' | 'value'> & { value: number }) {
  const resolved = useMemo(() => resolveTokenPriceFlowProps(value), [value])
  return <AnimatedNumber format={resolved.format} value={resolved.value} {...rest} />
}

export interface AnimatedPercentProps extends Omit<AnimatedNumberProps, 'format' | 'value'> {
  value: number
  decimals?: number
  signed?: boolean
}

export function AnimatedPercent({ value, decimals = 1, signed = false, suffix, ...rest }: AnimatedPercentProps) {
  const resolved = useMemo(
    () =>
      resolvePercentFlowProps(value, {
        decimals,
        signed,
        suffix,
      }),
    [value, decimals, signed, suffix],
  )

  return <AnimatedNumber format={resolved.format} suffix={resolved.suffix} value={resolved.value} {...rest} />
}

export interface AnimatedSolProps extends Omit<AnimatedNumberProps, 'format' | 'value'> {
  value: number
  decimals?: number
}

export function AnimatedSol({ value, decimals = 3, suffix, ...rest }: AnimatedSolProps) {
  const resolved = useMemo(
    () =>
      resolveSolFlowProps(value, {
        decimals,
        suffix,
      }),
    [value, decimals, suffix],
  )

  return <AnimatedNumber format={resolved.format} suffix={resolved.suffix} value={resolved.value} {...rest} />
}

export function AnimatedSolLamports({
  lamports,
  ...rest
}: Omit<AnimatedNumberProps, 'format' | 'value'> & { lamports: bigint }) {
  const resolved = useMemo(() => resolveLamportsSolFlowProps(lamports), [lamports])
  return <AnimatedNumber format={resolved.format} suffix={resolved.suffix} value={resolved.value} {...rest} />
}

export function AnimatedRelativeTime({
  iso,
  className = '',
  style,
  numberOfLines,
}: {
  iso: string
  className?: string
  style?: StyleProp<TextStyle>
  numberOfLines?: number
}) {
  const part = resolveRelativeTimeParts(iso)
  if (part.kind === 'label') {
    return (
      <Text className={className} numberOfLines={numberOfLines} style={style}>
        {part.text}
      </Text>
    )
  }

  return <AnimatedNumber className={className} style={style} suffix={part.suffix} value={part.value} />
}

export function ChipAnimatedNumber({ className = '', ...rest }: AnimatedNumberProps) {
  const { size, variant, color } = useChip()
  const labelClasses = chipClassNames.label({ size, variant, color, className })
  return <AnimatedNumber className={labelClasses} {...rest} />
}

export function ButtonAnimatedSol({ className = '', ...rest }: AnimatedSolProps) {
  const { size, variant } = useButton()
  const labelClasses = buttonClassNames.label({ size, variant, className })
  return <AnimatedSol className={labelClasses} {...rest} />
}
