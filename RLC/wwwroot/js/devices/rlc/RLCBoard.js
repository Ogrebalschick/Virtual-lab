import * as THREE from 'three';
import { KnobController } from '../generator/KnobController.js';
import { resolveSnap } from '../../config/snapPresets.js';

const TERMINAL_SUFFIXES = [
    'CH2',
    'Input_Minus', 'Input_Plus',
    'Out_Minus', 'Out_Plus',
    'Spk_Minus', 'Spk_Plus',
];

const PARTS = [
    { id: 'L', path: 'models/Inductor.glb' },
    { id: 'C', path: 'models/Capacitor.glb' },
    { id: 'R', path: 'models/Resistor.glb' },
];

function terminalNames(id) {
    return TERMINAL_SUFFIXES.map((suffix) => `${id}_${suffix}`);
}

export class RLCBoard {
    constructor({ scene, renderer, camera, controls, registry, loader, position }) {
        this.scene = scene;
        this.renderer = renderer;
        this.camera = camera;
        this.controls = controls;
        this.registry = registry;
        this.loader = loader;
        this.position = position;

        this.knobs = new KnobController();
        this.knobs.minAngleDeg = -140;
        this.knobs.maxAngleDeg = 145;
        this.knobs.updateLimits();

        this.model = null;
        this.parts = {};
        this.rKnob = null;

        this.state = {
            R: 50.0,
            L: 0.010,
            C: 0.000001
        };
    }

    async load() {
        this.model = new THREE.Group();
        this.model.name = 'RLCBoards';
        this.scene.add(this.model);

        for (const part of PARTS) {
            const obj = await this.loader.load({
                path: part.path,
                position: { x: 0, y: 0, z: 0 },
                scale: 1,
            });
            obj.name = part.id;
            this.parts[part.id] = obj;
            this.model.add(obj);
            this.#registerTerminals(obj, terminalNames(part.id));
        }

        this.rKnob = this.parts.R?.getObjectByName('Knob') || null;
        if (!this.rKnob) {
            console.warn('Ручка Knob не найдена на плате резистора.');
        }
    }

    // Ряд слева направо: L, C, R. Группа стоит в центре ряда, низ каждой платы — на surfaceY.
    layoutRow({ centerX = 3.3, centerZ = 18, surfaceY = -1.5, gap = 2, scale = 18 } = {}) {
        if (!this.model) return;

        const order = ['L', 'C', 'R'];
        this.model.rotation.set(0, 0, 0);
        this.model.scale.setScalar(scale);
        this.model.position.set(centerX, 0, centerZ);
        this.model.updateMatrixWorld(true);

        const measured = [];
        for (const id of order) {
            const part = this.parts[id];
            part.scale.setScalar(1);
            part.rotation.set(0, 0, 0);
            part.position.set(0, 0, 0);
            part.updateMatrixWorld(true);

            const box = new THREE.Box3().setFromObject(part);
            const size = box.getSize(new THREE.Vector3()).divideScalar(scale);
            const center = box.getCenter(new THREE.Vector3()).sub(this.model.position).divideScalar(scale);
            const minY = (box.min.y - this.model.position.y) / scale;
            measured.push({ id, size, center, minY });
        }

        const gapLocal = gap / scale;
        const total = measured.reduce((sum, m) => sum + m.size.x, 0) + gapLocal * (measured.length - 1);
        let cursor = -total / 2;

        for (const m of measured) {
            const part = this.parts[m.id];
            const targetCenterX = cursor + m.size.x / 2;
            part.position.x = targetCenterX - m.center.x;
            part.position.y = surfaceY / scale - m.minY;
            part.position.z = -m.center.z;
            cursor += m.size.x + gapLocal;
        }

        this.model.updateMatrixWorld(true);
        for (const id of order) this.#logBox(id);
    }

