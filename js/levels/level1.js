(function initLevel1Module(global) {
  'use strict';

  const SpaceLeak = (global.SpaceLeak = global.SpaceLeak || {});

  /**
   * Level 1 – First Leak (Phase 1) data definition.
   * Single-screen 960x540 cabin designed for beginner clarity and future phase expansion.
   */
  SpaceLeak.Level1 = {
    id: 'level-1-phase-1',
    levelNumber: 1,
    phaseNumber: 1,
    name: 'LEVEL 1 – FIRST LEAK',
    shortName: 'FIRST LEAK',
    difficulty: 'Easy',
    world: {
      width: 960,
      height: 540,
      floorBounds: { x: 48, y: 96, w: 864, h: 396 },
    },
    spawn: {
      x: 152,
      y: 286,
      direction: 'right',
      radius: 19,
      speed: 205,
    },
    intro: {
      eyebrow: 'LEVEL 1 – FIRST LEAK · DIFFICULTY: EASY',
      title: 'FIRST LEAK',
      brief:
        'You are an astronaut aboard a damaged spaceship. A small hull breach is causing oxygen to escape. Your first mission is to locate the leak, collect your repair tool and patch the damaged section to keep the spaceship safe.',
      steps: [
        'Use the arrow keys or WASD to move.',
        'Locate the damaged hull section.',
        'Collect the repair tool.',
        'Approach the oxygen leak.',
        'Press the interaction button to begin repairing.',
        'Complete the repair progress bar.',
        'Stabilize the oxygen system.',
      ],
    },
    completion: {
      eyebrow: 'HULL BREACH SUCCESSFULLY PATCHED!',
      title: 'MISSION COMPLETED!',
      brief:
        "Great job, astronaut! You successfully repaired the first hull breach and stabilized the spaceship's oxygen system.",
      statusText: 'Stabilized',
      continueLabel: 'Continue to Next Phase',
    },
    startBanner: '',
    detectMessage: 'OXYGEN LEAK DETECTED – REPAIR REQUIRED',
    allPatchedMessage: 'HULL BREACH SUCCESSFULLY PATCHED!',
    // Solid colliders inside or framing the ship interior
    walls: [
      // Outer hull bulkheads
      { id: 'wall-top', x: 0, y: 0, w: 960, h: 96, kind: 'bulkhead' },
      { id: 'wall-bottom', x: 0, y: 492, w: 960, h: 48, kind: 'bulkhead' },
      { id: 'wall-left', x: 0, y: 0, w: 48, h: 540, kind: 'bulkhead' },
      { id: 'wall-right', x: 912, y: 0, w: 48, h: 540, kind: 'bulkhead' },

      // Spaceship Control Panel (top-left bridge desk)
      { id: 'control-panel', x: 102, y: 90, w: 184, h: 48, kind: 'console', label: 'SHIP CONTROL PANEL' },

      // Pipe & Ventilation Manifold Housing (top-right bulkhead junction)
      { id: 'pipe-manifold', x: 730, y: 90, w: 182, h: 36, kind: 'manifold', label: 'O₂ PIPE MANIFOLD' },

      // Lower-center structural relay unit (demonstrates clean obstacle collision without blocking sightlines)
      { id: 'relay-crate', x: 446, y: 406, w: 96, h: 44, kind: 'equipment', label: 'VENT RELAY' },
    ],
    // Empty for Phase 1; Level 2 populates dynamic patrolling blockers here
    movingObstacles: [],
    toolStation: {
      id: 'repair-tool-station',
      label: 'REPAIR TOOL STATION',
      x: 256,
      y: 394,
      collider: { x: 222, y: 372, w: 68, h: 46, kind: 'station' },
      interactRadius: 84,
      collected: false,
      collectAnim: 0,
    },
    leaks: [
      {
        id: 'leak-1',
        number: 1,
        label: 'DAMAGED HULL SECTION',
        type: 'hull_breach',
        orientation: 'right',
        pipeRect: { x: 874, y: 214, w: 42, h: 112 },
        x: 850,
        y: 270,
        emitX: 874,
        emitY: 270,
        emitDirX: -1,
        emitDirY: 0,
        interactRadius: 92,
        repairDuration: 2.3,
        drainRate: 0.85,
        requiresTool: true,
      },
    ],
    oxygen: {
      initial: 100,
      max: 100,
      warningThreshold: 60,
      criticalThreshold: 25,
      trainingSafetyFloor: 15,
      trainingReserveMode: true,
      allowFailure: false,
    },
    scoring: {
      toolPickupBonus: 100,
      leakDiscoveryBonus: 0,
      leakRepairBase: 500,
      allRepairedBonus: 0,
      oxygenMultiplier: 5,
    },
  };
})(window);
