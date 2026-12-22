// Single source of truth for the app version (Round 7: version identity).
// app.json "version" must match APP_VERSION — scripts/publish-web.sh
// fails the publish on drift. The build hash (entry bundle fingerprint)
// is injected at publish time as window.__HA_BUILD__ on web.
export const APP_VERSION = '0.12.0';
export const APP_VERSION_LABEL_AR = `إصدار ${APP_VERSION} (تجريبي)`;

/** Build fingerprint on web (entry hash + chunk hash), '' on native. */
export function buildHash(): string {
  const w = globalThis as { __HA_BUILD__?: string };
  return typeof w.__HA_BUILD__ === 'string' ? w.__HA_BUILD__ : '';
}

export function versionLineAr(): string {
  const h = buildHash();
  return h ? `${APP_VERSION_LABEL_AR} — بناء ${h.slice(0, 8)}` : APP_VERSION_LABEL_AR;
}