    #logBox(id) {
        const part = this.parts[id];
        const box = new THREE.Box3().setFromObject(part);
        console.log(`[BBox] ${id}`,
            'minX=', box.min.x.toFixed(2), 'maxX=', box.max.x.toFixed(2),
            'minY=', box.min.y.toFixed(2), 'maxY=', box.max.y.toFixed(2),
            'minZ=', box.min.z.toFixed(2), 'maxZ=', box.max.z.toFixed(2),
            '| scale=', this.model.scale.x,
            '| local=', part.position.x.toFixed(2), part.position.y.toFixed(2), part.position.z.toFixed(2));
    }

    #registerTerminals(root, names) {
        const found = [];
        for (const name of names) {
            const term = root.getObjectByName(name);
            if (!term) {
                console.warn(`Клемма "${name}" не найдена.`);
                continue;
            }
            term.traverse((child) => {
                if (!child.isMesh || !child.material) return;
                const mat = Array.isArray(child.material) ? child.material[0] : child.material;
                if (mat.emissive) child.userData.originalEmissive = mat.emissive.getHex();
            });
            found.push(term);
        }
        this.registry.registerMany(found, resolveSnap('rlc'));
    }

    updateState() {
        if (this.rLocked || !this.rKnob) return;
        const val = this.knobs.getNormalizedValue(this.rKnob);
        this.state.R = 10.0 + val * 990.0;
    }

    setResistance(ohms) {
        const R = Math.min(1000, Math.max(10, Number(ohms)));
        if (!Number.isFinite(R)) return this.state.R;
        this.rLocked = true;
        this.state.R = R;
        return R;
    }

    setLC({ L, C } = {}) {
        if (L > 0) this.state.L = L;
        if (C > 0) this.state.C = C;
    }

    onPointerDown(event, raycaster, mouse) {
        if (event.button !== 0 || !this.model) return false;

        raycaster.setFromCamera(mouse, this.camera);
        const intersects = raycaster.intersectObject(this.model, true);
        if (intersects.length === 0) return false;

        let clickedObj = intersects[0].object;
        let targetObj = null;
        while (clickedObj) {
            if (clickedObj === this.rKnob || this.knobs.isKnob(clickedObj.name)) {
                targetObj = clickedObj;
                break;
            }
            clickedObj = clickedObj.parent;
        }
        if (!targetObj) return false;

        this.controls.enabled = false;
        this.rLocked = false;
        this.knobs.axis = 'z';
        this.knobs.speed = -0.015;
        this.knobs.start(targetObj, event);
        document.body.style.cursor = 'grabbing';
        return true;
    }

    onPointerMove(event, raycaster, mouse) {
        if (!this.model) return false;

        if (this.knobs.active) {
            this.knobs.move(event);
            this.updateState();
            return true;
        }

        raycaster.setFromCamera(mouse, this.camera);
        const intersects = raycaster.intersectObject(this.model, true);
        if (intersects.length === 0) return false;

        let obj = intersects[0].object;
        while (obj) {
            if (obj === this.rKnob || this.knobs.isKnob(obj.name)) {
                document.body.style.cursor = 'pointer';
                return true;
            }
            obj = obj.parent;
        }
        return false;
    }

    onPointerUp() {
        this.controls.enabled = true;
        this.knobs.end();
        document.body.style.cursor = 'default';
    }

    onWheel(event, raycaster, mouse) {
        if (!this.model || !this.rKnob) return false;

        raycaster.setFromCamera(mouse, this.camera);
        const intersects = raycaster.intersectObject(this.model, true);
        if (intersects.length === 0) return false;

        let obj = intersects[0].object;
        let onResistor = false;
        while (obj) {
            if (obj === this.parts.R) {
                onResistor = true;
                break;
            }
            obj = obj.parent;
        }
        if (!onResistor) return false;

        const step = event.shiftKey ? 50 : 5;
        const delta = event.deltaY > 0 ? step : -step;

        this.rLocked = false;
        this.state.R = Math.min(1000, Math.max(10, this.state.R + delta));
        this._syncKnobRotation();
        return true;
    }

    _syncKnobRotation() {
        if (!this.rKnob) return;
        const norm = (this.state.R - 10) / 990;
        const minDeg = this.knobs.minAngleDeg ?? -140;
        const maxDeg = this.knobs.maxAngleDeg ?? 145;
        const angleDeg = minDeg + norm * (maxDeg - minDeg);
        this.rKnob.rotation.z = THREE.MathUtils.degToRad(angleDeg);
    }
}
