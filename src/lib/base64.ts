/**
 * Base64 encoding/decoding for ArrayBuffer
 * @module base64
 * @author ssrjkk
 */

export function arrayBufferToBase64(buffer: ArrayBuffer | Uint8Array): string {
  // Copy a view's visible bytes, not its entire backing buffer.
  const bytes = ArrayBuffer.isView(buffer) ? Uint8Array.from(buffer) : new Uint8Array(buffer);
  const chunkSize = 8192;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    binary += String.fromCharCode.apply(null, chunk as unknown as number[]);
  }
  return btoa(binary);
}

export function base64ToArrayBuffer(base64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}
