(function initLevelHelpers(global) {
  'use strict';

  const SpaceLeak = (global.SpaceLeak = global.SpaceLeak || {});

  /** Build standard 1120x630 hull outer bulkheads plus optional partition doorway and consoles. */
  function createHullWalls(extras = [], hasEntryPartition = true) {
    const walls = [
      { id: 'wall-top', x: 0, y: 0, w: 1120, h: 100, kind: 'bulkhead' },
      { id: 'wall-bottom', x: 0, y: 582, w: 1120, h: 48, kind: 'bulkhead' },
      { id: 'wall-left', x: 0, y: 0, w: 48, h: 630, kind: 'bulkhead' },
      { id: 'wall-right', x: 1072, y: 0, w: 48, h: 630, kind: 'bulkhead' },
    ];
    if (hasEntryPartition) {
      walls.push(
        { id: 'entry-wall-top', x: 204, y: 100, w: 20, h: 126, kind: 'interior_wall' },
        { id: 'entry-wall-bot', x: 204, y: 374, w: 20, h: 208, kind: 'interior_wall' }
      );
    }
    return walls.concat(extras);
  }

  /** Build default tool station safely placed inside the lower-left deck zone. */
  function createToolStation(x = 282, y = 476) {
    return {
      id: 'repair-tool-station',
      label: 'REPAIR TOOL STATION',
      x,
      y,
      collider: { x: x - 34, y: y - 22, w: 68, h: 46, kind: 'station' },
      interactRadius: 92,
      collected: false,
      collectAnim: 0,
    };
  }

  /** Build standard right-side airlock exit door. */
  function createExitDoor(y = 212, label = 'EXIT DOOR') {
    return {
      id: 'exit-door',
      label,
      x: 1024,
      y,
      emitX: 1068,
      emitY: y,
      doorRect: { x: 1054, y: y - 54, w: 28, h: 108 },
      interactRadius: 68,
    };
  }

  SpaceLeak.LevelHelpers = {
    STANDARD_WORLD: {
      width: 1120,
      height: 630,
      floorBounds: { x: 48, y: 100, w: 1024, h: 482 },
    },
    STANDARD_SPAWN: {
      x: 112,
      y: 300,
      direction: 'right',
      radius: 19,
      speed: 215,
    },
    createHullWalls,
    createToolStation,
    createExitDoor,
  };
})(window);
