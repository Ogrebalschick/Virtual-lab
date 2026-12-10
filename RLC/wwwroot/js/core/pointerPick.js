export function objectsByName(root, names) {
    const list = [];
    if (!root) return list;
    for (const name of names) {
        const obj = root.getObjectByName(name);
        if (obj) list.push(obj);
    }
    return list;
}

export function raycastFirst(raycaster, mouse, camera, objects) {
    if (!objects?.length) return null;
    raycaster.setFromCamera(mouse, camera);
    const hits = raycaster.intersectObjects(objects, true);
    return hits[0]?.object ?? null;
}

export function findAncestor(object, match) {
    let node = object;
    while (node) {
        if (match(node)) return node;
        node = node.parent;
    }
    return null;
}
