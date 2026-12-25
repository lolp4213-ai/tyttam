export const maxSize = 5 * 1024 * 1024

// The UI re-encodes decoded pixels as one opaque, lossy WebP frame. Refuse
// other containers, metadata, animation, trailing chunks and oversized frames.
export function valid(bytes: Uint8Array) {
  if (bytes.length < 32 || bytes.length > maxSize) return false
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const le = (at: number) => view.getUint32(at, true)
  const width = view.getUint16(26, true) & 0x3fff
  const height = view.getUint16(28, true) & 0x3fff
  return (
    le(0) === 0x46464952 &&
    le(4) + 8 === bytes.length &&
    le(8) === 0x50424557 &&
    le(12) === 0x20385056 &&
    le(16) + 20 + (le(16) % 2) === bytes.length &&
    !(bytes[20] & 1) &&
    bytes[23] === 0x9d &&
    bytes[24] === 1 &&
    bytes[25] === 0x2a &&
    width > 0 &&
    height > 0 &&
    width <= 1920 &&
    height <= 1920
  )
}
