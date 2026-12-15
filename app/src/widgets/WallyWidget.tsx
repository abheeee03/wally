'use no memo'

import React from 'react'
import { FlexWidget, type HexColor, ImageWidget, type ImageWidgetSource, TextWidget } from 'react-native-android-widget'

import type { WallyMood } from '@/features/caretaker/types'
import {
  resolveWidgetHealthScore,
  resolveWidgetPose,
  resolveWidgetShortMessage,
  WALLY_POSE_IMAGES,
  type ResolvedWidgetPose,
} from '@/features/widget/widget-poses'
import type { WidgetData, WidgetPrefs } from '@/features/widget/widget-storage'

const MOOD_ACCENTS: Record<WallyMood, HexColor> = {
  happy: '#14F195',
  celebrating: '#38BDF8',
  alert: '#F59E0B',
  worried: '#F43F5E',
  sleeping: '#64748B',
}

const POSE_BORDER_COLORS: Record<ResolvedWidgetPose, HexColor> = {
  happy: '#173A2D',
  celebrating: '#1A364B',
  alert: '#453010',
  worried: '#4B1B26',
}

const MOOD_LABELS: Record<WallyMood, string> = {
  happy: 'Healthy',
  celebrating: 'Hyped',
  alert: 'Alert',
  worried: 'Risk',
  sleeping: 'Calm',
}

function getFearGreedBadgeColor(value: number | null): HexColor {
  if (value === null) return '#22252C'
  if (value <= 30) return '#F43F5E'
  if (value < 55) return '#F59E0B'
  return '#14F195'
}

