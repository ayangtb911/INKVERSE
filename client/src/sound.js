// Original synthesized effects. No audio downloads, microphone or external API.
const KEY = 'inkverse:sound-enabled';
const effects = {
    scan: [[360, 560, 0, .15, 'sine', .10], [540, 810, .10, .16, 'sine', .07]],
    ready: [[523, 523, 0, .12, 'sine', .12], [659, 659, .08, .13, 'sine', .10], [784, 784, .16, .22, 'triangle', .08]],
    start: [[330, 440, 0, .13, 'triangle', .09], [660, 660, .10, .15, 'sine', .09]],
    coin: [[880, 1100, 0, .09, 'sine', .12], [1320, 1480, .07, .15, 'sine', .10]],
    bump: [[110, 65, 0, .10, 'triangle', .10]],
    auto: [[440, 660, 0, .13, 'triangle', .09], [740, 920, .12, .17, 'sine', .08]],
    off: [[520, 300, 0, .13, 'sine', .08]],
    error: [[290, 180, 0, .16, 'triangle', .09], [230, 130, .15, .15, 'sine', .07]],
    finish: [[523, 523, 0, .20, 'triangle', .10], [659, 659, .12, .20, 'sine', .11], [784, 784, .24, .24, 'sine', .11], [1047, 1047, .39, .48, 'triangle', .09]],
};
export function createSoundEngine({ getContext = () => { const Audio = globalThis.AudioContext || globalThis.webkitAudioContext; return Audio ? new Audio() : null; }, storage = () => globalThis.localStorage } = {}) {
    let enabled = true, context, master, lastBump = -Infinity;
    try { enabled = storage()?.getItem(KEY) !== 'off'; } catch { /* private browsing */ }
    function unlock() {
        if (!enabled) return;
        try {
            if (!context) {
                context = getContext();
                if (!context) return;
                master = context.createGain();
                master.gain.value = .4;
                master.connect(context.destination);
            }
            if (context.state === 'suspended' || context.state === 'interrupted') {
                const pending = context.resume();
                pending?.catch(() => {});
                return pending;
            }
        } catch { /* unsupported or blocked audio must never break gameplay */ }
    }
    function setEnabled(value) {
        enabled = Boolean(value);
        try { storage()?.setItem(KEY, enabled ? 'on' : 'off'); } catch { /* optional persistence */ }
        if (master) master.gain.value = enabled ? .4 : 0;
        if (enabled) unlock();
        return enabled;
    }
    function play(name) {
        if (!enabled || !context || context.state !== 'running' || !effects[name]) return false;
        const now = context.currentTime;
        if (name === 'bump' && now - lastBump < .30) return false;
        if (name === 'bump') lastBump = now;
        try {
            for (const [from, to, delay, duration, type, volume] of effects[name]) {
                const osc = context.createOscillator(), gain = context.createGain(), t = now + delay;
                osc.type = type;
                osc.frequency.setValueAtTime(from, t);
                osc.frequency.exponentialRampToValueAtTime(to, t + duration);
                gain.gain.setValueAtTime(.0001, t);
                gain.gain.exponentialRampToValueAtTime(volume, t + .012);
                gain.gain.exponentialRampToValueAtTime(.0001, t + duration);
                osc.connect(gain);
                gain.connect(master);
                osc.onended = () => { osc.disconnect(); gain.disconnect(); };
                osc.start(t);
                osc.stop(t + duration + .02);
            }
            return true;
        } catch { return false; }
    }
    function cue(name) {
        const pending = unlock();
        if (pending && typeof pending.then === 'function') pending.then(() => play(name)).catch(() => {});
        else play(name);
    }
    return { isEnabled: () => enabled, setEnabled, unlock, play, cue };
}
export const sound = createSoundEngine();
