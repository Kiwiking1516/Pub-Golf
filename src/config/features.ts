/**
 * Build-time feature flags. App Store builds use `bun run build` (all off).
 * Personal/trip builds: `VITE_PERSONAL=1 bun run build && bunx cap sync ios`.
 */
const personal = import.meta.env.VITE_PERSONAL === '1';

export const FEATURES = {
  /** Kraków + Poland region — personal use only, not in the store build. */
  poland: personal,
  /** Skips the premium paywall — personal builds never ask you to buy your own app. */
  premiumUnlocked: personal,
} as const;
