'use no memo'

import React from 'react'
import { FlexWidget, type HexColor, ImageWidget, TextWidget } from 'react-native-android-widget'

import splashIcon from '@/assets/images/splash-icon.png'
import type { WallyMood } from '@/features/caretaker/types'
import type { WidgetData, WidgetPrefs } from '@/features/widget/widget-storage'

const MOOD_COLORS: Record<WallyMood, HexColor> = {
  happy: '#14F195',
  celebrating: '#38BDF8',
  alert: '#F59E0B',
  worried: '#EF4444',
  sleeping: '#64748B',
}

const MOOD_LABELS: Record<WallyMood, string> = {
  happy: 'Healthy',
  celebrating: 'Swept!',
  alert: 'Alert',
  worried: 'Risk',
  sleeping: 'Idle',
}

function formatUpdatedTime(iso: string): string {
  if (!iso) return 'Live'
  const ts = Date.parse(iso)
  if (!Number.isFinite(ts)) return 'Live'
  const d = new Date(ts)
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  return `Synced ${hh}:${mm}`
}

export function WallyWidget({ data, prefs }: { data: WidgetData; prefs: WidgetPrefs }) {
  const moodColor = MOOD_COLORS[data.mood] ?? '#14F195'
  const maskedValue = '$••••'
  const portfolioText = prefs.privacyMode ? maskedValue : data.portfolioUsd
  const pnlText = prefs.privacyMode ? maskedValue : data.pnlText
  const hasAnyStat =
    prefs.showPortfolio || prefs.showPnl || prefs.showTrappedRent || prefs.showPoolSafety || prefs.showMarketPulse

  const pulseSummary =
    data.fearGreedValue !== null ? `F&G ${data.fearGreedValue} · ${data.fearGreedLabel}` : data.fearGreedLabel

  return (
    <FlexWidget
      accessibilityLabel="Wally Caretaker Widget"
      clickAction="OPEN_APP"
      style={{
        height: 'match_parent',
        width: 'match_parent',
        backgroundColor: '#0B101B',
        borderRadius: 22,
        borderWidth: 1,
        borderColor: '#1E293B',
        padding: 14,
        flexDirection: 'column',
        justifyContent: 'space-between',
      }}
    >
      {/* Header Row */}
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
            flexGap: 8,
          }}
        >
          <FlexWidget
            style={{
              backgroundColor: '#132033',
              borderRadius: 10,
              borderWidth: 1,
              borderColor: '#1E293B',
              paddingHorizontal: 7,
              paddingVertical: 4,
              flexDirection: 'row',
              alignItems: 'center',
              flexGap: 5,
            }}
          >
            <ImageWidget image={splashIcon} imageHeight={13} imageWidth={13} />
            <TextWidget
              style={{
                color: '#14F195',
                fontSize: 10,
                fontWeight: 'bold',
                letterSpacing: 0.6,
              }}
              text="WALLY"
            />
          </FlexWidget>

          <FlexWidget
            style={{
              width: 8,
              height: 8,
              borderRadius: 999,
              backgroundColor: moodColor,
            }}
          />

          <TextWidget
            maxLines={1}
            style={{
              color: '#F8FAFC',
              fontSize: 13,
              fontWeight: 'bold',
            }}
            text={data.connected ? data.displayName : 'Wally'}
            truncate="END"
          />
        </FlexWidget>

        {data.connected && prefs.showMarketPulse ? (
          <FlexWidget
            clickAction="OPEN_URI"
            clickActionData={{ uri: 'wally://insights' }}
            style={{
              backgroundColor: '#111A2B',
              borderRadius: 999,
              borderWidth: 1,
              borderColor: '#1E293B',
              paddingHorizontal: 9,
              paddingVertical: 4,
            }}
          >
            <TextWidget
              maxLines={1}
              style={{
                color: '#CBD5E1',
                fontSize: 10,
                fontWeight: '600',
              }}
              text={pulseSummary}
              truncate="END"
            />
          </FlexWidget>
        ) : !data.connected ? (
          <FlexWidget
            style={{
              backgroundColor: '#111A2B',
              borderRadius: 999,
              borderWidth: 1,
              borderColor: '#1E293B',
              paddingHorizontal: 9,
              paddingVertical: 4,
            }}
          >
            <TextWidget
              style={{
                color: '#64748B',
                fontSize: 10,
                fontWeight: 'bold',
              }}
              text="SLEEPING"
            />
          </FlexWidget>
        ) : null}
      </FlexWidget>

      {/* Main Content */}
      {!data.connected ? (
        <FlexWidget
          clickAction="OPEN_APP"
          style={{
            width: 'match_parent',
            flex: 1,
            justifyContent: 'center',
            paddingVertical: 6,
            flexGap: 4,
          }}
        >
          <TextWidget
            style={{
              color: '#F8FAFC',
              fontSize: 16,
              fontWeight: 'bold',
            }}
            text="Tap to wake Wally"
          />
          <TextWidget
            maxLines={2}
            style={{
              color: '#94A3B8',
              fontSize: 11,
            }}
            text="Connect your wallet or enable Demo Wallet for live CoinGecko stats"
          />
        </FlexWidget>
      ) : !hasAnyStat ? (
        <FlexWidget
          clickAction="OPEN_APP"
          style={{
            width: 'match_parent',
            flex: 1,
            justifyContent: 'center',
            paddingVertical: 6,
          }}
        >
          <TextWidget
            style={{
              color: '#94A3B8',
              fontSize: 12,
            }}
            text="All stats hidden · Enable toggles in Settings"
          />
        </FlexWidget>
      ) : (
        <FlexWidget
          style={{
            width: 'match_parent',
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexGap: 10,
          }}
        >
          {prefs.showPortfolio || prefs.showPnl ? (
            <FlexWidget
              clickAction="OPEN_URI"
              clickActionData={{ uri: 'wally://portfolio' }}
              style={{
                flex: 1,
                flexDirection: 'column',
                flexGap: 2,
              }}
            >
              {prefs.showPortfolio ? (
                <TextWidget
                  style={{
                    color: '#64748B',
                    fontSize: 10,
                    fontWeight: 'bold',
                    letterSpacing: 0.5,
                  }}
                  text="PORTFOLIO"
                />
              ) : null}

              <FlexWidget
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  flexGap: 6,
                }}
              >
                {prefs.showPortfolio ? (
                  <TextWidget
                    maxLines={1}
                    style={{
                      color: '#F8FAFC',
                      fontSize: 21,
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
                      fontSize: 12,
                      fontWeight: 'bold',
                    }}
                    text={pnlText}
                  />
                ) : null}
              </FlexWidget>
            </FlexWidget>
          ) : (
            <FlexWidget style={{ flex: 1 }} />
          )}

          {prefs.showPoolSafety ? (
            <FlexWidget
              clickAction="OPEN_URI"
              clickActionData={{ uri: 'wally://portfolio' }}
              style={{
                backgroundColor: '#111A2B',
                borderRadius: 14,
                borderWidth: 1,
                borderColor: data.poolSafe ? '#134E4A' : '#7F1D1D',
                paddingHorizontal: 10,
                paddingVertical: 7,
                flexDirection: 'column',
                alignItems: 'flex-end',
                flexGap: 2,
              }}
            >
              <TextWidget
                style={{
                  color: '#94A3B8',
                  fontSize: 9,
                  fontWeight: 'bold',
                  letterSpacing: 0.5,
                }}
                text="POOL SAFETY"
              />
              <TextWidget
                maxLines={1}
                style={{
                  color: data.poolSafe ? '#14F195' : '#FB7185',
                  fontSize: 12,
                  fontWeight: 'bold',
                }}
                text={data.poolSafetyText}
              />
            </FlexWidget>
          ) : null}
        </FlexWidget>
      )}

      {/* Footer Row */}
      {data.connected ? (
        <FlexWidget
          style={{
            width: 'match_parent',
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
                backgroundColor: '#0D2620',
                borderRadius: 999,
                borderWidth: 1,
                borderColor: '#14F195',
                paddingHorizontal: 10,
                paddingVertical: 4,
              }}
            >
              <TextWidget
                maxLines={1}
                style={{
                  color: '#14F195',
                  fontSize: 11,
                  fontWeight: 'bold',
                }}
                text={data.trappedRentSol !== '—' ? `Claim Rent · ${data.trappedRentSol} SOL` : 'Claim Rent'}
              />
            </FlexWidget>
          ) : (
            <FlexWidget
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                flexGap: 4,
              }}
            >
              <TextWidget
                style={{
                  color: moodColor,
                  fontSize: 10,
                  fontWeight: 'bold',
                }}
                text={MOOD_LABELS[data.mood]}
              />
            </FlexWidget>
          )}

          <TextWidget
            style={{
              color: '#64748B',
              fontSize: 10,
            }}
            text={`${MOOD_LABELS[data.mood]} · ${formatUpdatedTime(data.updatedAt)}`}
          />
        </FlexWidget>
      ) : (
        <FlexWidget
          style={{
            width: 'match_parent',
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <TextWidget
            style={{
              color: '#14F195',
              fontSize: 10,
              fontWeight: 'bold',
            }}
            text="Solana Caretaker"
          />
          <TextWidget
            style={{
              color: '#64748B',
              fontSize: 10,
            }}
            text="Powered by CoinGecko"
          />
        </FlexWidget>
      )}
    </FlexWidget>
  )
}
