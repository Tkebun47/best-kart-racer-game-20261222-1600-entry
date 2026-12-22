// audio.js — original WebAudio synthesis: engine hum tied to speed, drift
// screech, item chimes, countdown beeps and a finish fanfare. No audio files.

export function createAudio() {
  let ctx = null;
  let master = null;
  let engineOsc = null;
  let engineOsc2 = null;
  let engineGain = null;
  let engineFilter = null;
  let driftGain = null;
  let muted = false;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.85;
    master.connect(ctx.destination);

    // Engine: two detuned saws through a lowpass, pitch follows speed.
    engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 420;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 55;
    engineOsc2 = ctx.createOscillator();
    engineOsc2.type = 'square';
    engineOsc2.frequency.value = 28;
    const g2 = ctx.createGain();
    g2.gain.value = 0.5;
    engineOsc.connect(engineFilter);
    engineOsc2.connect(g2);
    g2.connect(engineFilter);
    engineFilter.connect(engineGain);
    engineGain.connect(master);
    engineOsc.start();
    engineOsc2.start();

    // Drift screech: looped noise through a bandpass, gain gated by drifting.
    const noiseLen = ctx.sampleRate;
    const buffer = ctx.createBuffer(1, noiseLen, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < noiseLen; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 1150;
    band.Q.value = 2.4;
    driftGain = ctx.createGain();
    driftGain.gain.value = 0;
    noise.connect(band);
    band.connect(driftGain);
    driftGain.connect(master);
    noise.start();
    return true;
  }

  function tone(freq, dur, type = 'sine', vol = 0.22, when = 0, slideTo = 0) {
    if (!ctx) return;
    const t0 = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  function noiseBurst(dur, vol, freqFrom, freqTo) {
    if (!ctx) return;
    const t0 = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 0.9;
    filter.frequency.setValueAtTime(freqFrom, t0);
    filter.frequency.exponentialRampToValueAtTime(freqTo, t0 + dur);
    const gain = ctx.createGain();
    gain.gain.value = vol;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start(t0);
  }

  return {
    unlock() { ensure(); },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.85;
      return muted;
    },
    engine(speedPct, racing, drifting, boosting) {
      if (!ctx) return;
      const t = ctx.currentTime;
      const base = 52 + speedPct * 148 + (boosting ? 26 : 0);
      engineOsc.frequency.setTargetAtTime(base, t, 0.06);
      engineOsc2.frequency.setTargetAtTime(base * 0.5 + 2, t, 0.06);
      engineFilter.frequency.setTargetAtTime(360 + speedPct * 1500, t, 0.08);
      engineGain.gain.setTargetAtTime(racing ? 0.055 + speedPct * 0.05 : 0, t, 0.09);
      driftGain.gain.setTargetAtTime(drifting && racing ? 0.07 : 0, t, 0.05);
    },
    play(name) {
      if (!ensure()) return;
      switch (name) {
        case 'countBeep': tone(440, 0.22, 'square', 0.16); break;
        case 'go': tone(880, 0.55, 'square', 0.2); tone(1320, 0.55, 'sine', 0.14, 0.02); break;
        case 'pickup': tone(660, 0.12, 'sine', 0.22); tone(990, 0.16, 'sine', 0.22, 0.08); break;
        case 'star': tone(1560, 0.14, 'sine', 0.16); break;
        case 'starBurst':
          [1046, 1318, 1568, 2093].forEach((f, i) => tone(f, 0.2, 'sine', 0.2, i * 0.07));
          break;
        case 'boost': noiseBurst(0.7, 0.3, 500, 2600); tone(220, 0.6, 'sawtooth', 0.1, 0, 660); break;
        case 'pad': noiseBurst(0.45, 0.22, 700, 2400); break;
        case 'driftBoost': noiseBurst(0.5, 0.24, 600, 2200); break;
        case 'shield': tone(523, 0.3, 'sine', 0.2); tone(784, 0.36, 'sine', 0.18, 0.1); break;
        case 'shieldBlock': tone(1180, 0.18, 'triangle', 0.24); break;
        case 'oilDrop': tone(320, 0.3, 'sine', 0.2, 0, 90); break;
        case 'spin': tone(700, 0.7, 'sawtooth', 0.13, 0, 140); noiseBurst(0.5, 0.16, 1400, 500); break;
        case 'bump': tone(95, 0.22, 'sine', 0.4); noiseBurst(0.18, 0.2, 300, 120); break;
        case 'bumpWin': tone(95, 0.2, 'sine', 0.34); tone(880, 0.25, 'square', 0.14, 0.06); break;
        case 'overtake': tone(784, 0.14, 'square', 0.13); tone(1046, 0.2, 'square', 0.13, 0.1); break;
        case 'lap': tone(659, 0.18, 'square', 0.15); tone(988, 0.26, 'square', 0.15, 0.14); break;
        case 'finalLap':
          [659, 784, 988, 1318].forEach((f, i) => tone(f, 0.24, 'square', 0.15, i * 0.12));
          break;
        case 'finish':
          [523, 659, 784, 1046, 784, 1046, 1318].forEach((f, i) => tone(f, 0.42, 'triangle', 0.24, i * 0.16));
          noiseBurst(1.1, 0.1, 3000, 5000);
          break;
        case 'click': tone(740, 0.09, 'sine', 0.18); break;
        default: break;
      }
    },
  };
}
