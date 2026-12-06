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
            const mat = Array.isArray(child.material) ? child.material[0] : child.material;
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
    }
}