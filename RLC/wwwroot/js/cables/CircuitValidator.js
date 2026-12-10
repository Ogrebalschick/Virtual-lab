export class CircuitValidator {
    constructor() { this.currentConnections = []; }

    updateConnections(cables) {
        this.currentConnections = cables.map(c => [c.term1.name, c.term2.name]);
    }

    isCircuitClosed() {
        const hasSuffix = (suffix, exact) => this.currentConnections.some(c =>
            (c[0]?.endsWith(suffix) && c[1] === exact) ||
            (c[1]?.endsWith(suffix) && c[0] === exact)
        );

        // OUTPUT на панели: правое красное и правое чёрное. CRO на контур не идёт.
        const genOut = hasSuffix('_Input_Plus', 'Red_Right_Clemma');
        const genGnd = hasSuffix('_Input_Minus', 'Black_Clemma_Right');
        const spkOut = hasSuffix('_Spk_Plus', 'Red_Clemma');
        const spkGnd = hasSuffix('_Spk_Minus', 'Black_Clemma');

        return genOut && genGnd && spkOut && spkGnd;
    }
}