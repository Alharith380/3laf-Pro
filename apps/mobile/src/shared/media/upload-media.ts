import * as FileSystem from 'expo-file-system/legacy';
import { Platform } from 'react-native';
import { uploadMedia } from '@/shared/lib/http-client';
import type { ImagePickerAsset } from 'expo-image-picker';

export interface UploadedMedia { id: string; url: string; localUri: string; }

/** The live backend stores base64 content; the mock-only multipart path is gone. */
async function toBase64(asset: ImagePickerAsset): Promise<string> {
  if (Platform.OS === 'web' && asset.uri.startsWith('blob:')) {
    const buffer = await (await fetch(asset.uri)).blob().then((blob) => blob.arrayBuffer());
    const bytes = new Uint8Array(buffer);
    let binary = '';
    for (const byte of bytes) binary += String.fromCharCode(byte);
    return btoa(binary);
  }
  return FileSystem.readAsStringAsync(asset.uri, { encoding: 'base64' });
}

function fileNameOf(asset: ImagePickerAsset) {
  const extension = asset.fileName?.split('.').pop() ?? 'jpg';
  return asset.fileName ?? `photo-${Date.now()}.${extension}`;
}

export async function uploadPickedImages(assets: ImagePickerAsset[]): Promise<UploadedMedia[]> {
  const uploaded: UploadedMedia[] = [];
  for (const asset of assets) {
    const result = await uploadMedia({ fileName: fileNameOf(asset), contentBase64: await toBase64(asset) });
    uploaded.push({ ...result, localUri: asset.uri });
  }
  return uploaded;
}

export async function uploadPickedImagesPartial(assets: ImagePickerAsset[]): Promise<{ uploaded: UploadedMedia[]; failed: number }> {
  const uploaded: UploadedMedia[] = [];
  let failed = 0;
  for (const asset of assets) {
    try {
      const result = await uploadMedia({ fileName: fileNameOf(asset), contentBase64: await toBase64(asset) });
      uploaded.push({ ...result, localUri: asset.uri });
    } catch {
      failed += 1;
    }
  }
  return { uploaded, failed };
}
