const INTERACTIVE_MS = 1000 / 60;
const TRACE_MS = 1000 / 30;

export class RenderLoop {
    constructor(scene) {
        this.scene = scene;
        this.updatables = [];
        this._frameWaiters = [];
    }

    add(obj) { this.updatables.push(obj); return this; }

    waitForFrame() {
        return new Promise((resolve) => this._frameWaiters.push(resolve));
    }

    start() {
        let lastRender = -Infinity;
        const loop = (now) => {
            requestAnimationFrame(loop);
            if (this.scene.contextLost) return;
            const t = now ?? performance.now();
            try {
                this.updatables.forEach((u) => u.update?.(0.016));
                if (this.scene.controls.update() === true) this.scene.markDirty(true);
                this.scene.noteCameraMotion();

                const interval = this.scene.interactive ? INTERACTIVE_MS : TRACE_MS;
                if (this.scene.dirty && t - lastRender >= interval) {
                    this.scene.renderer.render(this.scene.scene, this.scene.camera);
                    this.scene.clearDirty();
                    lastRender = t;
                }
            } finally {
                if (this._frameWaiters.length) {
                    const waiters = this._frameWaiters.splice(0);
                    waiters.forEach((w) => w());
                }
            }
        };
        requestAnimationFrame(loop);
    }
}
