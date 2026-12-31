/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program. If not, see <https://www.gnu.org/licenses/>.

For commercial licensing, please contact support@quantumnous.com
*/
import SparkMD5 from 'spark-md5'

// MD5 runs on the main thread, so a large file is read piece by piece and the page stays usable in between.
const MD5_CHUNK_BYTES = 8 * 1024 * 1024

/**
 * What Cloud asks of an upload: SHA-256 for storage that checks it, MD5 for storage that checks Content-MD5 instead
 * (its contentLock, e.g. Aliyun OSS). Both are sent, so the storage can change without changing this page.
 */
export async function fileDigests(
  blob: Blob
): Promise<{ sha256: string; md5: string }> {
  const digest = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer())
  const sha256 = Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, '0')
  ).join('')
  const md5 = new SparkMD5.ArrayBuffer()
  for (let start = 0; start < blob.size; start += MD5_CHUNK_BYTES) {
    md5.append(await blob.slice(start, start + MD5_CHUNK_BYTES).arrayBuffer())
  }
  return { sha256, md5: md5.end() }
}
