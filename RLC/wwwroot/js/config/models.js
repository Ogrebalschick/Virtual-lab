export const STATIC_MODELS = [
    {
        path: 'models/Oscillator.glb',
        position: { x: 0, z: -6.0 },
        scale: 3,
        terminals: [
            { snap: 'oscilloscope', names: ['CH1_INPUT', 'CH2_INPUT', 'TRIG_INPUT'] },
        ],
    },
    {
        path: 'models/Dynamic.glb',
        position: { x: 9.0, z: 3.0 },
        scale: 3,
        terminals: [
            { snap: 'speaker', names: ['Black_Clemma', 'Red_Clemma'] },
        ],
    },
];