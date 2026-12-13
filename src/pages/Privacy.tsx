import { useNavigate } from 'react-router-dom';
import { useLanguage } from '@/context/LanguageContext';
import Glyph from '@/components/Glyph';

export default function Privacy() {
  const navigate = useNavigate();
  const { t } = useLanguage();
  return (
    <div className="bg-deep-green overflow-y-auto overscroll-contain pt-safe" style={{ height: 'var(--app-height)', WebkitOverflowScrolling: 'touch' }}>
      <div className="max-w-md mx-auto px-5 py-6">
        <button
          onClick={() => navigate('/')}
          className="flex items-center gap-1 text-sand text-sm mb-4 tap-target hover:text-foreground transition-colors"
          aria-label="Back"
        >
          <Glyph name="chevron-left" className="w-5 h-5" />
        </button>
        <article className="prose prose-invert max-w-none text-foreground">
          <p className="whitespace-pre-line text-sm leading-relaxed text-foreground/90">
            {t('privacy.body')}
          </p>
        </article>
      </div>
    </div>
  );
}
