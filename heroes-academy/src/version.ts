// Single source of truth for the visible build label. Update per publish
// (trial builds keep the vX.Y trial label until Fariss accepts).
export const BUILD_VERSION = 'v0.9.2';
export const BUILD_LABEL_AR = `الإصدار ${BUILD_VERSION}`;

// Trial build flag: while true, Recovery lessons/games use the 'trial'
// audio gate (approved + machine-verified clips labeled «تحقق آلي —
// اعتماد فارس النهائي عند عودته»). A final build sets this false and
// the approved-only gate applies unchanged (see engine/audioGate.ts).
export const IS_TRIAL_BUILD = true;
