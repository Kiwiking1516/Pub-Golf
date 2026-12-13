import { pinSrc } from '@/utils/pinIcons';

// Tap bounce: one delegated listener, so tapping a button bounces the icons in it.
if (typeof document !== 'undefined') {
  document.addEventListener('click', e => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const hit = (e.target as Element).closest?.('button, .pin');
    if (!hit) return;
    const icons = hit.matches('.pin') ? [hit] : Array.from(hit.querySelectorAll('.pin'));
    icons.forEach(icon => icon.animate?.(
      [{ transform: 'scale(1)' }, { transform: 'scale(.82)' }, { transform: 'scale(1.15)' }, { transform: 'scale(1)' }],
      { duration: 280 },
    ));
  }, true);
}

export default function PinIcon({ name, className = 'w-5 h-5', alt = '' }: { name: string; className?: string; alt?: string }) {
  return <img src={pinSrc(name)} alt={alt} draggable={false} className={`pin inline-block shrink-0 ${className}`} />;
}
