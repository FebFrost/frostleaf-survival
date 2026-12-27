export type WorksCue = 'works_start' | 'works_open';
export const WORKS_SAMPLE_RATE = 24000;

// Render two independent one-shots. The world, not the audio clock, decides
// when the shutter reaches its stop (including pauses and restored games).
export function renderWorksCue(cue: WorksCue): Float32Array {
  const rate = WORKS_SAMPLE_RATE;
  const start = cue === 'works_start';
  const pcm = new Float32Array(rate * (start ? 0.86 : 0.68));
  let seed = 743;
  const noise = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 2147483648 - 1;
  };
  const tau = 2 * Math.PI;

  // Impact excites inharmonic modes in the sheet metal, with a much
  // shorter burst of contact noise. The brighter modes die first.
  function strike(at: number, hz: number, decay: number, gain: number) {
    const offset = Math.round(at * rate);
    for (let i = offset; i < pcm.length && i < offset + 7 * decay * rate; i++) {
      const t = (i - offset) / rate;
      const phase = tau * hz * t;
      const env = Math.exp(-t / decay);
      const body = Math.sin(phase) + 0.63 * Math.sin(phase * 2.37)
        + env * (0.44 * Math.sin(phase * 5.14) + 0.31 * Math.sin(phase * 8.71));
      pcm[i] += gain * Math.min(1, t * 5000) *
        (env * body + 2.2 * noise() * Math.exp(-t * 235));
    }
  }

  if (start) {
    // Relay contacts, drive engaging, then the first slats feeding onto the drum.
    strike(0, 710, 0.012, 0.105);
    strike(0.032, 458, 0.018, 0.079);
    strike(0.098, 116, 0.045, 0.13);
    let at = 0.16;
    for (let i = 0; i < 9; i++) {
      strike(at, 272 + noise() * 32, 0.024, 0.046 - i * 0.004);
      at += 0.092 - 0.008 * i;
    }
    let rumble = 0;
    for (let i = 0; i < pcm.length; i++) {
      const t = i / rate - 0.1;
      if (t < 0) continue;
      rumble += 0.12 * (noise() - rumble);
      const motor = Math.sin(tau * (64 * t + 38 * t * t));
      pcm[i] += (rumble * 0.16 + motor * 0.037) * Math.min(1, t * 16) * Math.min(1, (0.76 - t) * 2);
    }
  } else {
    // Final roller, heavy backstop and the pawl dropping into its seat.
    strike(0, 266, 0.025, 0.064);
    strike(0.057, 84, 0.076, 0.169);
    strike(0.059, 394, 0.082, 0.054);
    strike(0.148, 575, 0.035, 0.083);
    strike(0.176, 186, 0.042, 0.054);
  }

  for (let i = 0; i < pcm.length; i++) {
    pcm[i] = Math.tanh(pcm[i] * 1.6) * 0.55 * Math.min(1, (pcm.length - 1 - i) / 240);
  }
  return pcm;
}
