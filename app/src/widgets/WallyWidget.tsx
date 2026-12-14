'use no memo'

import React from 'react'
import { FlexWidget, type HexColor, ImageWidget, type ImageWidgetSource, TextWidget } from 'react-native-android-widget'

import type { WallyMood } from '@/features/caretaker/types'
import {
  resolveWidgetPose,
  resolveWidgetShortMessage,
  WALLY_POSE_IMAGES,
  type ResolvedWidgetPose,
} from '@/features/widget/widget-poses'
import type { WidgetData, WidgetPrefs } from '@/features/widget/widget-storage'

const MOOD_COLORS: Record<WallyMood, HexColor> = {
  happy: '#14F195',
  celebrating: '#38BDF8',
  alert: '#F59E0B',
  worried: '#EF4444',
  sleeping: '#64748B',
}

const POSE_BORDER_COLORS: Record<ResolvedWidgetPose, HexColor> = {
  happy: '#144234',
  celebrating: '#123A52',
  alert: '#4A310B',
  worried: '#4C141B',
}

const MOOD_LABELS: Record<WallyMood, string> = {
  happy: 'Healthy',
  celebrating: 'Hyped',
  alert: 'Alert',
  worried: 'Risk',
  sleeping: 'Calm',
}

function formatUpdatedClock(iso: string): string {
  if (!iso) return 'Live'
  const ts = Date.parse(iso)
  if (!Number.isFinite(ts)) return 'Live'
  const d = new Date(ts)
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  return `${hh}:${mm}`
}

