class SoundFX {
    constructor() {
        this.ctx = null;
        this.enabled = true;
    }

    init() {
        if (!this.ctx) {
            this.ctx = new (window.AudioContext || window.webkitAudioContext)();
        }
    }

    toggle() {
        this.enabled = !this.enabled;
        return this.enabled;
    }

    playTone(freq, type, duration, vol = 0.15, slideFreq = null) {
        if (!this.enabled) return;
        this.init();
        if (this.ctx.state === 'suspended') this.ctx.resume();

        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        osc.type = type;
        osc.frequency.setValueAtTime(freq, this.ctx.currentTime);
        if (slideFreq) {
            osc.frequency.exponentialRampToValueAtTime(slideFreq, this.ctx.currentTime + duration);
        }

        gain.gain.setValueAtTime(vol, this.ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + duration);

        osc.connect(gain);
        gain.connect(this.ctx.destination);

        osc.start();
        osc.stop(this.ctx.currentTime + duration);
    }

    eat() {
        this.playTone(480, 'sine', 0.12, 0.18, 760);
    }

    golden() {
        this.playTone(600, 'triangle', 0.1, 0.2, 900);
        setTimeout(() => this.playTone(900, 'triangle', 0.18, 0.2, 1250), 90);
    }

    powerup() {
        this.playTone(350, 'sine', 0.25, 0.2, 850);
    }

    shieldBreak() {
        this.playTone(300, 'sawtooth', 0.25, 0.2, 120);
    }

    gameOver() {
        this.playTone(320, 'sawtooth', 0.2, 0.22, 220);
        setTimeout(() => this.playTone(220, 'sawtooth', 0.35, 0.22, 90), 180);
    }
}

const sfx = new SoundFX();
