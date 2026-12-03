// Sound, synthesised with WebAudio and nothing else: an engine hum that follows the
// speed, a scrape when the car drifts or runs off the road, and a short beep for each
// countdown light. No audio files, no network. Sound starts only after the player first
// interacts, so a silent page load stays silent.

export function createAudio() {
  let context = null;
  let engine = null;
  let engineGain = null;
  let noise = null;
  let noiseGain = null;
  let muted = false;
  let started = false;

  function ensure() {
    if (started) return true;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return false;
      context = new AudioContext();
      engine = context.createOscillator();
      engine.type = 'sawtooth';
      engine.frequency.value = 60;
      const filter = context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      engineGain = context.createGain();
      engineGain.gain.value = 0;
      engine.connect(filter);
      filter.connect(engineGain);
      engineGain.connect(context.destination);
      engine.start();

      const length = context.sampleRate;
      const buffer = context.createBuffer(1, length, context.sampleRate);
      const data = buffer.getChannelData(0);
      for (let index = 0; index < length; index += 1) data[index] = Math.random() * 2 - 1;
      noise = context.createBufferSource();
      noise.buffer = buffer;
      noise.loop = true;
      const noiseFilter = context.createBiquadFilter();
      noiseFilter.type = 'bandpass';
      noiseFilter.frequency.value = 900;
      noiseGain = context.createGain();
      noiseGain.gain.value = 0;
      noise.connect(noiseFilter);
      noiseFilter.connect(noiseGain);
      noiseGain.connect(context.destination);
      noise.start();
      started = true;
      return true;
    } catch {
      return false;
    }
  }

  function beep(frequency, seconds) {
    if (!ensure() || muted || !context) return;
    try {
      const osc = context.createOscillator();
      const gain = context.createGain();
      osc.type = 'sine';
      osc.frequency.value = frequency;
      gain.gain.setValueAtTime(0.12, context.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + seconds);
      osc.connect(gain);
      gain.connect(context.destination);
      osc.start();
      osc.stop(context.currentTime + seconds);
    } catch {
      // Sound is garnish: never let it break the game.
    }
  }

  return {
    /** Call from a user gesture (start, keypress): unlocks the context. */
    unlock() {
      if (ensure() && context && context.state === 'suspended') context.resume().catch(() => {});
    },
    /** Engine pitch and scrape follow the car, every frame. */
    update(speedRatio, drifting, offRoad) {
      if (!started || muted || !context) return;
      try {
        engine.frequency.value = 55 + speedRatio * 165;
        engineGain.gain.value = 0.045 + speedRatio * 0.05;
        noiseGain.gain.value = drifting || offRoad ? 0.05 : 0;
      } catch {
        // See above.
      }
    },
    countBeep(light) {
      beep(light === 0 ? 880 : 440, light === 0 ? 0.4 : 0.18);
    },
    finishBeep() {
      beep(660, 0.15);
      setTimeout(() => beep(880, 0.3), 160);
    },
    toggleMute() {
      muted = !muted;
      if (engineGain) engineGain.gain.value = 0;
      if (noiseGain) noiseGain.gain.value = 0;
      return muted;
    },
    isMuted() {
      return muted;
    },
  };
}
