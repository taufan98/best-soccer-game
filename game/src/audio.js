// Coral Bay Cup — all sound is synthesised with WebAudio, no audio files.
// Kick thump, referee whistle, goal cheer (filtered noise), UI blip.

export function createAudio() {
  const audio = {
    context: null,
    muted: false,
    master: null,
  };

  function ensureContext() {
    if (audio.context) return audio.context;
    try {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return null;
      audio.context = new Ctor();
      audio.master = audio.context.createGain();
      audio.master.gain.value = 0.5;
      audio.master.connect(audio.context.destination);
    } catch {
      audio.context = null;
    }
    return audio.context;
  }

  function now() {
    const ctx = ensureContext();
    return ctx ? ctx.currentTime : 0;
  }

  function tone(freq, dur, type, gain, slideTo) {
    const ctx = ensureContext();
    if (!ctx || audio.muted) return;
    try {
      if (ctx.state === 'suspended') void ctx.resume();
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now());
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now() + dur);
      g.gain.setValueAtTime(gain, now());
      g.gain.exponentialRampToValueAtTime(0.001, now() + dur);
      osc.connect(g);
      g.connect(audio.master);
      osc.start(now());
      osc.stop(now() + dur + 0.02);
    } catch {
      // Sound is garnish: a failure must never stop the game.
    }
  }

  function noise(dur, gain, filterFreq) {
    const ctx = ensureContext();
    if (!ctx || audio.muted) return;
    try {
      if (ctx.state === 'suspended') void ctx.resume();
      const length = Math.max(1, Math.floor(ctx.sampleRate * dur));
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = filterFreq;
      filter.Q.value = 0.7;
      const g = ctx.createGain();
      g.gain.setValueAtTime(gain, now());
      g.gain.exponentialRampToValueAtTime(0.001, now() + dur);
      source.connect(filter);
      filter.connect(g);
      g.connect(audio.master);
      source.start(now());
      source.stop(now() + dur);
    } catch {
      // See above: never let sound break play.
    }
  }

  return {
    get muted() {
      return audio.muted;
    },
    toggleMute() {
      audio.muted = !audio.muted;
      return audio.muted;
    },
    unlock() {
      ensureContext();
    },
    // A low thump when a foot meets the ball.
    kick(power = 1) {
      tone(150, 0.09, 'sine', 0.5 * power, 55);
      noise(0.05, 0.15 * power, 900);
    },
    // Two short blasts: kickoff and full time.
    whistle(long = false) {
      tone(2350, long ? 0.55 : 0.16, 'square', 0.12);
      tone(2480, long ? 0.55 : 0.16, 'square', 0.08);
      if (long) {
        setTimeout(() => tone(2350, 0.5, 'square', 0.12), 650);
        setTimeout(() => tone(2480, 0.5, 'square', 0.08), 650);
      }
    },
    // A rising crowd roar for a goal: noise swell plus a happy little arpeggio.
    cheer() {
      noise(1.6, 0.35, 700);
      noise(1.2, 0.2, 1400);
      [523, 659, 784, 1047].forEach((freq, i) => {
        setTimeout(() => tone(freq, 0.22, 'triangle', 0.16), i * 110);
      });
    },
    // Menu clicks and button taps.
    blip() {
      tone(660, 0.07, 'triangle', 0.18, 880);
    },
    // A soft tick when the ball hits a post.
    post() {
      tone(1180, 0.12, 'triangle', 0.22, 700);
    },
  };
}
