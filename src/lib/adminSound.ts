// Lightweight Web Audio API chime generator for the De Sista's Admin Portal.
// Requires zero external audio files and safely handles locked AudioContexts.

export type AdminChimeKind = 'order' | 'pickup' | 'subscriber' | 'cancel';

const SOUND_PREF_KEY = 'de_sistas_admin_sound_enabled';

let sharedCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedCtx) {
    sharedCtx = new Ctor();
  }
  if (sharedCtx.state === 'suspended') {
    void sharedCtx.resume().catch(() => {
      // Browser requires a user gesture before audio playback
    });
  }
  return sharedCtx;
}

export function isAdminSoundEnabled(): boolean {
  try {
    const raw = localStorage.getItem(SOUND_PREF_KEY);
    return raw === null ? true : raw === 'true';
  } catch {
    return true;
  }
}

export function setAdminSoundEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(SOUND_PREF_KEY, String(enabled));
  } catch {
    // Ignore storage errors
  }
}

function playTone(
  ctx: AudioContext,
  freq: number,
  startOffsetSec: number,
  durationSec: number,
  peakGain: number,
  type: OscillatorType = 'sine',
) {
  const now = ctx.currentTime + startOffsetSec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(peakGain, now + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + durationSec + 0.02);
}

/**
 * Plays a crisp, pleasant shop notification chime tailored to the event type.
 */
export function playAdminChime(kind: AdminChimeKind = 'order'): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    if (kind === 'pickup') {
      // Celebratory 3-note triad (C6 -> E6 -> G6)
      playTone(ctx, 1046.5, 0, 0.22, 0.16, 'triangle');
      playTone(ctx, 1318.5, 0.11, 0.24, 0.16, 'triangle');
      playTone(ctx, 1568.0, 0.22, 0.34, 0.18, 'sine');
    } else if (kind === 'subscriber') {
      // Gentle single soft ping (A5)
      playTone(ctx, 880, 0, 0.28, 0.12, 'sine');
    } else if (kind === 'cancel') {
      // Subtle descending 2-note tone (E5 -> C5)
      playTone(ctx, 659.25, 0, 0.2, 0.13, 'triangle');
      playTone(ctx, 523.25, 0.14, 0.26, 0.13, 'sine');
    } else {
      // Crisp 2-note ascending shop register chime (C6 -> E6)
      playTone(ctx, 1046.5, 0, 0.22, 0.18, 'triangle');
      playTone(ctx, 1318.5, 0.13, 0.35, 0.2, 'sine');
    }
  } catch {
    // Never break UI if audio playback fails
  }
}
