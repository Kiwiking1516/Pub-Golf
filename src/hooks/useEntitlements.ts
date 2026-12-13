/**
 * Entitlements — single source of truth for premium access.
 *
 * Premium is a one-time non-consumable IAP, verified directly with StoreKit 2
 * (no backend, no accounts). StoreKit's current entitlements are the truth;
 * localStorage only gives the first paint a head start and is overwritten on
 * every launch. Personal builds (VITE_PERSONAL=1) are unlocked. The public web
 * build is a landing target for shared links: premium stays locked there and
 * cannot be bought (see `canPurchase`).
 */
import { useSyncExternalStore } from 'react';
import { Capacitor } from '@capacitor/core';
import { NativePurchases } from '@capgo/native-purchases';
import { FEATURES } from '@/config/features';

export const PREMIUM_PRODUCT_ID = 'PG1516';
const CACHE_KEY = 'pubgolf-premium';

interface State {
  isPremium: boolean;
  /** Localized App Store price, e.g. "$4.99". Null until StoreKit answers. */
  price: string | null;
}

const alwaysUnlocked = () => FEATURES.premiumUnlocked;

/** Purchases only exist in the native iOS app. */
export const canPurchase = () => Capacitor.isNativePlatform();

function readCache(): boolean {
  try { return localStorage.getItem(CACHE_KEY) === '1'; } catch { return false; }
}
function writeCache(v: boolean) {
  try { localStorage.setItem(CACHE_KEY, v ? '1' : '0'); } catch { /* private mode */ }
}

let state: State = { isPremium: alwaysUnlocked() || (canPurchase() && readCache()), price: null };
const listeners = new Set<() => void>();
function setState(patch: Partial<State>) {
  state = { ...state, ...patch };
  listeners.forEach(l => l());
}

/** Re-reads what Apple says this Apple ID owns. Offline/errors keep the cached value. */
export async function refreshEntitlements(): Promise<boolean> {
  if (alwaysUnlocked()) return true;
  if (!canPurchase()) return false;
  try {
    const { purchases } = await NativePurchases.getPurchases({ onlyCurrentEntitlements: true });
    const owned = purchases.some(p => p.productIdentifier === PREMIUM_PRODUCT_ID && !p.revocationDate);
    writeCache(owned);
    setState({ isPremium: owned });
  } catch { /* StoreKit unavailable — keep cached value */ }
  return state.isPremium;
}

async function loadPrice() {
  try {
    const { product } = await NativePurchases.getProduct({ productIdentifier: PREMIUM_PRODUCT_ID });
    if (product?.priceString) setState({ price: product.priceString });
  } catch { /* product not live yet — paywall shows a generic label */ }
}

/** Resolves true if premium is active afterwards. Rejects on cancel or failure. */
export async function purchasePremium(): Promise<boolean> {
  await NativePurchases.purchaseProduct({ productIdentifier: PREMIUM_PRODUCT_ID });
  return refreshEntitlements();
}

/** Required by App Store guideline 3.1.1. Resolves true if premium is active afterwards. */
export async function restorePurchases(): Promise<boolean> {
  await NativePurchases.restorePurchases();
  return refreshEntitlements();
}

if (canPurchase() && !alwaysUnlocked()) {
  void refreshEntitlements();
  void loadPrice();
  // Ask-to-Buy approvals and purchases made elsewhere arrive here.
  void NativePurchases.addListener('transactionUpdated', () => { void refreshEntitlements(); });
}

export function useEntitlements(): State {
  return useSyncExternalStore(
    cb => { listeners.add(cb); return () => { listeners.delete(cb); }; },
    () => state,
  );
}
