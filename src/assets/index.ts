export { AnimationController } from './AnimationController';
export type {
  AnimationControllerDiagnostics,
  PlayClipOptions,
} from './AnimationController';

export {
  AssetCache,
  disposeObject3DResources,
  estimateObject3DMemoryBytes,
  estimateTextureMemoryBytes,
} from './AssetCache';
export type {
  AssetCacheStats,
  CachedAssetRecord,
  DisposeObject3DOptions,
} from './AssetCache';

export { AssetDiagnostics } from './AssetDiagnostics';
export type {
  AssetDebugHudEntry,
  AssetDebugHudState,
  AssetDiagnosticEntry,
  AssetKind,
  AssetLifecycleState,
  AssetPipelineDiagnosticsSnapshot,
} from './AssetDiagnostics';

export { AssetManager } from './AssetManager';
export type {
  AssetManagerOptions,
  OptionalDecoderConfig,
  PreloadProgressReport,
} from './AssetManager';

export {
  ASSET_QUALITY_PROFILES,
  getAssetQualitySettings,
  resolveUrlForQualityProfile,
  visualQualityToAssetProfile,
} from './AssetQualityProfile';
export type {
  AssetQualityProfile,
  AssetQualityProfileSettings,
} from './AssetQualityProfile';

export {
  AssetRegistry,
  createNova7AssetRegistry,
  NOVA7_DEFAULT_MATERIAL_PRESETS,
  NOVA7_RUNTIME_ASSET_MANIFEST,
} from './AssetRegistry';
export type {
  AssetCategory,
  AssetDefinition,
  AssetResourceType,
  AssetTransformSpec,
  MaterialPresetEntry,
  ModelAssetCategory,
  ModelAssetEntry,
  Nova7AssetManifestEntry,
  RegisterOptions,
  TextureAssetEntry,
  TextureUsageRole,
} from './AssetRegistry';

export { BUILTIN_MATERIAL_PROFILES, MaterialLibrary } from './MaterialLibrary';
export type { MaterialProfileName } from './MaterialLibrary';

export { ModelLoader } from './ModelLoader';
export type {
  LoadedModelInstance,
  LoadedModelTemplate,
  ModelLoadOptions,
  ModelLoadProgressEvent,
  ModelLoaderStats,
} from './ModelLoader';

export {
  DEFAULT_MODEL_VALIDATION_THRESHOLDS,
  validateLoadedModel,
} from './ModelValidator';
export type {
  ModelValidationResult,
  ModelValidationStats,
  ModelValidationThresholds,
} from './ModelValidator';

export {
  detectTextureFormat,
  resolveTextureColorSpace,
  TextureManager,
} from './TextureManager';
export type {
  SupportedTextureFormat,
  TextureLoadOptions,
  TextureManagerStats,
} from './TextureManager';
