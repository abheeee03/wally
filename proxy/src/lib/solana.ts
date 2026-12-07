const BASE58_ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'
const BASE58_MAP = new Map<string, number>(
  Array.from(BASE58_ALPHABET).map((char, index) => [char, index]),
)

function decodeBase58(input: string): Uint8Array | null {
  if (input.length < 32 || input.length > 44) return null

  const bytes: number[] = [0]
  for (const char of input) {
    const value = BASE58_MAP.get(char)
    if (value === undefined) return null

    let carry = value
    for (let i = 0; i < bytes.length; i++) {
      const next = bytes[i]! * 58 + carry
      bytes[i] = next & 0xff
      carry = next >> 8
    }
    while (carry > 0) {
      bytes.push(carry & 0xff)
      carry >>= 8
    }
  }

  let leadingZeros = 0
  while (leadingZeros < input.length && input[leadingZeros] === '1') {
    leadingZeros++
  }

  // When the input is all '1's, bytes is [0] from initialization; ignore that placeholder byte.
  const payloadLength = bytes.length === 1 && bytes[0] === 0 ? 0 : bytes.length
  const totalLength = leadingZeros + payloadLength
  if (totalLength !== 32) return null

  const out = new Uint8Array(32)
  for (let i = 0; i < payloadLength; i++) {
    out[31 - i] = bytes[i]!
  }
  return out
}

export function parseSolanaAddress(input: string | null | undefined): string | null {
  if (!input || typeof input !== 'string') return null
  const trimmed = input.trim()
  if (!trimmed) return null
  return decodeBase58(trimmed) ? trimmed : null
}
