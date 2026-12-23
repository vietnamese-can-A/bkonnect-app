import { File as ExpoFile } from 'expo-file-system';
import type { ImagePickerAsset } from 'expo-image-picker';
import { Platform } from 'react-native';

export function photoFile(asset: ImagePickerAsset) {
  try {
    // Expo fetch needs a readable File, not just a local URI and metadata.
    const file = Platform.OS === 'web' ? asset.file : new ExpoFile(asset.uri);
    if (file?.size) return file;
  } catch {
    // The picker cache may have been cleared before submission.
  }
  throw new Error('Không đọc được tệp ảnh. Hãy chọn lại ảnh từ thư viện.');
}
