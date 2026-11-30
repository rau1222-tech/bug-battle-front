import matchStart from '@/assets/audio/sfx/match-start.wav';
import roundChange from '@/assets/audio/sfx/round-change.wav';
import cardPlay from '@/assets/audio/sfx/card-play.wav';
import cardDraw from '@/assets/audio/sfx/card-draw.wav';
import hit from '@/assets/audio/sfx/hit.wav';
import powerUp from '@/assets/audio/sfx/power-up.wav';
import { getSettings } from '@/lib/settings';

/** Game sound effects bundled with the app (regenerate with `node scripts/generate-sfx.mjs`). */
export const SFX = { matchStart, roundChange, cardPlay, cardDraw, hit, powerUp } as const;
export type SfxName = keyof typeof SFX;

/** Plays an audio file honoring the user's sound settings. */
export function playAudio(src?: string) {
  if (!src) return;
  const { soundEnabled, volume } = getSettings();
  if (!soundEnabled || volume === 0) return;
  const audio = new Audio(src);
  audio.volume = volume;
  // Autoplay rejections and transient playback errors are harmless
  void audio.play()?.catch(() => {});
}

export function playSfx(name: SfxName) {
  playAudio(SFX[name]);
}
