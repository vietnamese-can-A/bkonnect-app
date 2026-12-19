import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { Image, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, radii } from '@/constants/theme';

type ImagePickerFieldProps = {
  imageUri?: string;
  onChange: (uri: string, asset: ImagePicker.ImagePickerAsset) => void;
  title?: string;
  description?: string;
};

export function ImagePickerField({
  imageUri,
  onChange,
  title = 'Chọn ảnh từ thư viện',
  description = 'JPG hoặc PNG, tối đa 10 MiB.',
}: ImagePickerFieldProps) {
  const [error, setError] = useState('');
  const pickImage = async () => {
    setError('');
    try {
      // Launch directly from the tap so the browser can open its file chooser.
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
        quality: 0.85,
      });
      if (result.canceled) return;
      const asset = result.assets[0];
      const mime = asset.file?.type || asset.mimeType;
      if (mime && !['image/jpeg', 'image/jpg', 'image/png'].includes(mime)) {
        setError('Vui lòng chọn ảnh JPG hoặc PNG.');
      } else if ((asset.file?.size ?? asset.fileSize ?? 0) > 10 * 1024 * 1024) {
        setError('Ảnh vượt quá 10 MiB. Hãy chọn ảnh nhỏ hơn.');
      } else {
        onChange(asset.uri, asset);
      }
    } catch {
      setError(Platform.OS === 'web'
        ? 'Không thể mở ảnh. Hãy chọn lại tệp.'
        : 'Không mở được ảnh. Hãy kiểm tra quyền truy cập ảnh của BKonnect và thử lại.');
    }
  };

  return (
    <Pressable
      accessibilityRole="button"
      onPress={pickImage}
      style={({ pressed }) => [styles.dropArea, pressed && styles.pressed]}>
      {imageUri ? (
        <Image source={{ uri: imageUri }} resizeMode="cover" style={styles.preview} />
      ) : (
        <View style={styles.iconBox}>
          <Text style={styles.icon}>＋</Text>
        </View>
      )}
      <Text style={styles.title}>{imageUri ? 'Đổi ảnh đã chọn' : title}</Text>
      <Text style={styles.description}>{description}</Text>
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  error: { color: colors.danger, textAlign: 'center', fontSize: 13 },
  dropArea: {
    alignItems: 'center',
    backgroundColor: colors.backgroundCool,
    borderColor: colors.borderStrong,
    borderRadius: radii.medium,
    borderStyle: 'dashed',
    borderWidth: 2,
    gap: 6,
    justifyContent: 'center',
    minHeight: 160,
    padding: 18,
  },
  iconBox: {
    alignItems: 'center',
    backgroundColor: colors.blueSoft,
    borderRadius: 12,
    height: 48,
    justifyContent: 'center',
    width: 48,
  },
  icon: {
    color: colors.blue,
    fontSize: 28,
    fontWeight: '500',
  },
  preview: {
    borderRadius: radii.small,
    height: 132,
    width: '100%',
  },
  title: {
    color: colors.indigo,
    fontSize: 14,
    fontWeight: '700',
    textAlign: 'center',
  },
  description: {
    color: colors.textMuted,
    fontSize: 11,
    lineHeight: 16,
    textAlign: 'center',
  },
  pressed: {
    opacity: 0.8,
  },
});
