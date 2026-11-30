import { motion } from 'framer-motion';
import { Brain, Swords } from 'lucide-react';
import { useI18n } from '@/i18n';
import { BUG_RULES } from '@/game/onlineEngine';
import { BUG_TINT } from './BugCentral';
import { Ability, InspectorOverlay, Section, Stat } from './CardInspector';

interface BugInspectorProps {
  bugId: string;
  complexity: number;
  maxComplexity: number;
  power: number;
  onClose: () => void;
}

export default function BugInspector({ bugId, complexity, maxComplexity, power, onClose }: BugInspectorProps) {
  const { t } = useI18n();
  const bugName = BUG_RULES.find((b) => b.id === bugId)?.nombre ?? 'Bug';

  return (
    <InspectorOverlay
      label={bugName}
      onClose={onClose}
      panelClassName="from-emerald-700/30 border-emerald-400/50"
      visual={
        <motion.div
          initial={{ scale: 0.6, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 220, damping: 20, delay: 0.05 }}
          style={{ width: 'clamp(7rem, min(32vw, 30dvh), 15rem)', aspectRatio: '1' }}
        >
          <video
            src="/assets/Bug.webm"
            className={`w-full h-full object-contain drop-shadow-[0_0_30px_rgba(100,255,100,0.35)] ${BUG_TINT[bugId] ?? ''}`}
            muted
            playsInline
            disablePictureInPicture
            autoPlay
            loop
          />
        </motion.div>
      }
    >
      <h2 className="font-display font-black text-xl sm:text-2xl tracking-wide text-amber-50 leading-tight">{bugName}</h2>
      <div className="mt-2 flex flex-wrap gap-1.5 text-[10px] sm:text-xs font-display tracking-wider uppercase">
        <span className="rounded-full border border-emerald-400/50 bg-emerald-900/40 px-2 py-0.5 text-emerald-200">{t('game.inspect.bugTag')}</span>
      </div>

      <p className="mt-3 text-sm sm:text-base font-body italic text-stone-300 leading-snug">{t('game.inspect.bugDesc')}</p>

      <div className="mt-4 grid grid-cols-2 gap-2">
        <Stat icon={<Brain className="w-4 h-4 text-emerald-300" />} label={t('game.inspect.complexity')} value={`${complexity}/${maxComplexity}`} />
        <Stat icon={<Swords className="w-4 h-4 text-red-300" />} label={t('game.inspect.counter')} value={power} />
      </div>

      <Section title={t('game.inspect.skills')}>
        {power > 0 ? (
          <Ability
            icon={Swords}
            name={t('game.inspect.counter')}
            description={t('game.inspect.counterDesc', { value: power })}
            chips={[t('game.inspect.counterChip', { value: power }), t('game.inspect.counterTarget')]}
          />
        ) : (
          <p className="text-xs text-stone-500 italic">{t('game.inspect.noCounter')}</p>
        )}
      </Section>
    </InspectorOverlay>
  );
}
