/**
 * GCDTimer — Global Cooldown timer of 1.8s (3 RS3 ticks)
 */
export default class GCDTimer {
    constructor(duration = 1800) {
        this.duration = duration;
        this._startTime = 0;
        this._running = false;
        this._completed = false;
        this._rafId = null;
        this._callbacks = { complete: [], tick: [] };
    }

    /** Start the timer */
    start() {
        if (this._running) return;
        this._running = true;
        this._completed = false;
        this._startTime = performance.now();
        this._tick();
    }

    /** Stop without completing */
    stop() {
        this._running = false;
        if (this._rafId) {
            cancelAnimationFrame(this._rafId);
            this._rafId = null;
        }
    }

    /** Reset to zero */
    reset() {
        this.stop();
        this._completed = false;
        this._startTime = 0;
        this._emit('tick', { progress: 0, remaining: this.duration / 1000 });
    }

    /** True if GCD is ready (not running and completed or never started) */
    isReady() {
        return !this._running && (this._completed || this._startTime === 0);
    }

    /** Progress from 0.0 to 1.0 */
    getProgress() {
        if (!this._running) return this._completed ? 1 : 0;
        return Math.min(1, (performance.now() - this._startTime) / this.duration);
    }

    /** Internal animation frame loop */
    _tick() {
        if (!this._running) return;

        const elapsed = performance.now() - this._startTime;
        const progress = Math.min(1, elapsed / this.duration);
        const remaining = Math.max(0, (this.duration - elapsed) / 1000);

        this._emit('tick', { progress, remaining: remaining.toFixed(1) });

        if (progress >= 1) {
            this._running = false;
            this._completed = true;
            this._emit('complete');
            return;
        }

        this._rafId = requestAnimationFrame(() => this._tick());
    }

    // --- Events ---
    onComplete(fn) { this._callbacks.complete.push(fn); }
    onTick(fn) { this._callbacks.tick.push(fn); }

    removeAllListeners() {
        this.stop();
        this._callbacks = { complete: [], tick: [] };
    }

    _emit(event, data) {
        (this._callbacks[event] || []).forEach(fn => fn(data));
    }
}
