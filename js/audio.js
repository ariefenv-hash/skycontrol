/* 云端塔台 SkyControl - WebAudio 实时合成音效 */
(function () {
  'use strict';
  function AudioFX() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.volume = 0.5;
  }
  AudioFX.prototype.ensure = function () {
    if (this.muted) return null;
    if (!this.ctx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.volume;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  };
  AudioFX.prototype.tone = function (freq, dur, opt) {
    opt = opt || {};
    var ctx = this.ensure();
    if (!ctx) return;
    var t0 = ctx.currentTime + (opt.delay || 0);
    var osc = ctx.createOscillator();
    var g = ctx.createGain();
    osc.type = opt.type || 'sine';
    osc.frequency.setValueAtTime(Math.max(30, freq), t0);
    if (opt.endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(30, opt.endFreq), t0 + dur);
    var v = opt.vol != null ? opt.vol : 0.35;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(v, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  };
  AudioFX.prototype.noise = function (dur, vol, opt) {
    opt = opt || {};
    var ctx = this.ensure();
    if (!ctx) return;
    var t0 = ctx.currentTime + (opt.delay || 0);
    var len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    var buf = ctx.createBuffer(1, len, ctx.sampleRate);
    var d = buf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    var src = ctx.createBufferSource();
    src.buffer = buf;
    var g = ctx.createGain();
    g.gain.value = vol != null ? vol : 0.3;
    var filt = ctx.createBiquadFilter();
    filt.type = opt.filter || 'lowpass';
    filt.frequency.value = opt.freq || 900;
    src.connect(filt);
    filt.connect(g);
    g.connect(this.master);
    src.start(t0);
  };
  // 抓取飞机
  AudioFX.prototype.grab = function () {
    this.tone(540, 0.07, { type: 'triangle', vol: 0.22 });
  };
  // 航线确认
  AudioFX.prototype.drop = function () {
    this.tone(430, 0.08, { type: 'triangle', vol: 0.16 });
  };
  // 降落（连降越多音调越高，喷气机更高亢）
  AudioFX.prototype.land = function (combo, jet) {
    var base = (jet ? 760 : 600) + Math.min(combo || 0, 7) * 55;
    this.tone(base, 0.09, { type: 'sine', vol: 0.32 });
    this.tone(base * 1.5, 0.16, { type: 'sine', vol: 0.26, delay: 0.07 });
    if (jet) this.tone(base * 2, 0.18, { type: 'sine', vol: 0.16, delay: 0.14 });
  };
  // 险情警报
  AudioFX.prototype.warn = function () {
    this.tone(880, 0.07, { type: 'square', vol: 0.13 });
    this.tone(880, 0.07, { type: 'square', vol: 0.13, delay: 0.12 });
  };
  // 撞机
  AudioFX.prototype.crash = function () {
    this.noise(0.5, 0.5, { filter: 'lowpass', freq: 700 });
    this.tone(120, 0.4, { type: 'sawtooth', vol: 0.38, endFreq: 45 });
  };
  // 新机场解锁
  AudioFX.prototype.unlock = function () {
    var seq = [523, 659, 784, 1047];
    for (var i = 0; i < seq.length; i++) {
      this.tone(seq[i], 0.16, { type: 'triangle', vol: 0.22, delay: i * 0.09 });
    }
  };
  // 游戏结束
  AudioFX.prototype.over = function () {
    var seq = [520, 392, 311, 233];
    for (var i = 0; i < seq.length; i++) {
      this.tone(seq[i], 0.28, { type: 'sawtooth', vol: 0.18, delay: i * 0.16 });
    }
  };
  AudioFX.prototype.ui = function () {
    this.tone(660, 0.05, { type: 'sine', vol: 0.15 });
  };
  AudioFX.prototype.setMuted = function (m) { this.muted = m; };
  AudioFX.prototype.setVolume = function (v) {
    this.volume = Math.max(0, Math.min(1, Number(v) || 0));
    if (this.master) this.master.gain.value = this.volume;
  };
  window.AudioFX = AudioFX;
  window.SFX = new AudioFX();
})();
