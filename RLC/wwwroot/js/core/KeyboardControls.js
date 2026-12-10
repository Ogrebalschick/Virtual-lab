import * as THREE from 'three';

const SPEED = 32;
const FAST_MULTIPLIER = 2;
const MAX_DT = 0.05;
const BOUNDS = { minX: -80, maxX: 80, minZ: -45, maxZ: 45 };

const DIRECTIONS = {
    KeyW: 'forward',
    ArrowUp: 'forward',
    KeyS: 'back',
    ArrowDown: 'back',
    KeyA: 'left',
    ArrowLeft: 'left',
    KeyD: 'right',
    ArrowRight: 'right',
};

// Сдвигает камеру и точку орбиты вместе. Мышь по-прежнему крутит OrbitControls.
export class KeyboardControls {
    constructor(camera, controls) {
        this.camera = camera;
        this.controls = controls;
        this.speed = SPEED;

        this._dirs = new Set();
        this._fast = false;
        this._last = performance.now();

        this._forward = new THREE.Vector3();
        this._right = new THREE.Vector3();
        this._delta = new THREE.Vector3();
        this._up = new THREE.Vector3(0, 1, 0);

        this._onKeyDown = (event) => this.#onKeyDown(event);
        this._onKeyUp = (event) => this.#onKeyUp(event);
        this._onRelease = () => this.#release();
        this._onVisibility = () => {
            if (document.hidden) this.#release();
        };

        window.addEventListener('keydown', this._onKeyDown);
        window.addEventListener('keyup', this._onKeyUp);
        window.addEventListener('blur', this._onRelease);
        document.addEventListener('visibilitychange', this._onVisibility);
    }

    update() {
        const now = performance.now();
        const dt = Math.min((now - this._last) / 1000, MAX_DT);
        this._last = now;

        if (!this.controls.enabled || this._dirs.size === 0) return;
        if (!this.#groundBasis()) return;

        let x = 0;
        let z = 0;
        if (this._dirs.has('forward')) z += 1;
        if (this._dirs.has('back')) z -= 1;
        if (this._dirs.has('right')) x += 1;
        if (this._dirs.has('left')) x -= 1;

        const len = Math.hypot(x, z);
        if (len === 0) return;

        const step = this.speed * (this._fast ? FAST_MULTIPLIER : 1) * dt / len;
        this._delta.copy(this._right).multiplyScalar(x * step);
        this._delta.addScaledVector(this._forward, z * step);

        this.camera.position.add(this._delta);
        this.controls.target.add(this._delta);
        this.#clampTarget();
    }

    #groundBasis() {
        this.camera.getWorldDirection(this._forward);
        this._forward.y = 0;
        if (this._forward.lengthSq() < 1e-6) {
            const e = this.camera.matrixWorld.elements;
            this._forward.set(e[4], 0, e[6]);
        }
        if (this._forward.lengthSq() < 1e-6) return false;

        this._forward.normalize();
        this._right.crossVectors(this._forward, this._up);
        if (this._right.lengthSq() < 1e-6) return false;
        this._right.normalize();
        return true;
    }

    #clampTarget() {
        const target = this.controls.target;
        const ox = THREE.MathUtils.clamp(target.x, BOUNDS.minX, BOUNDS.maxX) - target.x;
        const oz = THREE.MathUtils.clamp(target.z, BOUNDS.minZ, BOUNDS.maxZ) - target.z;
        if (ox === 0 && oz === 0) return;
        target.x += ox;
        target.z += oz;
        this.camera.position.x += ox;
        this.camera.position.z += oz;
    }

    #onKeyDown(event) {
        if (event.ctrlKey || event.metaKey || event.altKey) return;
        if (this.#isTyping(event)) return;

        if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') {
            this._fast = true;
            return;
        }

        const dir = DIRECTIONS[event.code];
        if (!dir) return;
        this._dirs.add(dir);
        event.preventDefault();
    }

    #onKeyUp(event) {
        if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') {
            this._fast = event.shiftKey;
            return;
        }
        const dir = DIRECTIONS[event.code];
        if (dir) this._dirs.delete(dir);
    }

    #release() {
        this._dirs.clear();
        this._fast = false;
    }

    #isTyping(event) {
        const el = event.target;
        if (!(el instanceof HTMLElement)) return false;
        if (el.isContentEditable) return true;
        return el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT';
    }
}
