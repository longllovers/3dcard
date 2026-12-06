const LEVEL = 0.56;
const FADE_SECONDS = 4.8;
const DELAY_SECONDS = 0.24;

/** A gain envelope also works on iOS, where media.volume cannot fade playback. */
export function createLetterMusic(audio: HTMLAudioElement) {
  let context: AudioContext | null = null;
  let source: MediaElementAudioSourceNode | null = null;
  let gain: GainNode | null = null;
  let frame = 0;
  let started = false;
  let disposed = false;
  let muted = audio.muted;
  let fallbackLevel = 0;

  const ramp = (target: number, seconds: number, delay = 0, initial?: number) => {
    cancelAnimationFrame(frame);
    if (gain && context) {
      const now = context.currentTime;
      const from = initial ?? gain.gain.value;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(from, now);
      const values = new Float32Array(128);
      for (let i = 0; i < values.length; i++) {
        const t = i / (values.length - 1);
        values[i] = from + (target - from) * t * t * (3 - 2 * t);
      }
      gain.gain.setValueCurveAtTime(values, now + delay, seconds);
    } else {
      const from = initial ?? fallbackLevel;
      const beginning = performance.now() + delay * 1000;
      const tick = (now: number) => {
        if (disposed) return;
        const t = Math.max(0, Math.min(1, (now - beginning) / (seconds * 1000)));
        fallbackLevel = from + (target - from) * t * t * (3 - 2 * t);
        audio.volume = fallbackLevel;
        if (t < 1) frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    }
  };

  return {
    async play() {
      if (started || disposed) return;
      started = true;
      if (!context) {
        const AudioEngine = window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (AudioEngine) {
          try {
            context = new AudioEngine();
            source = context.createMediaElementSource(audio);
            gain = context.createGain();
            gain.gain.value = 0;
            source.connect(gain); gain.connect(context.destination);
          } catch {
            // If routing has begun, do not silently fall back to a disconnected source.
            if (source && context) source.connect(context.destination);
            gain = null;
          }
        }
      }
      audio.volume = gain ? 1 : 0;
      try {
        // Both calls begin synchronously in the user's flip gesture.
        await Promise.all([context?.resume(), audio.play()]);
        if (!disposed) ramp(muted ? 0 : LEVEL, FADE_SECONDS, DELAY_SECONDS);
      } catch { started = false; }
    },
    setMuted(next: boolean) {
      muted = next;
      audio.muted = next;
      if (!started) return;
      if (!next) {
        fallbackLevel = 0;
        ramp(LEVEL, 1.2, 0, 0);
      } else ramp(0, 0.15);
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(frame);
      audio.pause();
      source?.disconnect(); gain?.disconnect();
      if (context && context.state !== "closed") void context.close().catch(() => {});
    },
  };
}
