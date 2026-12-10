import { markViewDirty } from './viewDirty.js';

// Гнёзда одного цвета в GLB делят один материал. Клон на меш, иначе emissive зажигает все сразу.
function ownHighlightMaterial(mesh) {
    if (mesh.userData.highlightMaterial) return mesh.userData.highlightMaterial;

    const source = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    if (!source?.emissive) return source || null;

    const clone = source.clone();
    if (mesh.userData.originalEmissive == null) {
        mesh.userData.originalEmissive = source.emissive.getHex();
    }

    if (Array.isArray(mesh.material)) {
        const next = mesh.material.slice();
        next[0] = clone;
        mesh.material = next;
    } else {
        mesh.material = clone;
    }
    mesh.userData.highlightMaterial = clone;
    return clone;
}

export class TerminalRegistry {
    constructor() {
        this.entries = new Map();
    }

    register(object, snap) {
        this.entries.set(object, snap);
        if (snap) {
            // Переносим настройки из пресета прямо в userData клеммы
            object.userData.snapOffset = snap.offset;
            object.userData.snapRot = {
                x: snap.rotation.x,
                y: snap.rotation.y,
                z: snap.rotation.z
            };
        }
    }

    registerMany(objects, snap) {
        objects.forEach((o) => this.register(o, snap));
    }

    all() {
        return [...this.entries.keys()];
    }

    snapFor(object) {
        return this.entries.get(object);
    }

    // Мгновенная подсветка клеммы (без анимации / fade).
    // isHighlighted = true  → жёлтый emissive 0xffcc00, intensity 0.6
    // isHighlighted = false → восстанавливаем оригинальный emissive, intensity 0
    setHighlight(object, isHighlighted) {
        if (!object) return;

        object.traverse((child) => {
            if (!child.isMesh || !child.material) return;
            const mat = ownHighlightMaterial(child);
            if (!mat?.emissive) return;

            if (isHighlighted) {
                mat.emissive.setHex(0xffcc00);
                mat.emissiveIntensity = 0.6;
            } else {
                mat.emissive.setHex(child.userData.originalEmissive ?? 0x000000);
                mat.emissiveIntensity = 0;
            }
            mat.needsUpdate = true;
        });
        markViewDirty(false);
    }
}