export function WallyWidget({ data, prefs }: { data: WidgetData; prefs: WidgetPrefs }) {
  const effectivePose = resolveWidgetPose(data.mood, prefs.wallyPose)
  const poseImage = WALLY_POSE_IMAGES[effectivePose] as ImageWidgetSource
  const moodAccent = MOOD_ACCENTS[data.mood] ?? '#14F195'
  const poseBorderColor = POSE_BORDER_COLORS[effectivePose]

  const maskedValue = '$••••'
  const portfolioText = prefs.privacyMode ? maskedValue : data.portfolioUsd
  const pnlText = prefs.privacyMode ? maskedValue : data.pnlText
  const shortMessage = resolveWidgetShortMessage(data)

  const healthScore = resolveWidgetHealthScore(data)
  const filledFlex = Math.max(8, Math.min(100, healthScore))
  const remainingFlex = Math.max(0, 100 - filledFlex)

  const rentIsClaimable = data.trappedRentSol !== '—' && Number.parseFloat(data.trappedRentSol) > 0
  const hasBottomVitals = data.connected && (prefs.showTrappedRent || prefs.showPoolSafety || prefs.showMarketPulse)
  const fgBadgeColor = getFearGreedBadgeColor(data.fearGreedValue)
  const fgTextDark = data.fearGreedValue !== null && data.fearGreedValue >= 55

  return (
    <FlexWidget
      accessibilityLabel="Wally Caretaker Widget"
      clickAction="OPEN_APP"
      style={{
        height: 'match_parent',
        width: 'match_parent',
        backgroundColor: '#050608',
        borderRadius: 26,
        borderWidth: 1.5,
        borderColor: '#1E2128',
        padding: 11,
        flexDirection: 'row',
        alignItems: 'center',
        flexGap: 11,
      }}
    >
      {/* Left Card: Wally Face Render + Health Score & Identity */}
      <FlexWidget
        clickAction="OPEN_APP"
        style={{
          width: 106,
          height: 'match_parent',
          backgroundGradient: {
            from: '#181A21',
            to: '#0D0E12',
            orientation: 'TOP_BOTTOM',
          },
          borderRadius: 20,
          borderWidth: 1,
          borderColor: poseBorderColor,
          paddingHorizontal: 8,
          paddingVertical: 9,
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <ImageWidget image={poseImage} imageHeight={74} imageWidth={74} resizeMode="contain" />

        <FlexWidget
          style={{
            width: 'match_parent',
            flexDirection: 'column',
            alignItems: 'center',
            flexGap: 1,
          }}
        >
          <TextWidget
            maxLines={1}
            style={{
              color: '#FFFFFF',
              fontSize: 15,
              fontWeight: 'bold',
            }}
            text={data.connected ? `${healthScore}/100` : 'Wally'}
            truncate="END"
          />
          <TextWidget
            maxLines={1}
            style={{
              color: data.connected ? moodAccent : '#8D93A0',
              fontSize: 10,
              fontWeight: '600',
            }}
            text={data.connected ? `${MOOD_LABELS[data.mood]} · ${data.displayName}` : 'Tap to wake'}
            truncate="END"
          />
        </FlexWidget>
      </FlexWidget>

      {/* Right Column: Hero Portfolio/PnL + Glowing Health Bar + Tappable Caretaker Vitals */}
      <FlexWidget
        style={{
          flex: 1,
          width: 0,
          height: 'match_parent',
          flexDirection: 'column',
          justifyContent: 'space-between',
          flexGap: 6,
        }}
      >
        {/* Top Section: Portfolio + PnL + Glowing Wallet Health Bar + Wally Quip */}
        <FlexWidget
          clickAction="OPEN_URI"
          clickActionData={{ uri: 'wally://portfolio' }}
          style={{
            width: 'match_parent',
            flexDirection: 'column',
            flexGap: 5,
          }}
        >
          <FlexWidget
            style={{
              width: 'match_parent',
              flexDirection: 'row',
              alignItems: 'flex-end',
              flexGap: 5,
            }}
          >
            {!data.connected ? (
              <TextWidget
                maxLines={1}
                style={{
                  color: '#FFFFFF',
                  fontSize: 22,
                  fontWeight: 'bold',
                }}
                text="$0.00"
              />
            ) : null}

            {!data.connected ? (
              <TextWidget
                maxLines={1}
                style={{
                  color: '#7C8290',
                  fontSize: 12,
                  fontWeight: '500',
                  marginBottom: 3,
                }}
                text="/ Connect wallet"
                truncate="END"
              />
            ) : null}

            {data.connected && prefs.showPortfolio ? (
              <TextWidget
                maxLines={1}
                style={{
                  color: '#FFFFFF',
                  fontSize: 23,
                  fontWeight: 'bold',
                }}
                text={portfolioText}
              />
            ) : null}

            {data.connected && prefs.showPnl ? (
              <TextWidget
                maxLines={1}
                style={{
                  color: prefs.privacyMode ? '#7C8290' : data.pnlPositive ? '#14F195' : '#FB7185',
                  fontSize: prefs.showPortfolio ? 12 : 21,
                  fontWeight: '600',
                  marginBottom: prefs.showPortfolio ? 3 : 0,
                }}
                text={prefs.showPortfolio ? `/ ${pnlText}` : pnlText}
              />
            ) : null}

            {data.connected && !prefs.showPortfolio && !prefs.showPnl ? (
              <TextWidget
                maxLines={1}
                style={{
                  color: '#FFFFFF',
                  fontSize: 17,
                  fontWeight: 'bold',
                }}
                text={data.displayName}
                truncate="END"
              />
            ) : null}
          </FlexWidget>

          {/* Thick Glowing Wallet Health Progress Bar */}
          <FlexWidget
            style={{
              width: 'match_parent',
              height: 14,
              borderRadius: 999,
              backgroundColor: '#191B20',
              flexDirection: 'row',
              alignItems: 'center',
              overflow: 'hidden',
            }}
          >
            <FlexWidget
              style={{
                flex: filledFlex,
                width: remainingFlex > 0 ? 0 : 'match_parent',
                height: 14,
                borderRadius: 999,
                backgroundGradient: data.connected
                  ? {
                      from: '#FFFFFF',
                      to: '#D5DCE6',
                      orientation: 'TOP_BOTTOM',
                    }
                  : {
                      from: '#323642',
                      to: '#262933',
                      orientation: 'TOP_BOTTOM',
                    },
              }}
            />
            {remainingFlex > 0 ? (
              <FlexWidget
                style={{
                  flex: remainingFlex,
                  width: 0,
                  height: 14,
                }}
              />
            ) : null}
          </FlexWidget>

          {prefs.showWallyMessage ? (
            <TextWidget
              maxLines={1}
              style={{
                color: '#9BA1AE',
                fontSize: 10,
                fontWeight: '500',
              }}
              text={data.connected ? shortMessage : 'Sweep trapped SOL & guard thin pools'}
              truncate="END"
            />
          ) : null}
        </FlexWidget>

        {/* Bottom Dark Pill Card: Tappable CoinGecko & Solana Vitals (Rent, Pool Safety, F&G) */}
        {hasBottomVitals ? (
          <FlexWidget
            style={{
              width: 'match_parent',
              backgroundColor: '#121317',
              borderRadius: 17,
              borderWidth: 1,
              borderColor: '#1E2026',
              paddingHorizontal: 12,
              paddingVertical: 7,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            {prefs.showTrappedRent ? (
              <FlexWidget
                clickAction="OPEN_URI"
                clickActionData={{ uri: 'wally://reclaim' }}
                style={{
                  flexDirection: 'column',
                  alignItems: 'center',
                  flexGap: 3,
                }}
              >
                <FlexWidget
                  style={{
                    width: 22,
                    height: 22,
                    borderRadius: 11,
                    backgroundColor: rentIsClaimable ? '#14F195' : '#22252C',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <TextWidget
                    style={{
                      color: rentIsClaimable ? '#042F1E' : '#94A3B8',
                      fontSize: 11,
                      fontWeight: 'bold',
                    }}
                    text={rentIsClaimable ? '+' : '✓'}
                  />
                </FlexWidget>
                <TextWidget
                  style={{
                    color: rentIsClaimable ? '#14F195' : '#94A3B8',
                    fontSize: 9,
                    fontWeight: 'bold',
                  }}
                  text={rentIsClaimable ? `+${data.trappedRentSol} SOL` : '0 Rent'}
                />
              </FlexWidget>
            ) : null}

            {prefs.showPoolSafety ? (
              <FlexWidget
                clickAction="OPEN_URI"
                clickActionData={{ uri: 'wally://portfolio' }}
                style={{
                  flexDirection: 'column',
                  alignItems: 'center',
                  flexGap: 3,
                }}
              >
                <FlexWidget
                  style={{
                    width: 22,
                    height: 22,
                    borderRadius: 11,
                    backgroundColor: data.poolSafe ? '#14F195' : '#F43F5E',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <TextWidget
                    style={{
                      color: data.poolSafe ? '#042F1E' : '#FFFFFF',
                      fontSize: 10,
                      fontWeight: 'bold',
                    }}
                    text={data.poolSafe ? '✓' : '!'}
                  />
                </FlexWidget>
                <TextWidget
                  style={{
                    color: data.poolSafe ? '#E2E8F0' : '#FB7185',
                    fontSize: 9,
                    fontWeight: 'bold',
                  }}
                  text={data.poolSafetyText}
                />
              </FlexWidget>
            ) : null}

            {prefs.showMarketPulse ? (
              <FlexWidget
                clickAction="OPEN_URI"
                clickActionData={{ uri: 'wally://insights' }}
                style={{
                  flexDirection: 'column',
                  alignItems: 'center',
                  flexGap: 3,
                }}
              >
                <FlexWidget
                  style={{
                    width: 22,
                    height: 22,
                    borderRadius: 11,
                    backgroundColor: fgBadgeColor,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <TextWidget
                    style={{
                      color: fgTextDark ? '#042F1E' : '#FFFFFF',
                      fontSize: 9,
                      fontWeight: 'bold',
                    }}
                    text={data.fearGreedValue !== null ? String(data.fearGreedValue) : '—'}
                  />
                </FlexWidget>
                <TextWidget
                  style={{
                    color: '#CBD5E1',
                    fontSize: 9,
                    fontWeight: '600',
                  }}
                  text={data.fearGreedLabel}
                />
              </FlexWidget>
            ) : null}
          </FlexWidget>
        ) : (
          <FlexWidget
            style={{
              width: 'match_parent',
              backgroundColor: '#121317',
              borderRadius: 17,
              borderWidth: 1,
              borderColor: '#1E2026',
              paddingHorizontal: 10,
              paddingVertical: 10,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <TextWidget
              maxLines={1}
              style={{
                color: '#8D93A0',
                fontSize: 10,
                fontWeight: '500',
              }}
              text={data.connected ? 'Customize vitals in Settings' : 'Tap to connect wallet or Demo mode'}
              truncate="END"
            />
          </FlexWidget>
        )}
      </FlexWidget>
    </FlexWidget>
  )
}
