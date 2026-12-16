export * from '@/lib/apps/types';
export { APP_REGISTRY, getAppDefinition, listAppDefinitions } from '@/lib/apps/registry';
export {
  syncPlatformApps,
  isAppEnabled,
  listAppStates,
  setAppEnabled,
  getEnabledPortalNav,
} from '@/lib/apps/state';
export { assertAppEnabled, pathMatchesAppPrefix } from '@/lib/apps/gate';