export function WallyWidget({ data, prefs }: { data: WidgetData; prefs: WidgetPrefs }) {
  const effectivePose = resolveWidgetPose(data.mood, prefs.wallyPose)
  const poseImage = WALLY_POSE_IMAGES[effectivePose] as ImageWidgetSource
  const moodColor = prefs.wallyPose !== 'auto' ? MOOD_COLORS[effectivePose] : (MOOD_COLORS[data.mood] ?? '#14F195')
  const poseBorderColor = POSE_BORDER_COLORS[effectivePose]

  const maskedValue = '$••••'
  const portfolioText = prefs.privacyMode ? maskedValue : data.portfolioUsd
  const pnlText = prefs.privacyMode ? maskedValue : data.pnlText
  const shortMessage = resolveWidgetShortMessage(data)

  const hasHeroNumbers = data.connected && (prefs.showPortfolio || prefs.showPnl)
  const hasBottomPills = data.connected && (prefs.showTrappedRent || prefs.showPoolSafety || prefs.showMarketPulse)
  const rentIsClaimable = data.trappedRentSol !== '—' && Number.parseFloat(data.trappedRentSol) > 0

  return (
    <FlexWidget
      accessibilityLabel="Wally Caretaker Widget"
      clickAction="OPEN_APP"
      style={{
        height: 'match_parent',
        width: 'match_parent',
        backgroundColor: '#000000',
        borderRadius: 24,
        borderWidth: 1,
        borderColor: '#1E222A',
        padding: 12,
        flexDirection: 'column',
        justifyContent: 'space-between',
        flexGap: 8,
      }}
    >
      {/* Top OLED Header Row (WattsOn / Nothing modular style) */}
      <FlexWidget
        style={{
          width: 'match_parent',
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <FlexWidget
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            flexGap: 7,
          }}
        >
          <FlexWidget
            style={{
              width: 10,
              height: 10,
              borderRadius: 999,
              backgroundColor: moodColor,
            }}
          />
          <TextWidget
            style={{
              color: '#F8FAFC',
              fontSize: 12,
              fontWeight: 'bold',
              letterSpacing: 1.0,
            }}
            text="WALLY"
          />
          <FlexWidget
            style={{
              backgroundColor: '#11141B',
              borderRadius: 999,
              borderWidth: 1,
              borderColor: '#1F242E',
              paddingHorizontal: 7,
              paddingVertical: 2,
            }}
          >
            <TextWidget
              style={{
                color: moodColor,
                fontSize: 9,
                fontWeight: 'bold',
              }}
              text={data.connected ? MOOD_LABELS[data.mood] : 'Idle'}
            />
          </FlexWidget>
        </FlexWidget>

        <FlexWidget
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            flexGap: 6,
          }}
        >
          <TextWidget
            maxLines={1}
            style={{
              color: '#E2E8F0',
              fontSize: 11,
              fontWeight: '600',
            }}
            text={data.connected ? data.displayName : 'Solana Caretaker'}
            truncate="END"
          />
          {data.connected ? (
            <TextWidget
              style={{
                color: '#64748B',
                fontSize: 10,
                fontWeight: '500',
              }}
              text={formatUpdatedClock(data.updatedAt)}
            />
          ) : null}
        </FlexWidget>
      </FlexWidget>

      {/* Main Split Bento Stage: Left Metrics + Message, Right Wally Face Render */}
      <FlexWidget
        style={{
          width: 'match_parent',
          flex: 1,
          flexDirection: 'row',
          alignItems: 'center',
          flexGap: 9,
        }}
      >
        {/* Left Bento Column */}
        <FlexWidget
          style={{
            flex: 1,
            height: 'match_parent',
            flexDirection: 'column',
            justifyContent: 'space-between',
            flexGap: 6,
          }}
        >
          {/* Primary Metric + Wally Short Message Tile */}
          <FlexWidget
            clickAction="OPEN_URI"
            clickActionData={{ uri: 'wally://portfolio' }}
            style={{
              width: 'match_parent',
              flex: 1,
              backgroundColor: '#0B0E14',
              borderRadius: 16,
              borderWidth: 1,
              borderColor: '#1A1F28',
              paddingHorizontal: 11,
              paddingVertical: 8,
              flexDirection: 'column',
              justifyContent: 'center',
              flexGap: 4,
            }}
          >
            {!data.connected ? (
              <TextWidget
                style={{
                  color: '#F8FAFC',
                  fontSize: 16,
                  fontWeight: 'bold',
                }}
                text="Tap to wake Wally"
              />
            ) : null}

            {!data.connected && prefs.showWallyMessage ? (
              <TextWidget
                maxLines={2}
                style={{
                  color: '#94A3B8',
                  fontSize: 10,
                }}
                text="Connect wallet or Demo mode for live CoinGecko stats"
              />
            ) : null}

            {data.connected && hasHeroNumbers ? (
              <FlexWidget
                style={{
                  flexDirection: 'row',
                  alignItems: 'flex-end',
                  flexGap: 6,
                }}
              >
                {prefs.showPortfolio ? (
                  <TextWidget
                    maxLines={1}
                    style={{
                      color: '#FFFFFF',
                      fontSize: 22,
                      fontWeight: 'bold',
                    }}
                    text={portfolioText}
                    truncate="END"
                  />
                ) : null}

                {prefs.showPnl ? (
                  <TextWidget
                    maxLines={1}
                    style={{
                      color: data.pnlPositive ? '#14F195' : '#FB7185',
                      fontSize: prefs.showPortfolio ? 12 : 19,
                      fontWeight: 'bold',
                    }}
                    text={pnlText}
                  />
                ) : null}
              </FlexWidget>
            ) : null}

            {data.connected && prefs.showWallyMessage ? (
              <TextWidget
                maxLines={hasHeroNumbers ? 1 : 2}
                style={{
                  color: '#CBD5E1',
                  fontSize: hasHeroNumbers ? 10 : 12,
                  fontWeight: hasHeroNumbers ? '500' : '600',
                }}
                text={shortMessage}
                truncate="END"
              />
            ) : null}

            {data.connected && !prefs.showWallyMessage && !hasHeroNumbers ? (
              <TextWidget
                style={{
                  color: '#64748B',
                  fontSize: 11,
                }}
                text="Customize fields in Settings"
              />
            ) : null}

            {data.connected ? (
              <FlexWidget
                style={{
                  width: 'match_parent',
                  height: 4,
                  borderRadius: 999,
                  backgroundColor: '#1B212C',
                  marginTop: 2,
                  flexDirection: 'row',
                }}
              >
                <FlexWidget
                  style={{
                    width: data.poolSafe ? 92 : 52,
                    height: 4,
                    borderRadius: 999,
                    backgroundColor: moodColor,
                  }}
                />
              </FlexWidget>
            ) : null}
          </FlexWidget>

          {/* Bottom Modular Bento Option Pills (only shows what user enabled) */}
          {hasBottomPills ? (
            <FlexWidget
              style={{
                width: 'match_parent',
                flexDirection: 'row',
                alignItems: 'center',
                flexGap: 6,
              }}
            >
              {prefs.showTrappedRent ? (
                <FlexWidget
                  clickAction="OPEN_URI"
                  clickActionData={{ uri: 'wally://reclaim' }}
                  style={{
                    flex: 1,
                    backgroundColor: rentIsClaimable ? '#0A221A' : '#0B0E14',
                    borderRadius: 12,
                    borderWidth: 1,
                    borderColor: rentIsClaimable ? '#14F195' : '#1A1F28',
                    paddingHorizontal: 8,
                    paddingVertical: 6,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <TextWidget
                    maxLines={1}
                    style={{
                      color: rentIsClaimable ? '#14F195' : '#94A3B8',
                      fontSize: 10,
                      fontWeight: 'bold',
                    }}
                    text={rentIsClaimable ? `+${data.trappedRentSol} SOL` : 'No Rent'}
                    truncate="END"
                  />
                </FlexWidget>
              ) : null}

              {prefs.showPoolSafety ? (
                <FlexWidget
                  clickAction="OPEN_URI"
                  clickActionData={{ uri: 'wally://portfolio' }}
                  style={{
                    flex: 1,
                    backgroundColor: '#0B0E14',
                    borderRadius: 12,
                    borderWidth: 1,
                    borderColor: data.poolSafe ? '#1A1F28' : '#5F1D24',
                    paddingHorizontal: 8,
                    paddingVertical: 6,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <TextWidget
                    maxLines={1}
                    style={{
                      color: data.poolSafe ? '#E2E8F0' : '#FB7185',
                      fontSize: 10,
                      fontWeight: 'bold',
                    }}
                    text={data.poolSafetyText}
                    truncate="END"
                  />
                </FlexWidget>
              ) : null}

              {prefs.showMarketPulse ? (
                <FlexWidget
                  clickAction="OPEN_URI"
                  clickActionData={{ uri: 'wally://insights' }}
                  style={{
                    flex: 1,
                    backgroundColor: '#0B0E14',
                    borderRadius: 12,
                    borderWidth: 1,
                    borderColor: '#1A1F28',
                    paddingHorizontal: 8,
                    paddingVertical: 6,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <TextWidget
                    maxLines={1}
                    style={{
                      color: '#CBD5E1',
                      fontSize: 10,
                      fontWeight: 'bold',
                    }}
                    text={data.fearGreedValue !== null ? `F&G ${data.fearGreedValue}` : data.fearGreedLabel}
                    truncate="END"
                  />
                </FlexWidget>
              ) : null}
            </FlexWidget>
          ) : null}
        </FlexWidget>

        {/* Right Modular Bento Tile: Wally Face Render */}
        <FlexWidget
          clickAction="OPEN_APP"
          style={{
            width: 96,
            height: 'match_parent',
            backgroundColor: '#090C12',
            borderRadius: 18,
            borderWidth: 1,
            borderColor: poseBorderColor,
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'hidden',
          }}
        >
          <ImageWidget image={poseImage} imageHeight={94} imageWidth={94} resizeMode="contain" />
        </FlexWidget>
      </FlexWidget>
    </FlexWidget>
  )
}
