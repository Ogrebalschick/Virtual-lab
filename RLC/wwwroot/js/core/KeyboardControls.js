import * as THREE from 'three';

const SPEED = 32;
const MAX_DT = 0.05;
const BOUNDS = { minX: -380, maxX: 380, minZ: -380, maxZ: 380 };
const CAMERA_Y = { min: 0.5, max: 145 };
const MAX_MOUSE = 60;
const LOOK_SPEED = 0.0028;
const LOOK_DISTANCE = 1;
const PITCH_LIMIT = Math.PI / 2 - 0.02;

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

const WALK_CODES = new Set([
    'KeyW', 'KeyA', 'KeyS', 'KeyD',
    'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
]);

// В режиме «мышь и клавиатура» камера ходит от первого лица.
// Левая кнопка крутит взгляд на месте, орбита вокруг стенда при этом выключена.
export class KeyboardControls {
    constructor(camera, controls) {
        this.camera = camera;
        this.controls = controls;
        this.speed = SPEED;
        this.enabled = false;

        this._dirs = new Set();
        this._last = performance.now();
        this._mouseLook = false;
        this._looking = false;
        this._overCanvas = false;
        this._lockSuppressed = false;
        this._lockPending = false;
        this._lockDenied = false;
        this._dropLookSample = false;
        this._lastX = 0;
        this._lastY = 0;
        this._yaw = 0;
        this._pitch = 0;
        this._savedDistance = 40;

        this._forward = new THREE.Vector3();
        this._right = new THREE.Vector3();
        this._delta = new THREE.Vector3();
        this._up = new THREE.Vector3(0, 1, 0);
        this._euler = new THREE.Euler(0, 0, 0, 'YXZ');

        this._orbit = {
            enableRotate: controls.enableRotate,
            enableZoom: controls.enableZoom,
            enablePan: controls.enablePan,
            minPolarAngle: controls.minPolarAngle,
            maxPolarAngle: controls.maxPolarAngle,
        };

        this._onKeyDown = (event) => this.#onKeyDown(event);
        this._onKeyUp = (event) => this.#onKeyUp(event);
        this._onRelease = () => {
            this.#release();
            this.#endLook();
            this.#exitMouseLook();
        };
        this._onVisibility = () => {
            if (document.hidden) this._onRelease();
        };
        this._onPointerDown = (event) => this.#onPointerDown(event);
        this._onPointerMove = (event) => this.#onPointerMove(event);
        this._onPointerUp = (event) => this.#onPointerUp(event);
        this._onPointerLock = () => this.#onPointerLock();

        const canvas = controls.domElement;
        canvas.addEventListener('pointerenter', () => { this._overCanvas = true; });
        canvas.addEventListener('pointerleave', () => {
            if (document.pointerLockElement !== canvas) this._overCanvas = false;
        });

        const nativeUpdate = controls.update.bind(controls);
        controls.update = () => {
            if (this.enabled) {
                this.#placeTarget(LOOK_DISTANCE);
                return;
            }
            nativeUpdate();
        };

        window.addEventListener('keydown', this._onKeyDown);
        window.addEventListener('keyup', this._onKeyUp);
        window.addEventListener('blur', this._onRelease);
        document.addEventListener('visibilitychange', this._onVisibility);
        window.addEventListener('pointerdown', this._onPointerDown, true);
        window.addEventListener('pointermove', this._onPointerMove);
        window.addEventListener('pointerup', this._onPointerUp);
        document.addEventListener('pointerlockchange', this._onPointerLock);
    }

    get isLooking() {
        return this._looking || (this.enabled && this._mouseLook);
    }

    update() {
        const now = performance.now();
        const dt = Math.min((now - this._last) / 1000, MAX_DT);
        this._last = now;

        if (this.enabled && !this.controls.enabled) this.#syncPointerLock();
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
        this.#clampCamera();
    }

