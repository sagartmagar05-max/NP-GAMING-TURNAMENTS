// Sound-effect alerts (no spoken TTS voice synthesis)
let sharedAlertAudioCtx: AudioContext | null = null;

function getAlertAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!sharedAlertAudioCtx || sharedAlertAudioCtx.state === 'closed') {
      sharedAlertAudioCtx = new AudioCtx();
    }
    if (sharedAlertAudioCtx.state === 'suspended') {
      void sharedAlertAudioCtx.resume().catch(() => {});
    }
    return sharedAlertAudioCtx;
  } catch {
    return null;
  }
}

export function unlockAudioContext(): void {
  const ctx = getAlertAudioContext();
  if (ctx && ctx.state === 'suspended') {
    void ctx.resume().catch(() => {});
  }
}

export function playEliminationSoundEffect(): void {
  const ctx = getAlertAudioContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const notes: Array<{
      freq: number;
      endFreq: number;
      delay: number;
      dur: number;
      type: OscillatorType;
      gain: number;
    }> = [
      { freq: 720, endFreq: 380, delay: 0, dur: 0.18, type: 'triangle', gain: 0.08 },
      { freq: 480, endFreq: 220, delay: 0.14, dur: 0.24, type: 'sine', gain: 0.1 },
    ];
    for (const n of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = n.type;
      osc.frequency.setValueAtTime(n.freq, now + n.delay);
      osc.frequency.exponentialRampToValueAtTime(n.endFreq, now + n.delay + n.dur);
      gain.gain.setValueAtTime(0.001, now + n.delay);
      gain.gain.linearRampToValueAtTime(n.gain, now + n.delay + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + n.delay + n.dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + n.delay);
      osc.stop(now + n.delay + n.dur + 0.03);
    }
  } catch {
    // ignore audio errors
  }
}
