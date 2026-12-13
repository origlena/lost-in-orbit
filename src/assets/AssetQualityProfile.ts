import { VisualQualityPreset } from '../engine/SettingsTypes';

export type AssetQualityProfile = 'MOBILE' | 'BALANCED' | 'QUALITY';

export interface AssetQualityProfileSettings {
  profile: AssetQualityProfile;
  maxTextureDimension: number;
  maxAnisotropy: number;
  castShadows: boolean;
  receiveShadows: boolean;
  enableOptionalEffects: boolean;
  maxCacheMemoryBytes: number;
  preferLowerDetailVariant: boolean;
}

export const ASSET_QUALITY_PROFILES: Readonly<
  Record<AssetQualityProfile, Readonly<AssetQualityProfileSettings>>
> = {
  MOBILE: {
    profile: 'MOBILE',
    maxTextureDimension: 1024,
    maxAnisotropy: 2,
    castShadows: false,
    receiveShadows: false,
    enableOptionalEffects: false,
    maxCacheMemoryBytes: 32 * 1024 * 1024, // 32 MB conservative mobile ceiling
    preferLowerDetailVariant: true,
  },
  BALANCED: {
    profile: 'BALANCED',
    maxTextureDimension: 2048,
    maxAnisotropy: 4,
    castShadows: true,
    receiveShadows: true,
    enableOptionalEffects: true,
    maxCacheMemoryBytes: 64 * 1024 * 1024, // 64 MB
    preferLowerDetailVariant: false,
  },
  QUALITY: {
    profile: 'QUALITY',
    maxTextureDimension: 4096,
    maxAnisotropy: 8,
    castShadows: true,
    receiveShadows: true,
    enableOptionalEffects: true,
    maxCacheMemoryBytes: 128 * 1024 * 1024, // 128 MB
    preferLowerDetailVariant: false,
  },
};

export function visualQualityToAssetProfile(
  preset: VisualQualityPreset
): AssetQualityProfile {
  switch (preset) {
    case 'performance':
      return 'MOBILE';
    case 'high':
      return 'QUALITY';
    case 'balanced':
    default:
      return 'BALANCED';
  }
}

export function getAssetQualitySettings(
  profile: AssetQualityProfile
): Readonly<AssetQualityProfileSettings> {
  return ASSET_QUALITY_PROFILES[profile] ?? ASSET_QUALITY_PROFILES.BALANCED;
}

/**
 * Resolves the best URL for an asset under the active quality profile without
 * ever inventing missing variant URLs. Falls back safely to `defaultUrl`.
 */
export function resolveUrlForQualityProfile(
  defaultUrl: string,
  profile: AssetQualityProfile,
  variants?: Partial<Record<AssetQualityProfile, string>>
): { url: string; resolvedProfile: AssetQualityProfile } {
  if (!variants) {
    return { url: defaultUrl, resolvedProfile: profile };
  }

  const exact = variants[profile]?.trim();
  if (exact) {
    return { url: exact, resolvedProfile: profile };
  }

  const fallbackOrder: readonly AssetQualityProfile[] =
    profile === 'MOBILE'
      ? ['BALANCED', 'QUALITY']
      : profile === 'QUALITY'
        ? ['BALANCED', 'MOBILE']
        : ['MOBILE', 'QUALITY'];

  for (let i = 0; i < fallbackOrder.length; i++) {
    const candidateProfile = fallbackOrder[i];
    const candidateUrl = variants[candidateProfile]?.trim();
    if (candidateUrl) {
      return { url: candidateUrl, resolvedProfile: candidateProfile };
    }
  }

  return { url: defaultUrl, resolvedProfile: profile };
}
