import { useState } from 'react';
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import { useLanguage } from '@/context/LanguageContext';
import { useToast } from '@/hooks/use-toast';
import { canPurchase, purchasePremium, restorePurchases, useEntitlements } from '@/hooks/useEntitlements';
import { Crown, MapPin, PenSquare, RotateCcw, Share2, X } from 'lucide-react';

export type PremiumFeature = 'gps' | 'builder' | 'share';

interface PaywallProps {
  open: boolean;
  onClose: () => void;
  highlight?: PremiumFeature;
}

const FEATURES: { id: PremiumFeature; icon: typeof MapPin }[] = [
  { id: 'gps', icon: MapPin },
  { id: 'builder', icon: PenSquare },
  { id: 'share', icon: Share2 },
];

export default function Paywall({ open, onClose, highlight }: PaywallProps) {
  const { t } = useLanguage();
  const { toast } = useToast();
  const { isPremium, price } = useEntitlements();
  const [busy, setBusy] = useState<'buy' | 'restore' | null>(null);

  const handleUnlock = async () => {
    setBusy('buy');
    try {
      if (await purchasePremium()) {
        toast({ title: t('premium.unlocked') });
        onClose();
      }
    } catch (e) {
      // A cancelled purchase sheet is not an error worth shouting about.
      if (!/cancel/i.test(String((e as Error)?.message ?? e))) toast({ title: t('premium.error') });
    } finally {
      setBusy(null);
    }
  };

  const handleRestore = async () => {
    setBusy('restore');
    try {
      const ok = await restorePurchases();
      toast({ title: ok ? t('premium.restored') : t('premium.restoreFailed') });
      if (ok) onClose();
    } catch {
      toast({ title: t('premium.restoreFailed') });
    } finally {
      setBusy(null);
    }
  };

  return (
    <Sheet open={open} onOpenChange={v => !v && onClose()}>
      <SheetContent side="bottom" aria-describedby={undefined} onOpenAutoFocus={e => e.preventDefault()} className="max-h-[90vh] overflow-y-auto bg-background z-[2000] [&>button.absolute]:hidden" style={{ paddingBottom: 'max(2rem, env(safe-area-inset-bottom))' }}>
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Crown className="w-5 h-5 text-gold" aria-hidden="true" />
            <SheetTitle className="font-display font-bold text-lg text-foreground">{t('premium.title')}</SheetTitle>
          </div>
          <button onClick={onClose} className="text-sand hover:text-foreground tap-target p-1" aria-label="Close">
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-foreground text-sm font-medium mb-1">
          {!canPurchase() ? t('premium.webNote') : price ? t('premium.prompt').replace('{price}', price) : t('premium.promptNoPrice')}
        </p>
        {canPurchase() && <p className="text-sand text-xs mb-5">{t('premium.tagline')}</p>}
        {!canPurchase() && <div className="mb-5" />}

        <div className="space-y-3 mb-6">
          {FEATURES.map(({ id, icon: Icon }) => {
            const on = highlight === id;
            return (
              <div
                key={id}
                className={`flex items-start gap-3 p-3 rounded-lg border ${on ? 'border-gold bg-gold/10' : 'border-border bg-card'}`}
              >
                <Icon className={`w-5 h-5 shrink-0 mt-0.5 ${on ? 'text-gold' : 'text-sand'}`} aria-hidden="true" />
                <div className="flex-1 min-w-0">
                  <p className="text-foreground text-sm font-medium">{t(`premium.feature.${id}`)}</p>
                  <p className="text-sand text-xs mt-0.5">{t(`premium.feature.${id}.desc`)}</p>
                </div>
              </div>
            );
          })}
        </div>

        {!canPurchase() ? null : isPremium ? (
          <div className="bg-gold/10 border border-gold rounded-lg p-4 text-center">
            <p className="text-gold font-bold">{t('premium.unlocked')}</p>
          </div>
        ) : (
          <>
            <button
              onClick={handleUnlock}
              disabled={busy !== null}
              className="w-full bg-gold text-background font-display font-bold py-4 rounded-lg tap-target hover:opacity-90 transition-opacity disabled:opacity-50"
            >
              {busy === 'buy' ? t('premium.unlocking') : price ? t('premium.unlockFor').replace('{price}', price) : t('premium.unlock')}
            </button>
            <button
              onClick={handleRestore}
              disabled={busy !== null}
              className="w-full mt-2 text-sand text-xs flex items-center justify-center gap-1.5 tap-target hover:text-foreground transition-colors py-2 disabled:opacity-50"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              {busy === 'restore' ? t('premium.restoring') : t('premium.restore')}
            </button>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
