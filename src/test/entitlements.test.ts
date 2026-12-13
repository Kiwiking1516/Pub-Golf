import { beforeEach, describe, expect, it, vi } from 'vitest';

const getPurchases = vi.fn();
const purchaseProduct = vi.fn();
const restore = vi.fn();

vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => native } }));
vi.mock('@capgo/native-purchases', () => ({
  NativePurchases: {
    getPurchases: (...a: unknown[]) => getPurchases(...a),
    purchaseProduct: (...a: unknown[]) => purchaseProduct(...a),
    restorePurchases: (...a: unknown[]) => restore(...a),
    getProduct: vi.fn().mockResolvedValue({ product: { priceString: '$4.99' } }),
    addListener: vi.fn().mockResolvedValue({ remove: vi.fn() }),
  },
}));

let native = true;
const ID = 'PG1516';

describe('premium entitlement (native build)', () => {
  beforeEach(() => { native = true; vi.resetModules(); getPurchases.mockReset(); purchaseProduct.mockReset(); restore.mockReset(); localStorage.clear(); });

  it('is locked until StoreKit reports the purchase', async () => {
    getPurchases.mockResolvedValue({ purchases: [] });
    const m = await import('@/hooks/useEntitlements');
    expect(await m.refreshEntitlements()).toBe(false);
    getPurchases.mockResolvedValue({ purchases: [{ productIdentifier: ID }] });
    expect(await m.purchasePremium()).toBe(true);
  });

  it('ignores refunded and unrelated products', async () => {
    getPurchases.mockResolvedValue({ purchases: [{ productIdentifier: ID, revocationDate: '2026-01-01' }, { productIdentifier: 'other' }] });
    const m = await import('@/hooks/useEntitlements');
    expect(await m.refreshEntitlements()).toBe(false);
  });

  it('restore unlocks only when Apple returns the purchase', async () => {
    restore.mockResolvedValue(undefined);
    getPurchases.mockResolvedValue({ purchases: [{ productIdentifier: ID }] });
    const m = await import('@/hooks/useEntitlements');
    expect(await m.restorePurchases()).toBe(true);
  });

  it('keeps the cached value when StoreKit errors (offline)', async () => {
    localStorage.setItem('pubgolf-premium', '1');
    getPurchases.mockRejectedValue(new Error('offline'));
    const m = await import('@/hooks/useEntitlements');
    expect(await m.refreshEntitlements()).toBe(true);
  });

  it('web build stays locked, cannot purchase, and never touches StoreKit', async () => {
    native = false;
    localStorage.setItem('pubgolf-premium', '1');
    const m = await import('@/hooks/useEntitlements');
    expect(m.canPurchase()).toBe(false);
    expect(await m.refreshEntitlements()).toBe(false);
    expect(getPurchases).not.toHaveBeenCalled();
  });
});
