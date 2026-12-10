import * as THREE from 'three';

const SPEED = 32;
const MAX_DT = 0.05;
const BOUNDS = { minX: -80, maxX: 80, minZ: -45, maxZ: 45 };
const CAMERA_Y = { min: 0.5, max: 80 };

const DIRECTIONS = {
    KeyW: 'forward',
    ArrowUp: 'forward',
    KeyS: 'back',
    ArrowDown: 'back',
    KeyA: 'left',
    ArrowLeft: 'left',
    KeyD: 'right',
    ArrowRight: 'right',
    Space: 'up',
};

// Сдвигает камеру и точку орбиты вместе. Мышь по-прежнему крутит OrbitControls.
export class KeyboardControls {
    constructor(camera, controls) {
        this.camera = camera;
        this.controls = controls;
        this.speed = SPEED;
        this.enabled = true;

        this._dirs = new Set();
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

        if (!this.enabled || !this.controls.enabled || this._dirs.size === 0) return;

        let x = 0;
        let y = 0;
        let z = 0;
        if (this._dirs.has('forward')) z += 1;
        if (this._dirs.has('back')) z -= 1;
        if (this._dirs.has('right')) x += 1;
        if (this._dirs.has('left')) x -= 1;
        if (this._dirs.has('up')) y += 1;
        if (this._dirs.has('down')) y -= 1;
        if (x === 0 && y === 0 && z === 0) return;

        this._delta.set(0, 0, 0);
        const horiz = Math.hypot(x, z);
        if (horiz > 0 && this.#groundBasis()) {
            const step = this.speed * dt / horiz;
            this._delta.addScaledVector(this._right, x * step);
            this._delta.addScaledVector(this._forward, z * step);
        }
        // Вверх и вниз — по мировой оси, даже если взгляд в сторону или зажаты WASD.
        if (y !== 0) this._delta.y = y * this.speed * dt;
        if (this._delta.lengthSq() === 0) return;

        this.camera.position.add(this._delta);
        this.controls.target.add(this._delta);
        this.#clampTarget();
        this.#clampHeight();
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

    #clampHeight() {
        const cam = this.camera.position;
        const oy = THREE.MathUtils.clamp(cam.y, CAMERA_Y.min, CAMERA_Y.max) - cam.y;
        if (oy === 0) return;
        cam.y += oy;
        this.controls.target.y += oy;
    }

    setEnabled(value) {
        this.enabled = Boolean(value);
        if (!this.enabled) this.#release();
    }

    #onKeyDown(event) {
        if (!this.enabled) return;
        if (event.ctrlKey || event.metaKey || event.altKey) return;
        if (this.#isTyping(event)) return;

        if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') {
            this._dirs.add('down');
            return;
        }

        const dir = DIRECTIONS[event.code];
        if (!dir) return;
        this._dirs.add(dir);
        event.preventDefault();
    }

    #onKeyUp(event) {
        if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') {
            if (!event.shiftKey) this._dirs.delete('down');
            return;
        }
        const dir = DIRECTIONS[event.code];
        if (dir) this._dirs.delete(dir);
    }

    #release() {
        this._dirs.clear();
    }

    #isTyping(event) {
        const el = event.target;
        if (!(el instanceof HTMLElement)) return false;
        if (el.isContentEditable) return true;
        if (el.tagName === 'TEXTAREA' || el.tagName === 'SELECT') return true;
        if (el.tagName !== 'INPUT') return false;
        const type = (el.getAttribute('type') || 'text').toLowerCase();
        return type !== 'radio' && type !== 'checkbox' && type !== 'button' && type !== 'range';
    }
}
