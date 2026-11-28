import * as ImagePicker from 'expo-image-picker';
import { MEDIA } from '@/shared/config/constants';

export async function pickImages(max: number = MEDIA.maxPhotos): Promise<ImagePicker.ImagePickerAsset[]> {
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) throw new Error('permission');
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsMultipleSelection: max > 1,
    selectionLimit: max,
    quality: MEDIA.quality,
    exif: false,
  });
  if (result.canceled) return [];
  return result.assets.slice(0, max);
}
