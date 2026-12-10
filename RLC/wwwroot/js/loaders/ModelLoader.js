import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { markViewDirty } from '../core/viewDirty.js';

const MAX_TEXTURE_SIZE = 512;

function downscaleImage(image, maxSize) {
    const w = image.width || 0;
    const h = image.height || 0;
    if (w < 1 || h < 1 || (w <= maxSize && h <= maxSize)) return image;
    const scale = maxSize / Math.max(w, h);
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(w * scale));
    canvas.height = Math.max(1, Math.round(h * scale));
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas;
}

function releaseImage(image) {
    if (typeof image.close === 'function') image.close();
    else if (typeof HTMLImageElement !== 'undefined' && image instanceof HTMLImageElement) image.src = '';
}

const _shadowBox = new THREE.Box3();
const _shadowSize = new THREE.Vector3();
// Корпус прибора в сцене около 15–18 единиц. Винты, клеммы и ручки меньше 3.
const SHADOW_EXTENT = 3;

export function subtreeCastsShadow(object) {
    if (!object) return false;
    if (object.castShadow) return true;
    let found = false;
    object.traverse((node) => {
        if (node.castShadow) found = true;
    });
    return found;
}

// Тень отбрасывают и принимают только крупные детали.
// Мелкая деталь принимает тень, только если делит материал с крупной:
// иначе у одного материала появляются две шейдерные программы.
export function applyInstrumentShadows(root) {
    if (!root) return;
    root.updateMatrixWorld(true);

    const meshes = [];
    root.traverse((obj) => {
        if (obj.isMesh) meshes.push(obj);
    });

    const large = new Set();
    for (const mesh of meshes) {
        _shadowBox.setFromObject(mesh);
        if (_shadowBox.isEmpty()) continue;
        _shadowBox.getSize(_shadowSize);
        const extent = Math.max(_shadowSize.x, _shadowSize.y, _shadowSize.z);
        if (extent >= SHADOW_EXTENT) large.add(mesh);
    }

    const receiveMats = new Set();
    for (const mesh of large) {
        const mats = mesh.material ? [].concat(mesh.material) : [];
        for (const mat of mats) {
            if (mat) receiveMats.add(mat);
        }
    }

    for (const mesh of meshes) {
        mesh.castShadow = large.has(mesh);
        const mats = mesh.material ? [].concat(mesh.material) : [];
        mesh.receiveShadow = mats.some((mat) => receiveMats.has(mat));
    }
}

export function capObjectTextures(root, maxSize = MAX_TEXTURE_SIZE) {
    const groups = new Map();
    const pending = [];
    root.traverse((obj) => {
        if (!obj.isMesh) return;
        const mats = obj.material ? [].concat(obj.material) : [];
        for (const mat of mats) {
            if (!mat) continue;
            for (const key of Object.keys(mat)) {
                const tex = mat[key];
                if (!tex?.isTexture || tex.isRenderTargetTexture || tex.userData?.live) continue;
                const image = tex.image;
                if (!image) continue;
                if ((image.width || 0) < 1 || (image.height || 0) < 1) {
                    pending.push(tex);
                    continue;
                }
                let list = groups.get(image);
                if (!list) {
                    list = [];
                    groups.set(image, list);
                }
                if (!list.includes(tex)) list.push(tex);
            }
        }
    });

    for (const [image, textures] of groups) {
        const next = downscaleImage(image, maxSize);
        if (next === image) continue;
        for (const tex of textures) {
            tex.image = next;
            tex.needsUpdate = true;
        }
        releaseImage(image);
        markViewDirty(false);
    }

    if (!pending.length) return;
    const retry = () => capObjectTextures(root, maxSize);
    for (const tex of pending) tex.image?.addEventListener?.('load', retry, { once: true });
}

export class ModelLoader {
    constructor() { this.loader = new GLTFLoader(); }

    async load({ path, scale = 18, position, floorY = -1.5 }) { // <-- scale теперь 18 по умолчанию
        const gltf = await this.loader.loadAsync(path);
        const model = gltf.scene;
        model.scale.setScalar(scale);
        capObjectTextures(model);

        const box = new THREE.Box3().setFromObject(model);

        // Если позиция Y передана явно (как в App.js), используем её. 
        // Иначе ставим на пол.
        const posY = position.y !== undefined ? position.y : (floorY - box.min.y);

        model.position.set(position.x, posY, position.z);
        return model;
    }

    findTerminals(model, names) {
        return names
            .map((n) => model.getObjectByName(n))
            .filter(Boolean); // можно ещё console.warn для отсутствующих
    }
}