const MAX_PRIVATE_FILE_BYTES = 6 * 1024 * 1024

type PrivateStorage = {
  from(bucket: string): {
    download(path: string): PromiseLike<{ data: Blob | null; error: { message: string } | null }>
  }
}

/** Read a bounded private object only after the caller's current authorization check. */
export async function readPrivateFileDataUrl(
  storage: PrivateStorage,
  bucket: string,
  path: string,
  allowedMimeTypes: readonly string[],
): Promise<string> {
  const { data: blob, error } = await storage.from(bucket).download(path)
  if (error) throw new Error(error.message)
  if (!blob || blob.size === 0 || blob.size > MAX_PRIVATE_FILE_BYTES) throw new Error('حجم الملف غير مسموح')
  if (!allowedMimeTypes.includes(blob.type)) throw new Error('نوع الملف غير مسموح')
  const bytes = new Uint8Array(await blob.arrayBuffer())
  let binary = ''
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000))
  }
  return `data:${blob.type};base64,${btoa(binary)}`
}