    setEnabled(value) {
        const next = Boolean(value);
        if (next === this.enabled) return;
        this.enabled = next;
        if (next) this.#enterFly();
        else {
            this.#release();
            this.#exitFly();
        }
    }

    #enterFly() {
        const dist = this.camera.position.distanceTo(this.controls.target);
        this._savedDistance = THREE.MathUtils.clamp(dist || 40, 8, 140);
        this.controls.enableRotate = false;
        this.controls.enableZoom = false;
        this.controls.enablePan = false;
        this.controls.minPolarAngle = 0.001;
        this.controls.maxPolarAngle = Math.PI - 0.001;
        this.#readAngles();
        this.#placeTarget(LOOK_DISTANCE);
        this.#enterMouseLook();
    }

    #exitFly() {
        this.#exitMouseLook();
        this.#endLook();
        const controls = this.controls;
        controls.enableRotate = this._orbit.enableRotate;
        controls.enableZoom = this._orbit.enableZoom;
        controls.enablePan = this._orbit.enablePan;
        controls.minPolarAngle = this._orbit.minPolarAngle;
        controls.maxPolarAngle = this._orbit.maxPolarAngle;
        // Орбита не умеет смотреть выше горизонта цели. Чуть опускаем взгляд, не сдвигая камеру.
        const limit = this._orbit.maxPolarAngle - Math.PI / 2;
        if (this._pitch > limit) this._pitch = limit;
        this.#applyLook();
        this.#placeTarget(this._savedDistance || 40);
    }

    #onPointerDown(event) {
        if (!this.enabled || !this.controls.enabled) return;
        if (event.button === 0 && this._mouseLook) {
            event.preventDefault();
            event.stopPropagation();
            this.#exitMouseLook();
            return;
        }
        if (event.button !== 2 || event.rlcHandled) return;
        if (event.target !== this.controls.domElement) return;
        this._looking = true;
        this._lastX = event.clientX;
        this._lastY = event.clientY;
        this.#readAngles();
        this.controls.domElement.style.cursor = 'grabbing';
    }

    #onPointerMove(event) {
        if (!this.enabled || !this.controls.enabled) {
            this.#endLook();
            this.#syncPointerLock();
            return;
        }
        const canvas = this.controls.domElement;
        if (event.target === canvas) this._overCanvas = true;
        const locked = document.pointerLockElement === canvas;
        const freeLook = this._mouseLook && (locked || event.target === canvas || this._overCanvas);
        if (!this._looking && !freeLook) return;
        if (this._dropLookSample) {
            this._dropLookSample = false;
            this._lastX = event.clientX;
            this._lastY = event.clientY;
            return;
        }
        const dx = freeLook ? -(event.movementX || 0) : event.clientX - this._lastX;
        const dy = freeLook ? -(event.movementY || 0) : event.clientY - this._lastY;
        this._lastX = event.clientX;
        this._lastY = event.clientY;
        this.#turn(dx, dy);
    }

    #turn(dx, dy) {
        if (!Number.isFinite(dx) || !Number.isFinite(dy)) return;
        dx = Math.max(-MAX_MOUSE, Math.min(MAX_MOUSE, dx));
        dy = Math.max(-MAX_MOUSE, Math.min(MAX_MOUSE, dy));
        if (!dx && !dy) return;
        this._yaw += dx * LOOK_SPEED;
        this._pitch += dy * LOOK_SPEED;
        this._pitch = THREE.MathUtils.clamp(this._pitch, -PITCH_LIMIT, PITCH_LIMIT);
        this.#applyLook();
    }

    #enterMouseLook(fromGesture = false) {
        this._mouseLook = true;
        this._lockSuppressed = false;
        if (fromGesture) this._lockDenied = false;
        this.#applyCursor();
        if (fromGesture) this.#requestLock();
    }

    #exitMouseLook() {
        if (!this._mouseLook && document.pointerLockElement !== this.controls.domElement) return;
        this._mouseLook = false;
        this._lockSuppressed = true;
        const canvas = this.controls.domElement;
        if (document.pointerLockElement === canvas) document.exitPointerLock();
        this.#applyCursor();
    }

    #applyCursor() {
        const canvas = this.controls.domElement;
        if (this._looking) return;
        canvas.style.cursor = this.enabled && this._mouseLook ? 'none' : '';
    }

    #syncPointerLock() {
        const canvas = this.controls.domElement;
        const want = this.enabled && this.controls.enabled && this._mouseLook && !this._lockSuppressed;
        if (!want) {
            if (document.pointerLockElement === canvas) document.exitPointerLock();
            return;
        }
        if (document.pointerLockElement === canvas || this._lockPending || this._lockDenied) return;
        this.#requestLock();
    }

    #requestLock() {
        const canvas = this.controls.domElement;
        if (!this.enabled || !this._mouseLook || this._lockSuppressed || this._lockPending) return;
        if (document.pointerLockElement === canvas) return;
        this._lockPending = true;
        const request = canvas.requestPointerLock?.();
        Promise.resolve(request).catch(() => { this._lockDenied = true; }).finally(() => { this._lockPending = false; });
    }

    #onPointerLock() {
        const canvas = this.controls.domElement;
        if (document.pointerLockElement === canvas) {
            this._dropLookSample = true;
            this.#applyCursor();
            return;
        }
        if (!this._mouseLook) return;
        this._mouseLook = false;
        this._lockSuppressed = true;
        this.#applyCursor();
    }

    #onPointerUp(event) {
        if (event.button !== 2) return;
        this.#endLook();
    }

    #endLook() {
        if (!this._looking && this.controls.domElement.style.cursor !== 'grabbing') return;
        this._looking = false;
        if (this.controls.domElement.style.cursor === 'grabbing') {
            this.controls.domElement.style.cursor = '';
        }
    }

    #readAngles() {
        this._euler.setFromQuaternion(this.camera.quaternion, 'YXZ');
        this._pitch = this._euler.x;
        this._yaw = this._euler.y;
    }

    #applyLook() {
        this._euler.set(this._pitch, this._yaw, 0, 'YXZ');
        this.camera.quaternion.setFromEuler(this._euler);
        this.#placeTarget(LOOK_DISTANCE);
    }

    #placeTarget(distance) {
        this.camera.getWorldDirection(this._forward);
        this.controls.target.copy(this.camera.position).addScaledVector(this._forward, distance);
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

    #clampCamera() {
        const cam = this.camera.position;
        cam.x = THREE.MathUtils.clamp(cam.x, BOUNDS.minX, BOUNDS.maxX);
        cam.y = THREE.MathUtils.clamp(cam.y, CAMERA_Y.min, CAMERA_Y.max);
        cam.z = THREE.MathUtils.clamp(cam.z, BOUNDS.minZ, BOUNDS.maxZ);
        this.#placeTarget(LOOK_DISTANCE);
    }

    #onKeyDown(event) {
        if (!this.enabled) return;
        if (event.ctrlKey || event.metaKey || event.altKey) return;
        if (this.#isTyping(event)) return;

        if (WALK_CODES.has(event.code)) this.#enterMouseLook(true);

        if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') {
            this._dirs.add('down');
            if (this._mouseLook) this.#syncPointerLock();
            return;
        }

        const dir = DIRECTIONS[event.code];
        if (!dir) return;
        this._dirs.add(dir);
        event.preventDefault();
        if (this._mouseLook) this.#syncPointerLock();
    }

    #onKeyUp(event) {
        if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') {
            if (!event.shiftKey) this._dirs.delete('down');
            this.#syncPointerLock();
            return;
        }
        const dir = DIRECTIONS[event.code];
        if (dir) this._dirs.delete(dir);
        this.#syncPointerLock();
    }

    #release() {
        this._dirs.clear();
        this.#syncPointerLock();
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
