// The kernel's export surface, kept apart from the bridge so the bridge stays
// under the size ceiling and this file can grow with the kernel.
//
// Every entry is a flat C ABI signature: scalars by value, arrays by pointer into
// the kernel's linear memory. Buffer lengths are always passed alongside, never
// inferred.

export interface WasmPhysicsExports {
  memory: WebAssembly.Memory;
  convex_cast: (record: number) => void;
  alloc_f32_buffer: (count: number) => number;
  free_f32_buffer: (ptr: number, count: number) => void;
  alloc_u8_buffer: (count: number) => number;
  free_u8_buffer: (ptr: number, count: number) => void;
  scratch_reset: () => void;
  scratch_alloc: (bytes: number, align: number) => number;
  vec3_length: (x: number, y: number, z: number) => number;
  vec3_distance: (ax: number, ay: number, az: number, bx: number, by: number, bz: number) => number;
  vec3_dot: (ax: number, ay: number, az: number, bx: number, by: number, bz: number) => number;
  integrate_body: (
    posPtr: number,
    velPtr: number,
    accelX: number,
    accelY: number,
    accelZ: number,
    dt: number,
    damping: number
  ) => void;
  test_sphere_sphere: (
    ax: number, ay: number, az: number, ar: number,
    bx: number, by: number, bz: number, br: number,
    outContactPtr: number
  ) => number;
  test_sphere_aabb: (
    sx: number, sy: number, sz: number, sr: number,
    minX: number, minY: number, minZ: number,
    maxX: number, maxY: number, maxZ: number,
    outContactPtr: number
  ) => number;
  test_aabb_aabb: (
    minAx: number, minAy: number, minAz: number,
    maxAx: number, maxAy: number, maxAz: number,
    minBx: number, minBy: number, minBz: number,
    maxBx: number, maxBy: number, maxBz: number
  ) => number;
  ray_intersect_aabb: (
    origX: number, origY: number, origZ: number,
    dirX: number, dirY: number, dirZ: number,
    minX: number, minY: number, minZ: number,
    maxX: number, maxY: number, maxZ: number,
    maxDist: number
  ) => number;
  ray_intersect_aabb_normal: (
    origX: number, origY: number, origZ: number,
    dirX: number, dirY: number, dirZ: number,
    minX: number, minY: number, minZ: number,
    maxX: number, maxY: number, maxZ: number,
    maxDist: number,
    outNormalPtr: number
  ) => number;
  resolve_character_box_collision: (
    px: number, py: number, pz: number,
    radius: number, halfHeight: number,
    minX: number, minY: number, minZ: number,
    maxX: number, maxY: number, maxZ: number,
    outPosPtr: number
  ) => number;
  bake_nav_grid: (
    boxesPtr: number, boxCount: number,
    originX: number, originZ: number,
    cellSize: number, width: number, height: number,
    agentRadius: number,
    walkablePtr: number, regionPtr: number
  ) => number;
  decompose_navmesh: (
    walkablePtr: number,
    width: number,
    height: number,
    rectPtr: number,
    maxRects: number
  ) => number;
  orca_solve: (
    positionsPtr: number,
    velocitiesPtr: number,
    radiiPtr: number,
    weightsPtr: number,
    maxSpeedsPtr: number,
    count: number,
    timeHorizon: number,
    timeStep: number,
    outPtr: number
  ) => number;
  resolve_overlaps: (
    positionsPtr: number, radiiPtr: number, weightsPtr: number,
    count: number, maxStep: number, iterations: number
  ) => number;
  image_dimensions: (dataPtr: number, len: number, outPtr: number) => number;
  glb_inspect: (dataPtr: number, len: number, outPtr: number) => number;
  audio_duration_ms: (dataPtr: number, len: number) => number;
  simplify_mesh: (
    positionsPtr: number, vertexCount: number,
    indicesPtr: number, indexCount: number,
    cellSize: number,
    outPositionsPtr: number, outIndicesPtr: number,
    outSourcePtr: number, outCountsPtr: number
  ) => number;
  rasterize_occluders: (
    boxesPtr: number, boxCount: number,
    viewProjPtr: number,
    width: number, height: number,
    depthPtr: number
  ) => number;
  test_occlusion: (
    boxesPtr: number, boxCount: number,
    viewProjPtr: number,
    width: number, height: number,
    depthPtr: number,
    depthBias: number,
    inset: number,
    maxPixels: number,
    outFlagsPtr: number
  ) => number;
  scan_json_array: (
    dataPtr: number, len: number, from: number,
    outRangesPtr: number, maxRanges: number
  ) => number;
  build_terrain_mesh: (
    heightsPtr: number, materialsPtr: number,
    paletteRgbPtr: number, paletteLen: number,
    width: number, depth: number,
    cellSize: number, voxelHeight: number,
    greedy: number, maxQuads: number,
    outPositionsPtr: number, outNormalsPtr: number, outColorsPtr: number
  ) => number;
  build_terrain_colliders: (
    heightsPtr: number, width: number, depth: number,
    maxRects: number, outRectsPtr: number
  ) => number;
  bp_create: (cellSize: number) => number;
  bp_destroy: (handle: number) => void;
  bp_sync_all: (
    handle: number, aabbsPtr: number, flagsPtr: number, shapesPtr: number, count: number
  ) => number;
  bp_update_dirty: (
    handle: number, indicesPtr: number, aabbsPtr: number, flagsPtr: number, shapesPtr: number, dirtyCount: number
  ) => void;
  bp_pairs: (handle: number, outPairsPtr: number, maxPairs: number) => number;
  bp_raycast_batch: (
    handle: number, raysPtr: number, rayCount: number,
    filterFlags: number, ignoreIndex: number,
    excludeBitsPtr: number, includeBitsPtr: number,
    outHitIndicesPtr: number, outHitDataPtr: number
  ) => number;
  step_particles: (
    positionsPtr: number, colorsPtr: number, velocitiesPtr: number,
    lifePtr: number, maxLifePtr: number, capacity: number,
    originX: number, originY: number, originZ: number,
    baseR: number, baseG: number, baseB: number,
    spread: number, speed: number, gravity: number, lifetime: number,
    spawnCount: number, cursorIn: number, seedIn: number, dt: number,
    outStatePtr: number
  ) => number;
  pack_lightmap_atlas: (
    widthsPtr: number, heightsPtr: number, count: number,
    atlasSize: number, padding: number, outRectsPtr: number
  ) => number;
  bake_lightmap: (
    chartsPtr: number, chartRectsPtr: number, chartCount: number,
    occludersPtr: number, occluderCount: number,
    lightingParamsPtr: number, aoSamples: number, aoRadius: number,
    atlasSize: number, outRgbaPtr: number
  ) => number;
  test_obb_obb: (boxAPtr: number, boxBPtr: number, outHitPtr: number) => number;
  solve_velocity_contacts: (
    velocitiesPtr: number, bodyPropsPtr: number, isDynamicPtr: number,
    bodyCount: number, pairsPtr: number, normalsPtr: number,
    manifoldCount: number, velIterations: number, restitutionThreshold: number
  ) => number;
  step_vehicle_suspension?: (
    chassisVelPtr: number, wheelOffsetsPtr: number, wheelHitDistsPtr: number,
    paramsPtr: number, forwardXzPtr: number, dt: number, outCompressionsPtr: number
  ) => number;
  filter_transform_deltas: (
    shadowTransformsPtr: number, hasShadowPtr: number, currTransformsPtr: number,
    count: number, posStep: number, rotStep: number, posEps: number, rotEps: number,
    outIndicesPtr: number, outQuantizedPtr: number
  ) => number;
  reconcile_movement_batch: (
    prevPosPtr: number, reportedPosPtr: number, elapsedMsPtr: number,
    count: number, limitsPtr: number, outPosPtr: number, outStatusPtr: number
  ) => number;
  audit_accessory_mesh: (
    positionsPtr: number, vertexCount: number,
    indicesPtr: number, indexCount: number,
    maxTriangles: number, maxExtentX: number, maxExtentY: number, maxExtentZ: number,
    outMetricsPtr: number
  ) => number;
  generate_terrain_chunk?: (
    startX: number, startZ: number, cells: number, step: number,
    biome: number, seed: number, waterLevel: number,
    outHeightsPtr: number, outMaterialsPtr: number
  ) => number;
  mix_biomes?: (a: number, b: number, width: number, depth: number, band: number, seed: number, out: number) => number;
  rotate_voxels?: (columns:number,w:number,d:number,dx:number,dz:number,matrix:number,out:number)=>number;
  volume_mesh?: (columns: number, mats: number, colors: number, width: number, depth: number, cell: number,
    rise: number, mode: number, output: number, capacity: number) => number;
  rasterize_terrain?: (pixels: number, colors: number, palette: number, count: number,
    peak: number, base: number, out: number) => number;
  apply_terrain_brush?: (
    heightsPtr: number, materialsPtr: number,
    caveFloorsPtr: number, caveCeilingsPtr: number,
    width: number, depth: number, centreX: number, centreZ: number,
    tool: number, radius: number, strength: number,
    materialIndex: number, flattenHeight: number
  ) => number;
  astar_find_path?: (
    walkablePtr: number, width: number, height: number,
    startX: number, startY: number, goalX: number, goalY: number,
    allowDiagonal: number, preventCornerCutting: number, maxIterations: number,
    outXyPtr: number, maxPoints: number
  ) => number;
  sample_animation_batch?: (
    timesPtr: number, valuesXyzPtr: number, easingsPtr: number, beziers4fPtr: number,
    totalKeys: number, trackOffsetsPtr: number, trackCountsPtr: number,
    evalTimesPtr: number, trackCount: number, outXyzPtr: number
  ) => number;
  cull_and_lod_batch?: (
    spheresPtr: number, count: number, frustumPlanesPtr: number,
    camX: number, camY: number, camZ: number,
    lod0Dist: number, lod1Dist: number, outStatusPtr: number
  ) => number;
  solve_constraints?: (
    posPtr: number, velPtr: number, invMassPtr: number, isDynPtr: number, bodyCount: number,
    pairsPtr: number, kindsPtr: number, paramsPtr: number, axesPtr: number, anchorsPtr: number,
    constraintCount: number, iterations: number
  ) => number;
  smooth_nav_path?: (
    blockedPtr: number, width: number, height: number,
    inXyPtr: number, inLen: number, simplifyCollinear: number,
    outXyPtr: number, maxOut: number
  ) => number;
}
