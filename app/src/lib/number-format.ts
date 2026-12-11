const LAMPORTS_PER_SOL_BIGINT = 1_000_000_000n

export interface ResolvedNumberFlowConfig {
  value: number
  format: Intl.NumberFormatOptions
  prefix?: string
  suffix?: string
}

export function sanitizeFiniteNumber(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Object.is(value, -0) ? 0 : value
}

export function resolveCompactUsdFlowProps(
  value: number,
  options?: {
    thresholdK?: number
    kDecimals?: number
    mDecimals?: number
    smallDecimals?: number
    signed?: boolean
    suffix?: string
  },
): ResolvedNumberFlowConfig {
  const safe = sanitizeFiniteNumber(value)
  const abs = Math.abs(safe)
  const thresholdK = options?.thresholdK ?? 1_000
  const mDecimals = options?.mDecimals ?? 2
  const kDecimals = options?.kDecimals ?? 1
  const smallDecimals = options?.smallDecimals ?? 2
  const signed = options?.signed ?? false
  const extraSuffix = options?.suffix ?? ''

  let displayValue = safe
  let decimals = smallDecimals
  let scaleSuffix = ''

  if (abs >= 1_000_000) {
    displayValue = safe / 1_000_000
    decimals = mDecimals
    scaleSuffix = 'M'
  } else if (abs >= thresholdK) {
    displayValue = safe / 1_000
    decimals = kDecimals
    scaleSuffix = 'K'
  }

  return {
    value: Object.is(displayValue, -0) ? 0 : displayValue,
    format: {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
      ...(signed ? { signDisplay: 'always' as const } : {}),
    },
    suffix: `${scaleSuffix}${extraSuffix}`,
  }
}

export function resolveUsdFlowProps(
  value: number,
  options?: {
    decimals?: number
    signed?: boolean
    suffix?: string
  },
): ResolvedNumberFlowConfig {
  const safe = sanitizeFiniteNumber(value)
  const decimals = options?.decimals ?? 2
  return {
    value: safe,
    format: {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
      ...(options?.signed ? { signDisplay: 'always' as const } : {}),
    },
    ...(options?.suffix ? { suffix: options.suffix } : {}),
  }
}

export function resolveTokenPriceFlowProps(price: number): ResolvedNumberFlowConfig {
  const safe = Math.max(0, sanitizeFiniteNumber(price))
  const decimals = safe >= 1 ? 2 : safe >= 0.01 ? 4 : 6
  return {
    value: safe,
    format: {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    },
  }
}

export function resolvePercentFlowProps(
  value: number,
  options?: {
    decimals?: number
    signed?: boolean
    suffix?: string
  },
): ResolvedNumberFlowConfig {
  const safe = sanitizeFiniteNumber(value)
  const decimals = options?.decimals ?? 1
  return {
    value: safe,
    format: {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
      ...(options?.signed ? { signDisplay: 'always' as const } : {}),
    },
    suffix: options?.suffix ?? '%',
  }
}

export function resolveSolFlowProps(
  value: number,
  options?: {
    decimals?: number
    suffix?: string
  },
): ResolvedNumberFlowConfig {
  const safe = sanitizeFiniteNumber(value)
  const decimals = options?.decimals ?? 3
  return {
    value: safe,
    format: {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    },
    suffix: options?.suffix ?? ' SOL',
  }
}

export function resolveLamportsSolFlowProps(lamports: bigint): ResolvedNumberFlowConfig {
  const abs = lamports < 0n ? -lamports : lamports
  const fractional = abs % LAMPORTS_PER_SOL_BIGINT
  const fractionalTrimmed = fractional === 0n ? '' : fractional.toString().padStart(9, '0').replace(/0+$/, '')
  const decimals = fractionalTrimmed.length

  return {
    value: Number(lamports) / 1_000_000_000,
    format: {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    },
    suffix: ' SOL',
  }
}

export type RelativeTimePart =
  { kind: 'label'; text: 'Recent' | 'Just now' } | { kind: 'animated'; value: number; suffix: string }

export function resolveRelativeTimeParts(iso: string, nowMs = Date.now()): RelativeTimePart {
  const timestamp = Date.parse(iso)
  if (!Number.isFinite(timestamp)) return { kind: 'label', text: 'Recent' }
  const diffSeconds = Math.max(0, Math.floor((nowMs - timestamp) / 1000))
  if (diffSeconds < 60) return { kind: 'label', text: 'Just now' }
  const diffMinutes = Math.floor(diffSeconds / 60)
  if (diffMinutes < 60) return { kind: 'animated', value: diffMinutes, suffix: 'm ago' }
  const diffHours = Math.floor(diffMinutes / 60)
  if (diffHours < 24) return { kind: 'animated', value: diffHours, suffix: 'h ago' }
  const diffDays = Math.floor(diffHours / 24)
  return { kind: 'animated', value: diffDays, suffix: 'd ago' }
}
