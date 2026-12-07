// 轻柔生日钢琴伴奏（Web Audio API 合成，无需外部音频文件）
export function createPianoAudio() {
  let ctx = null;
  let master = null;
  let muted = false;
  let playing = false;
  let timerId = null;

  const midiToFreq = (m) => 440 * Math.pow(2, (m - 69) / 12);

  // 舒缓温暖版钢琴编曲
  const SCORE = [
    [60, 0.0, 0.65, 0.45, 41], [60, 0.65, 0.45, 0.42, null],
    [62, 1.1, 0.95, 0.50, 48], [60, 2.05, 0.95, 0.48, 53],
    [65, 3.0, 0.95, 0.54, 41], [64, 3.95, 1.8, 0.48, 48],

    [60, 6.0, 0.65, 0.45, 48], [60, 6.65, 0.45, 0.42, null],
    [62, 7.1, 0.95, 0.50, 43], [60, 8.05, 0.95, 0.48, 52],
    [67, 9.0, 0.95, 0.56, 48], [65, 9.95, 1.85, 0.52, 41],

    [60, 12.0, 0.65, 0.46, 41], [60, 12.65, 0.45, 0.44, null],
    [72, 13.1, 0.95, 0.58, 53], [69, 14.05, 0.95, 0.54, 57],
    [65, 15.0, 0.95, 0.52, 46], [64, 15.95, 0.95, 0.48, 53],
    [62, 16.9, 1.65, 0.48, 43],

    [70, 18.8, 0.65, 0.52, 46], [70, 19.45, 0.45, 0.48, null],
    [69, 19.9, 0.95, 0.55, 41], [65, 20.85, 0.95, 0.50, 48],
    [67, 21.8, 0.95, 0.54, 48], [65, 22.75, 2.5, 0.56, 41],
  ];

  function playNote(midi, when, dur, vel) {
    if (!ctx || !master || muted) return;
    const freq = midiToFreq(midi);
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    const subGain = ctx.createGain();

    osc1.type = "triangle";
    osc1.frequency.setValueAtTime(freq, when);
    osc2.type = "sine";
    osc2.frequency.setValueAtTime(freq * 2, when);
    subGain.gain.setValueAtTime(0.16, when);

    filter.type = "lowpass";
    filter.frequency.setValueAtTime(Math.min(3400, freq * 5), when);
    filter.frequency.exponentialRampToValueAtTime(Math.max(420, freq * 1.4), when + dur);

    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.linearRampToValueAtTime(vel * 0.32, when + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0008, when + dur + 0.85);

    osc1.connect(filter);
    osc2.connect(subGain);
    subGain.connect(filter);
    filter.connect(gain);
    gain.connect(master);

    osc1.start(when);
    osc2.start(when);
    osc1.stop(when + dur + 0.9);
    osc2.stop(when + dur + 0.9);
  }

  function scheduleCycle() {
    if (!playing || !ctx) return;
    const now = ctx.currentTime + 0.08;
    const tempo = 0.64;
    for (const [m, beat, dur, vel, bass] of SCORE) {
      playNote(m, now + beat * tempo, dur * tempo, vel);
      if (bass) {
        playNote(bass, now + beat * tempo, dur * tempo * 1.75, vel * 0.5);
        playNote(bass + 7, now + (beat + 0.35) * tempo, dur * tempo * 1.2, vel * 0.3);
      }
    }
    timerId = setTimeout(scheduleCycle, 26.2 * tempo * 1000);
  }

  function start() {
    try {
      if (!ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        ctx = new AudioCtx();
        master = ctx.createGain();
        master.gain.value = muted ? 0 : 0.7;

        const delay = ctx.createDelay();
        delay.delayTime.value = 0.36;
        const fb = ctx.createGain();
        fb.gain.value = 0.28;
        const wet = ctx.createGain();
        wet.gain.value = 0.24;

        master.connect(ctx.destination);
        master.connect(delay);
        delay.connect(fb);
        fb.connect(delay);
        delay.connect(wet);
        wet.connect(ctx.destination);
      }
      if (ctx.state === "suspended") ctx.resume();
      if (!playing) {
        playing = true;
        scheduleCycle();
      }
    } catch {
      // 忽略自动播放限制
    }
  }

  function toggleMute() {
    muted = !muted;
    if (master && ctx) master.gain.setTargetAtTime(muted ? 0 : 0.7, ctx.currentTime, 0.05);
    if (!muted && !playing) start();
    return muted;
  }

  return {
    start,
    toggleMute,
    get isMuted() {
      return muted;
    },
  };
}
