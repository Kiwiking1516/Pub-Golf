import { useState, useRef, useEffect } from 'react';
import { useGame } from '@/context/GameContext';
import { useLanguage } from '@/context/LanguageContext';
import { getRuleTypeColor, getRulesForCity } from '@/data/rules';
import { Switch } from '@/components/ui/switch';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Hole } from '@/types/game';
import { encodeCourse, buildShareUrl } from '@/utils/courseShare';
import { neutralizeDrinkLabel } from '@/utils/alcoholFree';
import qrcode from 'qrcode-generator';
import PinIcon from '@/components/PinIcon';
import Glyph from '@/components/Glyph';
import { toast } from 'sonner';


function HoleFlagBadge({ flag }: { flag: string }) {
  const { t } = useLanguage();
  const map: Record<string, string> = {
    signature: t('flag.signature'),
    turn: t('flag.turn'),
    finale: t('flag.finale'),
  };
  return (
    <span className="text-[10px] bg-gold/20 text-gold px-2 py-0.5 rounded-full font-bold inline-flex items-center gap-1">
      <PinIcon name={`moment-${flag}`} className="w-3.5 h-3.5" />
      {map[flag] || flag}
    </span>
  );
}

function HoleCard({ hole, index, onUpdate }: { hole: Hole; index: number; onUpdate: (h: Hole) => void }) {
  const [open, setOpen] = useState(false);
  const [subTab, setSubTab] = useState<'info' | 'rules'>('info');
  const { isGreenMode, surpriseMode, alcoholFreeMode, city } = useGame();
  const { t, lang } = useLanguage();
  const accentClass = isGreenMode ? 'text-green-accent' : 'text-gold';

  const ruleCount = hole.activeRules.length;

  return (
    <div className="bg-card rounded-lg border border-border overflow-hidden animate-fade-in">
      <button onClick={() => setOpen(!open)} className="w-full text-left p-3 flex items-center gap-3 tap-target">
        <span className={`font-display font-bold text-lg ${accentClass} w-7 text-center`}>{index + 1}</span>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-foreground font-medium text-sm truncate">{hole.name}</span>
            {hole.flags.map(f => <HoleFlagBadge key={f} flag={f} />)}
          </div>
          <div className="flex items-center gap-2 text-sand text-xs mt-0.5">
            <span>{neutralizeDrinkLabel(hole.drink, alcoholFreeMode, lang)}</span>
            <span>·</span>
            <span>{hole.time}</span>
          </div>
        </div>
        <span className="bg-muted text-foreground text-xs font-bold px-2.5 py-1 rounded-md">Par {hole.par}</span>
        {ruleCount > 0 && (
          <span className="bg-rule-fun/20 text-rule-fun text-[10px] font-bold px-2 py-0.5 rounded-full">{ruleCount}</span>
        )}
        {open ? <Glyph name="chevron-up" className="w-4 h-4 text-sand" /> : <Glyph name="chevron-down" className="w-4 h-4 text-sand" />}
      </button>

      {open && (
        <div className="border-t border-border">
          <div className="flex border-b border-border">
            <button
              onClick={() => setSubTab('info')}
              className={`flex-1 py-2 text-xs font-bold transition-colors ${subTab === 'info' ? accentClass + ' border-b-2 border-current' : 'text-sand'}`}
            >{t('course.info')}</button>
            <button
              onClick={() => setSubTab('rules')}
              className={`flex-1 py-2 text-xs font-bold transition-colors ${subTab === 'rules' ? accentClass + ' border-b-2 border-current' : 'text-sand'}`}
            >{t('course.rulesTab')} {ruleCount > 0 && `(${ruleCount})`}</button>
          </div>

          {subTab === 'info' ? (
            <div className="p-3 space-y-3">
              <Field label={t('course.venue')} value={hole.name} onChange={v => onUpdate({ ...hole, name: v.substring(0, 40) })} />
              <Field label={t('course.drink')} value={hole.drink} onChange={v => onUpdate({ ...hole, drink: v.substring(0, 40) })} />
              <Field label={t('course.time')} value={hole.time} onChange={v => onUpdate({ ...hole, time: v })} />
              <div className="flex items-center gap-3">
                <span className="text-sand text-xs w-16">Par</span>
                <button onClick={() => onUpdate({ ...hole, par: Math.max(1, hole.par - 1) })} className="bg-muted text-foreground w-9 h-9 rounded-lg font-bold tap-target" aria-label="−1"><Glyph name="minus" className="w-4 h-4 mx-auto" /></button>
                <span className="font-display font-bold text-foreground text-lg w-8 text-center">{hole.par}</span>
                <button onClick={() => onUpdate({ ...hole, par: Math.min(9, hole.par + 1) })} className="bg-muted text-foreground w-9 h-9 rounded-lg font-bold tap-target" aria-label="+1"><Glyph name="plus" className="w-4 h-4 mx-auto" /></button>
              </div>
              <div className="flex gap-2 flex-wrap">
                {(['signature', 'turn', 'finale'] as const).map(flag => {
                  const active = hole.flags.includes(flag);
                  return (
                    <button
                      key={flag}
                      onClick={() => {
                        const flags = active ? hole.flags.filter(f => f !== flag) : [...hole.flags, flag];
                        onUpdate({ ...hole, flags });
                      }}
                      className={`text-xs px-3 py-1.5 rounded-full border transition-colors tap-target ${active ? 'bg-gold/20 border-gold text-gold' : 'border-border text-sand'}`}
                    >
                      <PinIcon name={`moment-${flag}`} className="w-4 h-4 align-[-3px] mr-1" />
                      {t(`flag.${flag}`)}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="p-3 space-y-2 max-h-80 overflow-y-auto">
              {surpriseMode ? (
                <div className="text-center py-4">
                  <PinIcon name="moment-sparkle" className="w-8 h-8 mx-auto mb-2" />
                  <p className="text-sand text-xs">{t('course.surpriseModeDesc')}</p>
                </div>
              ) : (
                <>
                  {getRulesForCity(city).map(rule => {
                    const active = hole.activeRules.includes(rule.id);
                    return <RuleRow key={rule.id} rule={rule} active={active} onToggle={() => {
                      const ar = active ? hole.activeRules.filter(r => r !== rule.id) : [...hole.activeRules, rule.id];
                      onUpdate({ ...hole, activeRules: ar });
                    }} />;
                  })}
                  {ruleCount > 0 && (
                    <div className="mt-3 pt-3 border-t border-border">
                      <p className="text-sand text-xs">{t('course.activeRules')}: {ruleCount}</p>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function Field({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <div className="flex items-center gap-3">
      <span className="text-sand text-xs w-16 shrink-0">{label}</span>
      <input
        value={value}
        onChange={e => onChange(e.target.value)}
        className="flex-1 bg-input border border-border rounded-md px-3 py-2 text-foreground text-sm focus:outline-none focus:ring-1 focus:ring-ring"
      />
    </div>
  );
}

function RuleRow({ rule, active, onToggle }: { rule: import('@/types/game').Rule; active: boolean; onToggle: () => void }) {
  const [expanded, setExpanded] = useState(false);
  const { t } = useLanguage();
  const colorClass = `text-${getRuleTypeColor(rule.type)}`;
  const typeLabel = t(`rules.${rule.type}`);

  return (
    <div className={`rounded-lg border transition-colors ${active ? 'border-rule-fun/50 bg-rule-fun/5' : 'border-border'}`}>
        <div className="flex items-center gap-2 p-2 tap-target">
          <button
            onClick={onToggle}
            aria-pressed={active}
            aria-label={t(`rule.${rule.id}.name`)}
            className={`w-6 h-6 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors ${active ? 'border-rule-fun bg-rule-fun text-background' : 'border-sand'}`}
          >
            {active && <Glyph name="check" className="w-3.5 h-3.5" />}
          </button>
          <PinIcon name={`rule-${rule.id}`} className="w-7 h-7" />
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-foreground text-sm font-medium truncate">{t(`rule.${rule.id}.name`)}</span>
              <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-${getRuleTypeColor(rule.type)}/20 ${colorClass}`}>
                {typeLabel}
              </span>
            </div>
            <p className="text-sand text-[11px] truncate">{t(`rule.${rule.id}.short`)}</p>
        </div>
        <button onClick={() => setExpanded(!expanded)} className="text-sand tap-target p-1">
          {expanded ? <Glyph name="chevron-up" className="w-3 h-3" /> : <Glyph name="chevron-down" className="w-3 h-3" />}
        </button>
      </div>
      {expanded && <p className="px-3 pb-2 text-sand text-xs leading-relaxed">{t(`rule.${rule.id}.desc`)}</p>}
    </div>
  );
}
function QRCanvas({ url }: { url: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { t } = useLanguage();
  const [qrError, setQrError] = useState(false);

  useEffect(() => {
    if (!canvasRef.current || !url) return;
    try {
      const qr = qrcode(0, 'M');
      qr.addData(url);
      qr.make();
      const canvas = canvasRef.current;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const moduleCount = qr.getModuleCount();
      const cellSize = Math.floor(200 / moduleCount);
      const size = cellSize * moduleCount;
      canvas.width = size;
      canvas.height = size;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, size, size);
      ctx.fillStyle = '#000000';
      for (let row = 0; row < moduleCount; row++) {
        for (let col = 0; col < moduleCount; col++) {
          if (qr.isDark(row, col)) {
            ctx.fillRect(col * cellSize, row * cellSize, cellSize, cellSize);
          }
        }
      }
      setQrError(false);
    } catch {
      setQrError(true);
    }
  }, [url]);

  if (qrError) {
    return <p className="text-sand text-xs text-center">{t('course.qrTooLong')}</p>;
  }
  return <canvas ref={canvasRef} className="mx-auto rounded-lg bg-white p-2" style={{ width: 200, height: 200 }} />;
}

export default function CourseTab() {
  const { holes, updateHole, resetCourse, shuffleCourse, randomizeRules, clearAllRules, isGreenMode, surpriseMode, setSurpriseMode, city, mode } = useGame();
  const { t } = useLanguage();
  const accentClass = isGreenMode ? 'text-green-accent' : 'text-gold';
  const totalPar = holes.reduce((s, h) => s + h.par, 0);
  const totalRules = holes.reduce((s, h) => s + h.activeRules.length, 0);
  const [showShare, setShowShare] = useState(false);
  const [copied, setCopied] = useState(false);

  const shareUrl = city && mode ? buildShareUrl(encodeCourse(holes, city, mode)) : '';


  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error(t('course.copyFailed'));
    }
  };

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between p-4 pb-2">
        <h2 className={`font-display font-bold text-lg ${accentClass}`}>{t('course.editor')}</h2>
        <div className="flex items-center gap-3">
          <button
            onClick={() => setShowShare(true)}
            className="text-sand text-xs flex items-center gap-1 tap-target hover:text-foreground transition-colors"
          >
            <Glyph name="share" className="w-3.5 h-3.5" /> {t('course.share')}
          </button>
          <button
            onClick={() => { if (window.confirm(t('course.shuffle_confirm'))) shuffleCourse(); }}
            className="text-sand text-xs flex items-center gap-1 tap-target hover:text-foreground transition-colors"
          >
            <Glyph name="shuffle" className="w-3.5 h-3.5" /> {t('course.shuffle')}
          </button>
          <button
            onClick={() => { if (window.confirm(t('course.reset_confirm'))) resetCourse(); }}
            className="text-sand text-xs flex items-center gap-1 tap-target hover:text-foreground transition-colors"
          >
            <Glyph name="reset" className="w-3.5 h-3.5" /> {t('course.reset')}
          </button>
        </div>
      </div>

      {/* Share Dialog */}
      <Dialog open={showShare} onOpenChange={setShowShare}>
        <DialogContent className="max-w-sm mx-auto bg-card border-border">
          <DialogHeader>
            <DialogTitle className={accentClass}>{t('course.share')}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="flex gap-2">
              <input
                readOnly
                // Out of the tab order so the dialog does not autofocus it:
                // iOS selects a focused link, and that swallows the tap on Copy.
                tabIndex={-1}
                aria-label={t('course.share')}
                value={shareUrl}
                className="flex-1 bg-input border border-border rounded-md px-3 py-2 text-foreground text-xs focus:outline-none truncate"
              />
              <button
                onClick={handleCopy}
                className="bg-muted text-foreground px-3 py-2 rounded-md text-xs font-medium flex items-center gap-1 hover:bg-accent transition-colors"
              >
                {copied ? <Glyph name="check" className="w-3.5 h-3.5" /> : <Glyph name="copy" className="w-3.5 h-3.5" />}
                {copied ? t('course.copied') : t('course.copy')}
              </button>
            </div>
            <QRCanvas url={shareUrl} />
            <p className="text-sand text-xs text-center">{t('course.shareNote')}</p>
          </div>
        </DialogContent>
      </Dialog>

      {/* Surprise Mode toggle */}
      <div className="flex items-center justify-between px-4 pb-2">
        <div className="flex items-center gap-2">
          <PinIcon name="moment-sparkle" className="w-5 h-5" />
          <div>
            <span className="text-foreground text-xs font-bold">{t('course.surpriseMode')}</span>
            {surpriseMode && <p className="text-sand text-[10px]">{t('course.surpriseModeDesc')}</p>}
          </div>
        </div>
        <Switch checked={surpriseMode} onCheckedChange={on => {
          // Surprise mode wipes every rule.
          if (on && totalRules > 0 && !window.confirm(t('course.clearRules_confirm'))) return;
          setSurpriseMode(on);
        }} aria-label={t('course.surpriseMode')} />
      </div>

      {!surpriseMode && (
        <div className="flex items-center gap-2 px-4 pb-2">
          <button
            onClick={() => randomizeRules()}
            className="text-rule-fun text-xs flex items-center gap-1 tap-target hover:opacity-80 transition-opacity bg-rule-fun/10 px-2.5 py-1.5 rounded-lg"
          >
            <PinIcon name="moment-dice" className="w-4 h-4" /> {t('course.randomizeRules')}
          </button>
          <button
            onClick={() => { if (window.confirm(t('course.clearRules_confirm'))) clearAllRules(); }}
            className="text-sand text-xs flex items-center gap-1 tap-target hover:text-foreground transition-colors bg-muted px-2.5 py-1.5 rounded-lg"
          >
            <Glyph name="trash" className="w-3.5 h-3.5" /> {t('course.clearRules')}
          </button>
        </div>
      )}

      <div className="flex-1 overflow-y-auto px-4 space-y-2 pb-4">
        {holes.map((hole, i) => (
          <HoleCard key={i} hole={hole} index={i} onUpdate={h => updateHole(i, h)} />
        ))}
      </div>

      <div className="px-4 py-3 border-t border-border bg-card flex items-center justify-between text-xs">
        <span className="text-sand">{t('course.totalPar')}: <span className={`font-bold ${accentClass}`}>{totalPar}</span></span>
        <span className="text-sand">{t('course.rules')}: <span className="font-bold text-rule-fun">{totalRules}</span></span>
      </div>
    </div>
  );
}
