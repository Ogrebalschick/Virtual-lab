import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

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
                if (!tex?.isTexture || tex.isRenderTargetTexture) continue;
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

        model.traverse((c) => {
            if (c.isMesh) { c.castShadow = true; c.receiveShadow = true; }
        });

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