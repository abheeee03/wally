import { Ionicons } from '@expo/vector-icons'
import { useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'

import type { OpenOnlineMatch, PendingOnlineHostRoom } from '@/features/battle/onchain/magicblock-service'
import { ellipsify } from '@/features/wallet/util/ellipsify'

export interface OnlineLobbyCardProps {
  walletConnected: boolean
  walletAddress?: string | null
  openRooms: OpenOnlineMatch[]
  loadingRooms: boolean
  hostingRoom: PendingOnlineHostRoom | null
  statusMessage: string | null
  busyAction: 'host' | 'join' | null
  errorMessage: string | null
  onBack: () => void
  onConnectWallet: () => void
  onRefreshRooms: () => void
  onHostRoom: () => void
  onCancelHost: () => void
  onJoinRoom: (matchId: bigint) => void
}

export function OnlineLobbyCard({
  walletConnected,
  walletAddress,
  openRooms,
  loadingRooms,
  hostingRoom,
  statusMessage,
  busyAction,
  errorMessage,
  onBack,
  onConnectWallet,
  onRefreshRooms,
  onHostRoom,
  onCancelHost,
  onJoinRoom,
}: OnlineLobbyCardProps) {
  const [roomInput, setRoomInput] = useState('')

  const handleJoinByCode = () => {
    const trimmed = roomInput.trim().replace(/[^0-9]/g, '')
    if (!trimmed) return
    onJoinRoom(BigInt(trimmed))
  }

  return (
    <View style={styles.backdrop}>
      <View style={styles.card}>
        {/* Header */}
        <View style={styles.header}>
          <Pressable onPress={hostingRoom ? onCancelHost : onBack} style={styles.backBtn}>
            <Ionicons color="#FFFFFF" name="chevron-back" size={20} />
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>ONLINE 1v1</Text>
            <Text style={styles.subtitle}>
              {walletConnected && walletAddress
                ? `Devnet · TEE (${ellipsify(walletAddress, 4)})`
                : 'Solana Devnet · MagicBlock TEE'}
            </Text>
          </View>
          {!hostingRoom && walletConnected ? (
            <Pressable onPress={onRefreshRooms} style={styles.refreshBtn}>
              <Ionicons color="#38E8FF" name="refresh" size={18} />
            </Pressable>
          ) : null}
        </View>

        {errorMessage ? (
          <View style={styles.errorBox}>
            <Text numberOfLines={3} style={styles.errorText}>
              {errorMessage}
            </Text>
          </View>
        ) : null}

        {!walletConnected ? (
          <View style={styles.section}>
            <Text style={styles.infoText}>
              Connect your Solana Mobile Wallet on Devnet to host or join a real-time 1v1 MagicBlock Private ER battle.
            </Text>
            <Pressable onPress={onConnectWallet} style={styles.primaryBtn}>
              <Ionicons color="#082F49" name="wallet" size={18} />
              <Text style={styles.primaryBtnText}>Connect Devnet MWA Wallet</Text>
            </Pressable>
          </View>
        ) : hostingRoom ? (
          <View style={styles.section}>
            <View style={styles.roomCodeBox}>
              <Text style={styles.roomCodeLabel}>SHARE ROOM CODE</Text>
              <Text selectable style={styles.roomCodeValue}>
                {hostingRoom.matchId.toString()}
              </Text>
            </View>
            <View style={styles.waitingRow}>
              <ActivityIndicator color="#38E8FF" size="small" />
              <Text style={styles.waitingText}>
                {statusMessage ?? 'Waiting for challenger to join on Devnet…'}
              </Text>
            </View>
            <Pressable onPress={onCancelHost} style={styles.cancelBtn}>
              <Text style={styles.cancelBtnText}>Cancel Room</Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.section}>
            <Pressable
              disabled={busyAction !== null}
              onPress={onHostRoom}
              style={({ pressed }) => [
                styles.primaryBtn,
                busyAction !== null && { opacity: 0.65 },
                pressed && { transform: [{ scale: 0.98 }] },
              ]}
            >
              {busyAction === 'host' ? (
                <ActivityIndicator color="#082F49" size="small" />
              ) : (
                <Ionicons color="#082F49" name="add-circle" size={18} />
              )}
              <Text style={styles.primaryBtnText}>
                {busyAction === 'host' ? (statusMessage ?? 'Creating Room…') : 'Host New 1v1 Match'}
              </Text>
            </Pressable>

            <View style={styles.joinRow}>
              <TextInput
                keyboardType="number-pad"
                onChangeText={setRoomInput}
                placeholder="Enter Room Code…"
                placeholderTextColor="#64748B"
                style={styles.input}
                value={roomInput}
              />
              <Pressable
                disabled={busyAction !== null || roomInput.trim().length === 0}
                onPress={handleJoinByCode}
                style={[
                  styles.joinCodeBtn,
                  (busyAction !== null || roomInput.trim().length === 0) && { opacity: 0.5 },
                ]}
              >
                {busyAction === 'join' ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <Text style={styles.joinCodeText}>Join</Text>
                )}
              </Pressable>
            </View>

            <View style={styles.listHeaderRow}>
              <Text style={styles.listHeader}>OPEN DEVNET ROOMS</Text>
              {loadingRooms ? <ActivityIndicator color="#38E8FF" size="small" /> : null}
            </View>

            {busyAction === 'join' && statusMessage ? (
              <Text style={styles.joiningStatus}>{statusMessage}</Text>
            ) : null}

            <ScrollView style={styles.roomList} contentContainerStyle={{ gap: 8 }}>
              {openRooms.length === 0 ? (
                <Text style={styles.emptyRoomsText}>
                  {loadingRooms
                    ? 'Scanning Solana Devnet…'
                    : 'No open rooms yet — host one or enter a friend’s Room Code!'}
                </Text>
              ) : (
                openRooms.map((r) => (
                  <Pressable
                    key={r.matchId.toString()}
                    disabled={busyAction !== null}
                    onPress={() => onJoinRoom(r.matchId)}
                    style={({ pressed }) => [styles.roomRow, pressed && { opacity: 0.85 }]}
                  >
                    <View>
                      <Text style={styles.roomRowId}>{`Room #${r.matchId.toString()}`}</Text>
                      <Text style={styles.roomRowHost}>{`Host: ${ellipsify(r.playerOne, 4)}`}</Text>
                    </View>
                    <View style={styles.roomJoinPill}>
                      <Text style={styles.roomJoinPillText}>JOIN</Text>
                    </View>
                  </Pressable>
                ))
              )}
            </ScrollView>
          </View>
        )}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  backdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(8, 13, 24, 0.82)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
  },
  card: {
    width: '100%',
    maxWidth: 380,
    borderRadius: 20,
    padding: 16,
    gap: 14,
    backgroundColor: '#0F172A',
    borderWidth: 1.5,
    borderColor: 'rgba(56, 232, 255, 0.35)',
    shadowColor: '#000',
    shadowOpacity: 0.55,
    shadowRadius: 20,
    elevation: 16,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  refreshBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(56, 232, 255, 0.14)',
  },
  title: {
    color: '#FFFFFF',
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 18,
    letterSpacing: 0.6,
  },
  subtitle: {
    color: '#94A3B8',
    fontFamily: 'Manrope_600SemiBold',
    fontSize: 12,
  },
  errorBox: {
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 12,
    backgroundColor: 'rgba(127, 29, 29, 0.72)',
    borderWidth: 1,
    borderColor: 'rgba(248, 113, 113, 0.45)',
  },
  errorText: {
    color: '#FEE2E2',
    fontFamily: 'Manrope_600SemiBold',
    fontSize: 12,
  },
  section: {
    gap: 12,
  },
  infoText: {
    color: '#CBD5E1',
    fontFamily: 'Manrope_600SemiBold',
    fontSize: 13,
    lineHeight: 19,
  },
  primaryBtn: {
    height: 48,
    borderRadius: 14,
    backgroundColor: '#38E8FF',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  primaryBtnText: {
    color: '#082F49',
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 15,
  },
  roomCodeBox: {
    alignItems: 'center',
    paddingVertical: 14,
    borderRadius: 14,
    backgroundColor: 'rgba(56, 232, 255, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(56, 232, 255, 0.4)',
    gap: 4,
  },
  roomCodeLabel: {
    color: '#38E8FF',
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 11,
    letterSpacing: 1.2,
  },
  roomCodeValue: {
    color: '#FFFFFF',
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 28,
    letterSpacing: 2,
  },
  waitingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 4,
  },
  waitingText: {
    color: '#E2E8F0',
    fontFamily: 'Manrope_600SemiBold',
    fontSize: 13,
  },
  cancelBtn: {
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  cancelBtnText: {
    color: '#F87171',
    fontFamily: 'Manrope_700Bold',
    fontSize: 13,
  },
  joinRow: {
    flexDirection: 'row',
    gap: 8,
  },
  input: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    paddingHorizontal: 12,
    backgroundColor: '#1E293B',
    color: '#FFFFFF',
    fontFamily: 'Manrope_700Bold',
    fontSize: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  joinCodeBtn: {
    height: 44,
    paddingHorizontal: 18,
    borderRadius: 12,
    backgroundColor: '#F59E0B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  joinCodeText: {
    color: '#FFFFFF',
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 14,
  },
  listHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  listHeader: {
    color: '#94A3B8',
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 11,
    letterSpacing: 1,
  },
  joiningStatus: {
    color: '#38E8FF',
    fontFamily: 'Manrope_700Bold',
    fontSize: 12,
    textAlign: 'center',
  },
  roomList: {
    maxHeight: 168,
  },
  emptyRoomsText: {
    color: '#64748B',
    fontFamily: 'Manrope_600SemiBold',
    fontSize: 12,
    textAlign: 'center',
    paddingVertical: 14,
  },
  roomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: '#1E293B',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  roomRowId: {
    color: '#FFFFFF',
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 13,
  },
  roomRowHost: {
    color: '#94A3B8',
    fontFamily: 'Manrope_600SemiBold',
    fontSize: 11,
  },
  roomJoinPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#22C55E',
  },
  roomJoinPillText: {
    color: '#052E16',
    fontFamily: 'Manrope_800ExtraBold',
    fontSize: 11,
  },
})
