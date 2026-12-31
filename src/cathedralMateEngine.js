import * as THREE_NS from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { findBestMove, moveToSAN, positionKey, insufficientMaterial, legalMoveList, gameStatus, atomicBlast, chess960BackRank } from './game/chessAI.js';
import { createVitrayWindows } from './game/vitrayWindows.js';
import { buildRelic, RELIC_IDS } from './game/relics.js';
import { buildTreasury, treasuryLayout, treasuryWalk } from './game/treasury.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { createSmoother } from './game/smooth.js';
import { installPiecePattern, setPiecePattern, getBoardThemeMaterials } from './game/themes.js';

/** @type {any} */
const THREE = THREE_NS;
const SkeletonUtils = { clone: cloneSkeleton };

// Sahnedeki 13 noktasal ışığın çoğu o an sönük ya da menzil dışında: katkısı sıfır olan ışığın
// pahalı yüzey hesabını atla. Görüntü değişmez.
const DIRECT_CALL = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';
THREE.ShaderChunk.lights_fragment_begin = THREE.ShaderChunk.lights_fragment_begin.replace(DIRECT_CALL, `if ( directLight.visible ) { ${DIRECT_CALL} }`);

export function initCathedralMate() {
    // =========================================================================
    // Constants & Board Coordinates
    // =========================================================================
    const PIECE_TYPES = ['pawn', 'rook', 'knight', 'bishop', 'queen', 'king'];
    const PIECE_VALUES = { pawn: 100, knight: 320, bishop: 330, rook: 500, queen: 900, king: 20000 };
    const BOARD_SQ_SIZE = 0.34;
    const BOARD_SURFACE_Y = 0.775;

    function boardToWorld(r, c) {
      return new THREE.Vector3(
        (c - 3.5) * BOARD_SQ_SIZE,
        BOARD_SURFACE_Y,
        (r - 3.5) * BOARD_SQ_SIZE
      );
    }

    function easeInOutCubic(x) {
      return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
    }

    function easeOutCubic(x) {
      return 1 - Math.pow(1 - x, 3);
    }

    // =========================================================================
    // Scene, Camera, Renderer, and Cathedral Lighting
    // =========================================================================
    const container = document.getElementById('canvas-container') || document.getElementById('viewport-container');
    if (container) container.innerHTML = '';
    const isAutomatedTest = Boolean(
      navigator.webdriver || new URLSearchParams(window.location.search).get('autotest') === '1'
    );
    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: isAutomatedTest
    });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.24;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x070a12);
    scene.fog = new THREE.FogExp2(0x080b14, 0.015);

    // Self-contained Cathedral PMREM Environment (inspired by three-gpu-pathtracer & realism-effects)
    function createCathedralPMREMEnvironment(glRenderer) {
      const pmremGen = new THREE.PMREMGenerator(glRenderer);
      pmremGen.compileEquirectangularShader();
      const envScene = new THREE.Scene();
      envScene.background = new THREE.Color(0x161412);
      const boxGeo = new THREE.BoxGeometry(1, 1, 1);
      const addPanel = (colorHex, intensity, pos, scl) => {
        const mat = new THREE.MeshBasicMaterial({
          color: new THREE.Color(colorHex).multiplyScalar(intensity)
        });
        const m = new THREE.Mesh(boxGeo, mat);
        m.position.fromArray(pos);
        m.scale.fromArray(scl);
        envScene.add(m);
      };
      // Upper Gothic clerestory & Rose Window light panels
      addPanel(0xdce6f7, 2.4, [0, 9.5, -12.0], [10.0, 2.0, 1.5]);
      addPanel(0xffe0b5, 2.2, [0, 9.5, 12.0], [10.0, 2.0, 1.5]);
      addPanel(0xd4deee, 1.8, [-9.0, 6.5, 0.0], [1.2, 4.5, 16.0]);
      addPanel(0xd4deee, 1.8, [9.0, 6.5, 0.0], [1.2, 4.5, 16.0]);
      // Warm twin fire cauldron & limestone floor bounce panels
      addPanel(0xff9438, 3.2, [-4.5, 1.6, 0.0], [2.2, 2.2, 4.0]);
      addPanel(0xff9438, 3.2, [4.5, 1.6, 0.0], [2.2, 2.2, 4.0]);
      addPanel(0x6e5c49, 0.9, [0, -4.0, 0.0], [16.0, 1.0, 24.0]);
      const envTex = pmremGen.fromScene(envScene, 0.04).texture;
      boxGeo.dispose();
      pmremGen.dispose();
      return envTex;
    }

    scene.environment = createCathedralPMREMEnvironment(renderer);
    if ('environmentIntensity' in scene) {
      scene.environmentIntensity = 0.24;
    }

    const camera = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 0.22, 65);
    camera.position.set(0, 2.22, 2.72);

    const orbitControls = new OrbitControls(camera, renderer.domElement);
    orbitControls.enableDamping = true;
    orbitControls.dampingFactor = 0.16;
    orbitControls.maxPolarAngle = Math.PI * 0.88;
    orbitControls.minPolarAngle = 0.05;
    orbitControls.minDistance = 0.95;
    orbitControls.maxDistance = 36.0;
    orbitControls.target.set(0, 0.85, -0.15);
    orbitControls.update();

    // =========================================================================
    // Feature 5: Hold Shift + Mouse Drag (Left=Rotate, Right=Pan) Axis Lock (X or Y)
    // =========================================================================
    let isShiftKeyDown = false;
    const shiftDragState = {
      active: false,
      startX: 0,
      startY: 0,
      lockedAxis: null // 'x' | 'y' | null
    };

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Shift') isShiftKeyDown = true;
    });
    window.addEventListener('keyup', (e) => {
      if (e.key === 'Shift') {
        isShiftKeyDown = false;
        shiftDragState.lockedAxis = null;
      }
    });

    // Capture pointerdown BEFORE OrbitControls so Shift+LeftClick stays ROTATE (instead of OrbitControls' default Shift->PAN swap)
    renderer.domElement.addEventListener(
      'pointerdown',
      (e) => {
        shiftDragState.active = true;
        shiftDragState.startX = e.clientX;
        shiftDragState.startY = e.clientY;
        shiftDragState.lockedAxis = null;
        if (e.shiftKey) {
          isShiftKeyDown = true;
          if (e.button === 0) {
            try {
              Object.defineProperty(e, 'shiftKey', {
                get: () => false,
                configurable: true
              });
            } catch (err) {}
          }
        }
      },
      { capture: true }
    );

    window.addEventListener('pointerup', () => {
      shiftDragState.active = false;
      shiftDragState.lockedAxis = null;
    });

    const origHandleMouseMoveRotate = orbitControls._handleMouseMoveRotate.bind(orbitControls);
    orbitControls._handleMouseMoveRotate = function (event) {
      if (event.shiftKey || isShiftKeyDown) {
        const dx = Math.abs(event.clientX - shiftDragState.startX);
        const dy = Math.abs(event.clientY - shiftDragState.startY);
        if (!shiftDragState.lockedAxis && (dx > 2 || dy > 2)) {
          shiftDragState.lockedAxis = dx >= dy ? 'x' : 'y';
        }
        if (shiftDragState.lockedAxis === 'x') {
          return origHandleMouseMoveRotate({
            clientX: event.clientX,
            clientY: this._rotateStart.y
          });
        } else if (shiftDragState.lockedAxis === 'y') {
          return origHandleMouseMoveRotate({
            clientX: this._rotateStart.x,
            clientY: event.clientY
          });
        }
      } else {
        shiftDragState.lockedAxis = null;
      }
      return origHandleMouseMoveRotate(event);
    };

    const origHandleMouseMovePan = orbitControls._handleMouseMovePan.bind(orbitControls);
    orbitControls._handleMouseMovePan = function (event) {
      if (event.shiftKey || isShiftKeyDown) {
        const dx = Math.abs(event.clientX - shiftDragState.startX);
        const dy = Math.abs(event.clientY - shiftDragState.startY);
        if (!shiftDragState.lockedAxis && (dx > 2 || dy > 2)) {
          shiftDragState.lockedAxis = dx >= dy ? 'x' : 'y';
        }
        if (shiftDragState.lockedAxis === 'x') {
          return origHandleMouseMovePan({
            clientX: event.clientX,
            clientY: this._panStart.y
          });
        } else if (shiftDragState.lockedAxis === 'y') {
          return origHandleMouseMovePan({
            clientX: this._panStart.x,
            clientY: event.clientY
          });
        }
      } else {
        shiftDragState.lockedAxis = null;
      }
      return origHandleMouseMovePan(event);
    };

    // Dramatic Chiaroscuro Cathedral & Board Lighting (restoring original-example 3D stone relief & warm firelight contrast)
    const hemiLight = new THREE.HemisphereLight(0xd8ccb8, 0x261d14, 0.62);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff0d6, 2.55);
    keyLight.position.set(3.8, 8.5, 4.2);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.width = 2048;
    keyLight.shadow.mapSize.height = 2048;
    keyLight.shadow.camera.near = 1.0;
    keyLight.shadow.camera.far = 22.0;
    const d = 3.2;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    scene.add(keyLight);

    // Subtle directional rim/fill (kept low so opposing directional lights never cancel normal-map mortar shadows)
    const rimLight = new THREE.DirectionalLight(0xd8cbb8, 0.72);
    rimLight.position.set(-4.5, 6.0, -6.5);
    scene.add(rimLight);

    const southFillLight = new THREE.DirectionalLight(0xffe4c0, 0.52);
    southFillLight.position.set(4.2, 5.8, 7.5);
    scene.add(southFillLight);

    // Twin Flickering Brazier Point Lights (centered at x = +/-3.65, z = 0.00; flanking column bounce is evaluated in shader)
    const brazierCoords = [
      { pos: [-3.65, 1.08, 0.00], baseIntensity: 4.35, dist: 18.0 },
      { pos: [3.65, 1.08, 0.00], baseIntensity: 4.35, dist: 18.0 }
    ];
    const brazierLights = [];
    for (const cfg of brazierCoords) {
      const pLight = new THREE.PointLight(0xff8e32, cfg.baseIntensity, cfg.dist, 1.40);
      pLight.position.set(cfg.pos[0], cfg.pos[1], cfg.pos[2]);
      pLight.userData.baseIntensity = cfg.baseIntensity;
      scene.add(pLight);
      brazierLights.push(pLight);
    }

    // Realistic Gaseous GLSL Brazier Flames & Soft Warm Firelight Glow (zero bouncing shapes)
    const brazierFireUniforms = [];
    const brazierGlowSprites = [];

    function createSoftGlowTexture() {
      const canvas = document.createElement('canvas');
      canvas.width = 256;
      canvas.height = 256;
      const ctx = canvas.getContext('2d');
      const grad = ctx.createRadialGradient(128, 128, 2, 128, 128, 128);
      grad.addColorStop(0.0, 'rgba(255, 226, 155, 0.88)');
      grad.addColorStop(0.18, 'rgba(255, 154, 52, 0.50)');
      grad.addColorStop(0.45, 'rgba(255, 92, 16, 0.18)');
      grad.addColorStop(0.75, 'rgba(210, 48, 4, 0.04)');
      grad.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 256, 256);
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    }

    // Strip the 14 tiny static icosphere spark balls baked above Opt8_Brazier_Flame_Mid (y > 1.26, height < 0.10)
    // while preserving 100% of the sculpted flame tongues (which start at y = 0.59..0.61)
    function stripIcosphereSparksFromFlameGeometry(geometry) {
      if (!geometry || !geometry.attributes || !geometry.attributes.position) return;
      const pos = geometry.attributes.position;
      if (geometry.index) {
        const idx = geometry.index.array;
        for (let i = 0; i < idx.length; i += 3) {
          const i0 = idx[i];
          const i1 = idx[i + 1];
          const i2 = idx[i + 2];
          const y0 = pos.getY(i0);
          const y1 = pos.getY(i1);
          const y2 = pos.getY(i2);
          const minY = Math.min(y0, y1, y2);
          if (minY > 1.25) {
            idx[i] = 0;
            idx[i + 1] = 0;
            idx[i + 2] = 0;
          }
        }
        geometry.index.needsUpdate = true;
      } else {
        for (let i = 0; i < pos.count; i += 3) {
          const y0 = pos.getY(i);
          const y1 = pos.getY(i + 1);
          const y2 = pos.getY(i + 2);
          if (Math.min(y0, y1, y2) > 1.25) {
            pos.setXYZ(i, 0, 0, 0);
            pos.setXYZ(i + 1, 0, 0, 0);
            pos.setXYZ(i + 2, 0, 0, 0);
          }
        }
        pos.needsUpdate = true;
      }
    }

    // =========================================================================
    // Cathedral Room Boundary Clamping (Floor, Ceiling, Side & End Walls)
    // & Solid Cylindrical Column Collision / Circumferential Sliding Solver
    // =========================================================================
    const CATHEDRAL_BOUNDS = {
      minX: -6.65,
      maxX: 6.65,
      minY: 0.34,
      maxY: 8.85,
      minZ: -18.10,
      maxZ: 18.10
    };

    // 12 freestanding columns spread wider across the nave; the 4 columns closest to the chessboard (z = +/-2.20)
    // have been removed to create a grand 13.70m open Atrium around the altar and centered fire braziers
    const CATHEDRAL_COLUMN_ROWS = [
      { z: -16.65, xAbs: 4.25 },
      { z: -11.85, xAbs: 4.25 },
      { z: -6.85,  xAbs: 4.65 },
      { z: 6.85,   xAbs: 4.65 },
      { z: 11.85,  xAbs: 4.25 },
      { z: 16.65,  xAbs: 4.25 }
    ];
    const CATHEDRAL_SOLID_PILLARS = [
      ...CATHEDRAL_COLUMN_ROWS.flatMap(({ z, xAbs }) => [
        { x: -xAbs, z, r: 0.86, maxY: 9.65, isColumn: true },
        { x: xAbs,  z, r: 0.86, maxY: 9.65, isColumn: true }
      ]),
      { x: -3.65, z: 0.00, r: 0.68, maxY: 1.95, isColumn: false },
      { x: 3.65,  z: 0.00, r: 0.68, maxY: 1.95, isColumn: false }
    ];

    function clampPointToCathedralRoom(pt, isTarget = false) {
      const margin = isTarget ? 0.15 : 0.0;
      pt.x = Math.max(CATHEDRAL_BOUNDS.minX - margin, Math.min(CATHEDRAL_BOUNDS.maxX + margin, pt.x));
      pt.z = Math.max(CATHEDRAL_BOUNDS.minZ - margin, Math.min(CATHEDRAL_BOUNDS.maxZ + margin, pt.z));
      // Account for the sloped side-aisle ceiling vault outside x = +/-4.15
      const aisleDrop = Math.max(0, Math.abs(pt.x) - 4.15) * 0.55;
      const localMaxY = Math.min(CATHEDRAL_BOUNDS.maxY, 9.05 - aisleDrop);
      const localMinY = isTarget ? 0.20 : CATHEDRAL_BOUNDS.minY;
      pt.y = Math.max(localMinY, Math.min(localMaxY, pt.y));
    }

    function enforceCathedralBoundsAndSolidColumns(prevPos, curPos, targetPos) {
      clampPointToCathedralRoom(targetPos, true);
      clampPointToCathedralRoom(curPos, false);

      if (isAnimatingMove) {
        if (Math.abs(curPos.x) < 2.48 && Math.abs(curPos.z) < 2.38) {
          curPos.y = Math.max(curPos.y, BOARD_SURFACE_Y + 0.30);
        }
        return;
      }

      const x0 = prevPos ? prevPos.x : curPos.x;
      const z0 = prevPos ? prevPos.z : curPos.z;
      let x1 = curPos.x;
      let z1 = curPos.z;
      const moveDx = x1 - x0;
      const moveDz = z1 - z0;
      const moveLenSq = moveDx * moveDx + moveDz * moveDz;
      const moveLen = Math.sqrt(moveLenSq);
      const isContinuousStep = Boolean(prevPos) && moveLen > 1e-5 && moveLen < 8.0;

      for (const p of CATHEDRAL_SOLID_PILLARS) {
        if (curPos.y > p.maxY) continue;

        let tClosest = 1.0;
        if (isContinuousStep) {
          tClosest = ((p.x - x0) * moveDx + (p.z - z0) * moveDz) / moveLenSq;
          tClosest = Math.max(0.0, Math.min(1.0, tClosest));
        }
        const cxSeg = x0 + moveDx * tClosest;
        const czSeg = z0 + moveDz * tClosest;
        const dSeg = isContinuousStep ? Math.hypot(cxSeg - p.x, czSeg - p.z) : Infinity;
        const dEnd = Math.hypot(x1 - p.x, z1 - p.z);

        if (dSeg < p.r || dEnd < p.r) {
          if (typeof window.__cathedralMateTelemetry === 'object' && window.__cathedralMateTelemetry && p.isColumn) {
            window.__cathedralMateTelemetry.columnDeflections = (window.__cathedralMateTelemetry.columnDeflections || 0) + 1;
          }

          if (isContinuousStep) {
            // Smooth tangential circumferential slide around the column
            const startAng = Math.atan2(z0 - p.z, x0 - p.x);
            const endAng = Math.atan2(z1 - p.z, x1 - p.x);
            let deltaAng = endAng - startAng;
            while (deltaAng > Math.PI) deltaAng -= Math.PI * 2;
            while (deltaAng < -Math.PI) deltaAng += Math.PI * 2;

            // Project step onto unit tangent at startAng; if pushing dead-on into column center, bias toward center aisle
            const tanX = -Math.sin(startAng);
            const tanZ = Math.cos(startAng);
            let tangMove = moveDx * tanX + moveDz * tanZ;
            if (Math.abs(tangMove) < moveLen * 0.18) {
              const aisleSign = (p.x >= 0 ? -1 : 1) * Math.sign(moveDz || 1);
              tangMove = (tangMove >= 0 ? 1 : aisleSign || 1) * moveLen * 0.65;
            }
            const arcStep = Math.sign(deltaAng || tangMove || 1) * Math.max(Math.abs(deltaAng), Math.min(Math.PI * 0.35, Math.abs(tangMove) / p.r));
            const newAng = startAng + arcStep;
            x1 = p.x + Math.cos(newAng) * p.r;
            z1 = p.z + Math.sin(newAng) * p.r;
          } else {
            const radX = x1 - p.x;
            const radZ = z1 - p.z;
            const radLen = Math.hypot(radX, radZ);
            if (radLen > 1e-4) {
              x1 = p.x + (radX / radLen) * p.r;
              z1 = p.z + (radZ / radLen) * p.r;
            } else {
              x1 = p.x + (p.x >= 0 ? -p.r : p.r);
              z1 = p.z;
            }
          }
        }
      }

      // Solid Black Marble Altar (4.40m x 4.20m slab + pedestal) & Chessboard collision
      // Prevents the camera from passing down through either the chessboard OR the surrounding black marble altar rim
      const ALTAR_TOP_Y = 0.722;
      const ALTAR_HALF_X = 2.48; // 2.22m black marble slab half-width + 0.26m camera frustum near-clip margin
      const ALTAR_HALF_Z = 2.38; // 2.12m black marble slab half-depth + 0.26m camera frustum near-clip margin
      const BOARD_HALF_XZ = 1.66;
      if (Math.abs(targetPos.x) < 2.36 && Math.abs(targetPos.z) < 2.26) {
        const minTargetY =
          Math.abs(targetPos.x) < 1.56 && Math.abs(targetPos.z) < 1.56
            ? BOARD_SURFACE_Y + 0.05
            : ALTAR_TOP_Y + 0.05;
        if (targetPos.y < minTargetY) {
          targetPos.y = minTargetY;
        }
      }
      if (Math.abs(x1) < ALTAR_HALF_X && Math.abs(z1) < ALTAR_HALF_Z) {
        const isOverChessboard = Math.abs(x1) < BOARD_HALF_XZ && Math.abs(z1) < BOARD_HALF_XZ;
        const solidAltarTopY = isOverChessboard ? (BOARD_SURFACE_Y + 0.25) : (ALTAR_TOP_Y + 0.28); // 1.035m on board, 1.002m on black marble altar
        if (curPos.y < solidAltarTopY) {
          const wasInsideAltarFootprint =
            Boolean(prevPos) &&
            Math.abs(x0) < ALTAR_HALF_X - 0.005 &&
            Math.abs(z0) < ALTAR_HALF_Z - 0.005;
          const wasAboveAltarSlab =
            wasInsideAltarFootprint ||
            (Boolean(prevPos) && prevPos.y >= ALTAR_TOP_Y - 0.04) ||
            curPos.y >= ALTAR_TOP_Y - 0.10;
          if (wasAboveAltarSlab) {
            curPos.y = Math.max(curPos.y, solidAltarTopY);
          } else {
            const penX = ALTAR_HALF_X - Math.abs(x1);
            const penZ = ALTAR_HALF_Z - Math.abs(z1);
            if (penX < penZ) {
              x1 = (x1 >= 0 ? 1 : -1) * ALTAR_HALF_X;
            } else {
              z1 = (z1 >= 0 ? 1 : -1) * ALTAR_HALF_Z;
            }
          }
        }
      }

      // Solid Marble & Obsidian Chess Pieces collision during manual camera movement
      // (Bypassed when isAnimatingMove is true so automated duel/attack camera choreography never gets pinned between statues)
      if (
        !isAnimatingMove &&
        curPos.y < BOARD_SURFACE_Y + 0.85 &&
        typeof boardState === 'object' &&
        Array.isArray(boardState)
      ) {
        const pieceRad = 0.185;
        for (let r = 0; r < 8; r++) {
          const row = boardState[r];
          if (!row) continue;
          for (let c = 0; c < 8; c++) {
            const pc = row[c];
            if (!pc || !pc.mesh || !pc.mesh.parent) continue;
            const px = pc.mesh.position.x;
            const pz = pc.mesh.position.z;
            const pieceH = (typeof PIECE_HEIGHTS === 'object' && PIECE_HEIGHTS[pc.type]) ? PIECE_HEIGHTS[pc.type] : 0.42;
            const pieceTopY = pc.mesh.position.y + pieceH + 0.10;
            if (curPos.y >= pieceTopY) continue;

            let tPiece = 1.0;
            if (isContinuousStep) {
              tPiece = ((px - x0) * moveDx + (pz - z0) * moveDz) / moveLenSq;
              tPiece = Math.max(0.0, Math.min(1.0, tPiece));
            }
            const cxP = x0 + moveDx * tPiece;
            const czP = z0 + moveDz * tPiece;
            const dSegP = isContinuousStep ? Math.hypot(cxP - px, czP - pz) : Infinity;
            const dEndP = Math.hypot(x1 - px, z1 - pz);

            if (dSegP < pieceRad || dEndP < pieceRad) {
              if (
                prevPos &&
                prevPos.y >= pieceTopY - 0.08 &&
                Math.hypot(x0 - px, z0 - pz) < pieceRad * 0.85
              ) {
                curPos.y = Math.max(curPos.y, pieceTopY);
              } else {
                const radX = x1 - px;
                const radZ = z1 - pz;
                const radLen = Math.hypot(radX, radZ);
                if (radLen > 1e-4) {
                  x1 = px + (radX / radLen) * pieceRad;
                  z1 = pz + (radZ / radLen) * pieceRad;
                } else {
                  x1 = px + pieceRad;
                }
              }
            }
          }
        }
      }

      curPos.x = x1;
      curPos.z = z1;
      clampPointToCathedralRoom(curPos, false);

      // Update minimum column clearance telemetry across all 12 freestanding columns
      if (typeof window.__cathedralMateTelemetry === 'object' && window.__cathedralMateTelemetry) {
        let minClear = Infinity;
        for (const p of CATHEDRAL_SOLID_PILLARS) {
          if (!p.isColumn) continue;
          const d = Math.hypot(curPos.x - p.x, curPos.z - p.z);
          if (d < minClear) minClear = d;
        }
        window.__cathedralMateTelemetry.lastColumnClearance = Number(minClear.toFixed(3));
        if (
          window.__cathedralMateTelemetry.minColumnClearance === undefined ||
          minClear < window.__cathedralMateTelemetry.minColumnClearance
        ) {
          window.__cathedralMateTelemetry.minColumnClearance = Number(minClear.toFixed(3));
        }
      }
    }

    function createSculptedFlameTongueShader(cfg) {
      const uniforms = {
        uTime: { value: 0 },
        uZMin: { value: cfg.zMin },
        uZMax: { value: cfg.zMax },
        uLayerSeed: { value: cfg.layerSeed },
        uStrength: { value: cfg.strength },
        uOpacity: { value: cfg.opacity },
        uBaseColor: { value: new THREE.Color(...cfg.baseColor) },
        uMidColor: { value: new THREE.Color(...cfg.midColor) },
        uTipColor: { value: new THREE.Color(...cfg.tipColor) }
      };
      brazierFireUniforms.push(uniforms);

      return new THREE.ShaderMaterial({
        uniforms,
        vertexShader: `
          uniform float uTime;
          uniform float uZMin;
          uniform float uZMax;
          uniform float uLayerSeed;
          varying vec3 vLocalPos;
          varying vec3 vWorldPos;
          varying vec3 vWorldNormal;
          varying float vHeightNorm;

          void main() {
            vec3 pos = position;
            float h = clamp((pos.y - uZMin) / max(0.01, uZMax - uZMin), 0.0, 1.0);
            vHeightNorm = h;

            // Each brazier is centered at X = +/- 3.65, Z = 0.65 in local mesh space (world Z = 0.00)
            vec2 bCenter = vec2(sign(pos.x) * 3.65, 0.65);
            vec2 relXZ = vec2(pos.x, pos.z) - bCenter;

            // Distinct phase per sculpted tongue & fire layer so all 27 tongues dance independently
            float tonguePhase = relXZ.x * 14.0 + relXZ.y * 12.0 + uLayerSeed * 1.9;
            float sway = pow(h, 1.05);

            // Multi-frequency upward-propagating lateral flame wave (pinned at h = 0 in the logs)
            float waveX = sin(pos.y * 4.6 - uTime * 6.4 + tonguePhase) * 0.088
                        + cos(pos.y * 8.2 - uTime * 9.8 + tonguePhase * 1.35) * 0.048;
            float waveZ = cos(pos.y * 4.3 - uTime * 5.9 + tonguePhase * 1.15) * 0.088
                        + sin(pos.y * 7.8 - uTime * 9.1 + tonguePhase * 0.85) * 0.048;

            // Swirling thermal vortex twist + radial breathing around each brazier bowl
            float twistAngle = sin(uTime * 4.2 + pos.y * 4.5 + uLayerSeed) * 0.30 * sway;
            float cA = cos(twistAngle);
            float sA = sin(twistAngle);
            vec2 twistedXZ = vec2(relXZ.x * cA - relXZ.y * sA, relXZ.x * sA + relXZ.y * cA);
            float radialPulse = 1.0 + sin(uTime * 5.2 - h * 4.0 + tonguePhase) * 0.14 * sway;

            pos.x = bCenter.x + twistedXZ.x * radialPulse + waveX * sway;
            pos.z = bCenter.y + twistedXZ.y * radialPulse + waveZ * sway;

            // Active vertical flame-tongue licking (base h = 0 stays strictly anchored at uZMin)
            float lickStretch = 1.0 + (
              sin(uTime * 5.8 + tonguePhase * 1.3) * 0.22 +
              cos(uTime * 9.2 - tonguePhase * 0.9) * 0.12
            ) * smoothstep(0.05, 0.85, h);
            pos.y = uZMin + (pos.y - uZMin) * lickStretch;

            vLocalPos = pos;
            vec4 worldPosition = modelMatrix * vec4(pos, 1.0);
            vWorldPos = worldPosition.xyz;
            vWorldNormal = normalize(mat3(modelMatrix) * normal);
            gl_Position = projectionMatrix * viewMatrix * worldPosition;
          }
        `,
        fragmentShader: `
          uniform float uTime;
          uniform float uZMin;
          uniform float uZMax;
          uniform float uLayerSeed;
          uniform float uStrength;
          uniform float uOpacity;
          uniform vec3 uBaseColor;
          uniform vec3 uMidColor;
          uniform vec3 uTipColor;
          varying vec3 vLocalPos;
          varying vec3 vWorldPos;
          varying vec3 vWorldNormal;
          varying float vHeightNorm;

          float hash3(vec3 p) {
            p = fract(p * vec3(443.897, 441.423, 437.195));
            p += dot(p, p.yzx + 19.19);
            return fract((p.x + p.y) * p.z);
          }

          float noise3(vec3 p) {
            vec3 i = floor(p);
            vec3 f = fract(p);
            f = f * f * (3.0 - 2.0 * f);
            return mix(
              mix(
                mix(hash3(i + vec3(0.0, 0.0, 0.0)), hash3(i + vec3(1.0, 0.0, 0.0)), f.x),
                mix(hash3(i + vec3(0.0, 1.0, 0.0)), hash3(i + vec3(1.0, 1.0, 0.0)), f.x),
                f.y
              ),
              mix(
                mix(hash3(i + vec3(0.0, 0.0, 1.0)), hash3(i + vec3(1.0, 0.0, 1.0)), f.x),
                mix(hash3(i + vec3(0.0, 1.0, 1.0)), hash3(i + vec3(1.0, 1.0, 1.0)), f.x),
                f.y
              ),
              f.z
            );
          }

          void main() {
            float h = clamp(vHeightNorm, 0.0, 1.0);
            vec3 V = normalize(cameraPosition - vWorldPos);
            vec3 N = normalize(vWorldNormal);

            // Real-time port of Cycles LayerWeight.Facing^2.4 gaseous feathering
            float facing = clamp(abs(dot(N, V)), 0.0, 1.0);
            float powFacing = pow(facing, 2.25);

            // Fast upward-convecting 3D flame turbulence that actively carves the flame tips
            float n1 = noise3(vec3(vLocalPos.x * 5.4, vLocalPos.y * 4.8 - uTime * 6.8, vLocalPos.z * 5.4 + uLayerSeed));
            float n2 = noise3(vec3(vLocalPos.x * 10.2 + 1.9, vLocalPos.y * 8.5 - uTime * 10.5, vLocalPos.z * 10.2 - uLayerSeed));
            float shimmer = mix(n1, n2, 0.45);

            // Dynamic tip erosion so flame tongues visibly lick up and recede
            float erodedH = clamp(h + (shimmer - 0.48) * 0.42 * smoothstep(0.08, 0.85, h), 0.0, 1.0);

            // Combine eroded height and (1.0 - facing) so grazing edges shift toward fiery orange-crimson
            float heatCoord = clamp(erodedH + (1.0 - facing) * 0.36 + (shimmer - 0.5) * 0.22, 0.0, 1.0);
            vec3 col = mix(uBaseColor, uMidColor, smoothstep(0.0, 0.45, heatCoord));
            col = mix(col, uTipColor, smoothstep(0.45, 0.90, heatCoord));

            float zAlpha = mix(0.96, 0.72, smoothstep(0.0, 0.68, erodedH)) * (1.0 - smoothstep(0.64, 0.98, erodedH));
            float baseSoft = smoothstep(0.0, 0.06, h);
            float flickerPulse = 0.76 + 0.48 * shimmer;
            float alpha = clamp(zAlpha * baseSoft * powFacing * uOpacity * flickerPulse, 0.0, 1.0);
            if (alpha < 0.004) discard;

            gl_FragColor = vec4(col * uStrength, alpha);
          }
        `,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide
      });
    }

    function createCharredEmberLogsShader() {
      const uniforms = {
        uTime: { value: 0 }
      };
      brazierFireUniforms.push(uniforms);

      return new THREE.ShaderMaterial({
        uniforms,
        vertexShader: `
          varying vec3 vLocalPos;
          varying vec3 vWorldNormal;
          void main() {
            vLocalPos = position;
            vWorldNormal = normalize(mat3(modelMatrix) * normal);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform float uTime;
          varying vec3 vLocalPos;
          varying vec3 vWorldNormal;

          float hash3(vec3 p) {
            p = fract(p * vec3(443.897, 441.423, 437.195));
            p += dot(p, p.yzx + 19.19);
            return fract((p.x + p.y) * p.z);
          }

          float noise3(vec3 p) {
            vec3 i = floor(p);
            vec3 f = fract(p);
            f = f * f * (3.0 - 2.0 * f);
            return mix(
              mix(
                mix(hash3(i + vec3(0.0, 0.0, 0.0)), hash3(i + vec3(1.0, 0.0, 0.0)), f.x),
                mix(hash3(i + vec3(0.0, 1.0, 0.0)), hash3(i + vec3(1.0, 1.0, 0.0)), f.x),
                f.y
              ),
              mix(
                mix(hash3(i + vec3(0.0, 0.0, 1.0)), hash3(i + vec3(1.0, 0.0, 1.0)), f.x),
                mix(hash3(i + vec3(0.0, 1.0, 1.0)), hash3(i + vec3(1.0, 1.0, 1.0)), f.x),
                f.y
              ),
              f.z
            );
          }

          void main() {
            // Dark charred timber bark (#0B0807) fissured with glowing incandescent 2200K orange cracks & glowing coal bed base
            float nCrack = noise3(vLocalPos * 18.0);
            float nFine = noise3(vLocalPos * 38.0 + vec3(0.0, uTime * 0.25, 0.0));
            float pulse = 0.88 + 0.12 * sin(uTime * 2.3 + vLocalPos.x * 4.0 + vLocalPos.z * 4.0);

            // Lower coal cone (y < 0.59) vs upper charred logs (y >= 0.59)
            float isCoalBed = 1.0 - smoothstep(0.56, 0.61, vLocalPos.y);
            float crackMask = smoothstep(0.68, 0.88, nCrack * 0.7 + nFine * 0.3);
            float underGlow = clamp(-vWorldNormal.y * 0.45 + 0.35, 0.0, 1.0) * smoothstep(0.72, 0.56, vLocalPos.y);

            vec3 charBark = vec3(0.035, 0.025, 0.020);
            vec3 emberOrange = vec3(1.0, 0.36, 0.04) * 1.45 * pulse;
            vec3 hotCoal = vec3(1.0, 0.58, 0.12) * 1.65 * pulse;

            float emberWeight = clamp(isCoalBed * (0.45 + 0.55 * nFine) + crackMask * 0.85 + underGlow * 0.45, 0.0, 1.0);
            vec3 col = mix(charBark, emberOrange, emberWeight);
            col = mix(col, hotCoal, smoothstep(0.72, 0.96, emberWeight));

            gl_FragColor = vec4(col, 1.0);
          }
        `
      });
    }

    function createBrazierWarmGlowHalos() {
      const glowTex = createSoftGlowTexture();
      const brazierCenters = [
        { x: -3.65, y: 0.56, z: 0.00, seed: 1.3 },
        { x: 3.65, y: 0.56, z: 0.00, seed: 5.8 }
      ];

      for (const b of brazierCenters) {
        // Layer 1: Inner warm hearth core glow halo centered in the flame body
        const coreGlowMat = new THREE.SpriteMaterial({
          map: glowTex,
          color: 0xffb866,
          transparent: true,
          opacity: 0.42,
          depthWrite: false,
          blending: THREE.AdditiveBlending
        });
        const coreSprite = new THREE.Sprite(coreGlowMat);
        coreSprite.position.set(b.x, b.y + 0.28, b.z);
        coreSprite.scale.set(1.15, 1.25, 1.0);
        coreSprite.userData = { baseOpacity: 0.42, seed: b.seed };
        scene.add(coreSprite);
        brazierGlowSprites.push(coreSprite);

        // Layer 2: Wide, soft atmospheric warm glow halo bathing the surrounding air & ironwork
        const haloGlowMat = new THREE.SpriteMaterial({
          map: glowTex,
          color: 0xff8524,
          transparent: true,
          opacity: 0.28,
          depthWrite: false,
          blending: THREE.AdditiveBlending
        });
        const haloSprite = new THREE.Sprite(haloGlowMat);
        haloSprite.position.set(b.x, b.y + 0.38, b.z);
        haloSprite.scale.set(2.45, 2.30, 1.0);
        haloSprite.userData = { baseOpacity: 0.28, seed: b.seed + 2.1 };
        scene.add(haloSprite);
        brazierGlowSprites.push(haloSprite);
      }
    }

    createBrazierWarmGlowHalos();

    // Consolidated Window Point Lights (4 side-aisle + 2 end-wall lights instead of 22 separate PointLights;
    // fine local window & column raking relief is evaluated analytically in applyCathedralStoneRealismShader)
    const windowLights = [];
    for (const wz of [-8.8, 8.2]) {
      for (const sideSign of [-1, 1]) {
        const winLight = new THREE.PointLight(0x90beff, 4.2, 16.5, 1.35);
        winLight.position.set(sideSign * 5.3, 4.1, wz);
        scene.add(winLight);
        windowLights.push(winLight);
      }
    }
    const northWinLight = new THREE.PointLight(0x9bc4ff, 6.4, 20.0, 1.30);
    northWinLight.position.set(0, 5.2, -18.2);
    scene.add(northWinLight);

    const southWinLight = new THREE.PointLight(0xffb85c, 6.4, 20.0, 1.30);
    southWinLight.position.set(0, 5.2, 18.2);
    scene.add(southWinLight);

    // Impact Flash Light (kept visible=true with intensity=0 when idle so Three.js never recompiles shaders mid-attack!)
    const impactFlashLight = new THREE.PointLight(0xffb74d, 0, 6.0, 1.5);
    impactFlashLight.visible = true;
    scene.add(impactFlashLight);

    // =========================================================================
    // Materials for White & Black Sculpted Stone Chess Pieces
    // =========================================================================
    const whitePieceMat = new THREE.MeshStandardMaterial({
      color: 0xe6dfd0,
      roughness: 0.34,
      metalness: 0.06
    });

    const blackPieceMat = new THREE.MeshStandardMaterial({
      color: 0x222630,
      roughness: 0.28,
      metalness: 0.24
    });

    const goldTrimMat = new THREE.MeshStandardMaterial({
      color: 0xd4af37,
      roughness: 0.26,
      metalness: 0.86
    });

    // Tematik skinler için yüzey deseni desteği
    installPiecePattern(whitePieceMat);
    installPiecePattern(blackPieceMat);

    const forgedSteelMat = new THREE.MeshStandardMaterial({
      color: 0xdce4ee,
      roughness: 0.20,
      metalness: 0.88,
      emissive: 0x222832,
      emissiveIntensity: 0.25
    });

    // =========================================================================
    // Asset Loading (Cathedral GLB + 12 Rigged Piece GLBs)
    // =========================================================================
    const gltfLoader = new GLTFLoader();
    const pieceTemplates = {};
    const activeMixers = [];
    const shatterDebris = [];
    const clock = new THREE.Clock();

    const boardGroup = new THREE.Group();
    scene.add(boardGroup);
    const squareHighlightsGroup = new THREE.Group();
    scene.add(squareHighlightsGroup);
    const boardSquareMeshes = [];

    let lightSqMat = null;
    let darkSqMat = null;
    function buildChessBoardGrid() {
      const tileH = 0.036;
      const sqGeo = new THREE.BoxGeometry(BOARD_SQ_SIZE * 0.985, tileH, BOARD_SQ_SIZE * 0.985);
      lightSqMat = new THREE.MeshStandardMaterial({
        color: 0xdcd3c2,
        roughness: 0.38,
        metalness: 0.06
      });
      darkSqMat = new THREE.MeshStandardMaterial({
        color: 0x14171f,
        roughness: 0.28,
        metalness: 0.18
      });

      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const isLight = (r + c) % 2 === 0;
          const sqMesh = new THREE.Mesh(sqGeo, isLight ? lightSqMat : darkSqMat);
          const pos = boardToWorld(r, c);
          sqMesh.position.set(pos.x, BOARD_SURFACE_Y - tileH * 0.5, pos.z);
          sqMesh.receiveShadow = true;
          sqMesh.userData = { r, c, isSquare: true, isLight, variant: (r * 3 + c * 5 + (r >> 1)) % 8 };
          boardGroup.add(sqMesh);
          boardSquareMeshes.push(sqMesh);
        }
      }

      // Sculpted Golden Border Frame around the 8x8 tiles on top of the Obsidian Altar
      const halfB = 4.0 * BOARD_SQ_SIZE;
      const rimW = 0.06;
      const rimH = 0.042;
      const horizGeo = new THREE.BoxGeometry(halfB * 2 + rimW * 2, rimH, rimW);
      const vertGeo = new THREE.BoxGeometry(rimW, rimH, halfB * 2);
      for (const s of [-1, 1]) {
        const hBar = new THREE.Mesh(horizGeo, goldTrimMat);
        hBar.position.set(0, BOARD_SURFACE_Y - rimH * 0.45, s * (halfB + rimW * 0.5));
        hBar.receiveShadow = true;
        boardGroup.add(hBar);

        const vBar = new THREE.Mesh(vertGeo, goldTrimMat);
        vBar.position.set(s * (halfB + rimW * 0.5), BOARD_SURFACE_Y - rimH * 0.45, 0);
        vBar.receiveShadow = true;
        boardGroup.add(vBar);
      }
    }

    buildChessBoardGrid();

    // Tematik tahta: her kareye kendi çizimli dokusu + tahta çevresine tema şeridi
    const themeFrameGroup = new THREE.Group();
    boardGroup.add(themeFrameGroup);
    let currentBoardTheme = null;
    function setBoardTheme(theme) {
      if (theme === currentBoardTheme) return;
      const mats = theme ? getBoardThemeMaterials(theme) : null;
      currentBoardTheme = mats ? theme : null;
      for (const sq of boardSquareMeshes) {
        const { isLight, variant } = sq.userData;
        sq.material = mats ? (isLight ? mats.light : mats.dark)[variant] : isLight ? lightSqMat : darkSqMat;
      }
      themeFrameGroup.clear();
      if (!mats) return;
      const halfB = 4.0 * BOARD_SQ_SIZE;
      const inner = halfB + 0.06;
      const fw = 0.16;
      const fh = 0.03;
      const len = (inner + fw) * 2;
      const geo = new THREE.BoxGeometry(len, fh, fw);
      // Şerit desenini karelere hizala: desen tekrarı tam kare sayısına denk gelsin,
      // tahtanın ortası (iki kare arası) desen tekrarının sınırına otursun. Böylece kenardaki
      // a–h / 1–8 koordinatları her karede desenin aynı yerine düşer.
      const period = (mats.frame.userData && mats.frame.userData.periodSquares) || 4;
      const rep = len / (period * BOARD_SQ_SIZE);
      for (const t of [mats.frame.map, mats.frame.metalnessMap]) {
        if (!t) continue;
        t.wrapS = THREE.RepeatWrapping;
        t.repeat.x = rep;
        t.offset.x = -0.5 * rep;
        t.needsUpdate = true;
      }
      for (let i = 0; i < 4; i++) {
        const bar = new THREE.Mesh(geo, mats.frame);
        const a = (i * Math.PI) / 2;
        bar.rotation.y = a;
        const d = inner + fw / 2;
        bar.position.set(Math.sin(a) * d, BOARD_SURFACE_Y - fh * 0.5 - 0.004, Math.cos(a) * d);
        bar.receiveShadow = true;
        themeFrameGroup.add(bar);
      }
    }

    // =========================================================================
    // Native Baked Wall/Column Stone (Original Ashlar) & Floor Stone (Abbey Flagstone)
    // =========================================================================
    const WALL_STONE_LOOKS = [
      {
        name: 'Original Ashlar',
        fullName: 'Original Ashlar',
        useOriginalBaked: true,
        roughness: 0.78,
        normalScale: 1.18,
        colNormalScale: 1.06
      }
    ];

    const FLOOR_STONE_LOOKS = [
      {
        name: 'Abbey Flagstone',
        fullName: 'Abbey Flagstone',
        useOriginalBaked: true,
        roughness: 0.80,
        metalness: 0.02,
        normalScale: 1.18
      }
    ];

    let currentWallStoneLookIdx = 0;
    let currentFloorStoneLookIdx = 0;
    const cathedralWallMats = [];
    const cathedralColumnMats = [];
    const cathedralFloorMats = [];

    // Precomputed 128x128 tileable micro-chisel grain DataTexture (replaces 32 per-pixel 3D hashes every frame)
    const stoneMicroGrainTex = (() => {
      const size = 128;
      const data = new Uint8Array(size * size * 4);
      const fract = (v) => v - Math.floor(v);
      const hash2 = (x, y, s) => fract(Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453);
      const smoothNoise = (u, v, period, seed) => {
        const gx = u * period;
        const gy = v * period;
        const x0 = Math.floor(gx) % period;
        const y0 = Math.floor(gy) % period;
        const x1 = (x0 + 1) % period;
        const y1 = (y0 + 1) % period;
        const fx = gx - Math.floor(gx);
        const fy = gy - Math.floor(gy);
        const sx = fx * fx * (3 - 2 * fx);
        const sy = fy * fy * (3 - 2 * fy);
        const n00 = hash2(x0, y0, seed);
        const n10 = hash2(x1, y0, seed);
        const n01 = hash2(x0, y1, seed);
        const n11 = hash2(x1, y1, seed);
        return (n00 + (n10 - n00) * sx) * (1 - sy) + (n01 + (n11 - n01) * sx) * sy;
      };
      for (let y = 0; y < size; y++) {
        const v = y / size;
        for (let x = 0; x < size; x++) {
          const u = x / size;
          const mG1 = smoothNoise(u, v, 24, 1.7);
          const mG2 = smoothNoise(u, v, 64, 7.3);
          const idx = (y * size + x) * 4;
          data[idx] = Math.max(0, Math.min(255, Math.round(mG1 * 255)));
          data[idx + 1] = Math.max(0, Math.min(255, Math.round(mG2 * 255)));
          data[idx + 2] = Math.max(0, Math.min(255, Math.round((0.5 + (mG1 - mG2) * 0.7) * 255)));
          data[idx + 3] = 255;
        }
      }
      const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.magFilter = THREE.LinearFilter;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.generateMipmaps = true;
      tex.needsUpdate = true;
      return tex;
    })();

    // =========================================================================
    // Realism Stone Shader Enhancement (inspired by 0beqz/realism-effects HBAO/HBIL
    // & gkjohnson/three-gpu-pathtracer Cavity Micro-Occlusion + Specular Occlusion)
    // =========================================================================
    function applyCathedralStoneRealismShader(mat, isFloor = false) {
      if (!mat || mat.userData.hasRealismStoneShader) return;
      mat.userData.hasRealismStoneShader = true;
      mat.customProgramCacheKey = () => (isFloor ? 'cathedral-floor-realism-v3' : 'cathedral-stone-realism-v3');

      mat.onBeforeCompile = (shader) => {
        shader.uniforms.uCavityStrength = { value: isFloor ? 0.58 : 0.72 };
        shader.uniforms.uMicroDetailStrength = { value: isFloor ? 0.14 : 0.18 };
        shader.uniforms.uFireBounceStrength = { value: isFloor ? 0.16 : 0.24 };
        shader.uniforms.uMicroGrainMap = { value: stoneMicroGrainTex };

        shader.vertexShader = shader.vertexShader.replace(
          '#include <common>',
          `#include <common>
          varying vec3 vStoneWorldPos;`
        );
        shader.vertexShader = shader.vertexShader.replace(
          '#include <worldpos_vertex>',
          `#include <worldpos_vertex>
          vStoneWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`
        );

        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <common>',
          `#include <common>
          varying vec3 vStoneWorldPos;
          uniform float uCavityStrength;
          uniform float uMicroDetailStrength;
          uniform float uFireBounceStrength;
          uniform sampler2D uMicroGrainMap;`
        );

        // Extract normal-map slope magnitude for Mortar/Crevice Cavity AO & Specular Micro-Occlusion,
        // plus precomputed tileable micro-chisel grain lookup (zero per-pixel 3D hash loops!).
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <normal_fragment_maps>',
          `float stoneCavityAO = 1.0;
          #include <normal_fragment_maps>
          #ifdef USE_NORMALMAP_TANGENTSPACE
            vec2 rawNrmXY = texture2D(normalMap, vNormalMapUv).xy * 2.0 - 1.0;
            float slopeSq = dot(rawNrmXY, rawNrmXY);
            stoneCavityAO = clamp(1.0 - slopeSq * uCavityStrength, 0.36, 1.0);
          #endif
          vec2 microUv = (vStoneWorldPos.xz + vStoneWorldPos.xy * 0.618) * 0.85;
          vec3 mgSample = texture2D(uMicroGrainMap, microUv).rgb - 0.5;
          float mG1 = mgSample.r;
          float mG2 = mgSample.g;
          vec3 microPerturb = vec3(mG1, mG2, mgSample.b) * uMicroDetailStrength;
          normal = normalize(normal + microPerturb * 0.22);
          diffuseColor.rgb *= mix(0.92, 1.07, clamp(0.5 + (mG1 * 0.65 + mG2 * 0.35), 0.0, 1.0));
          diffuseColor.rgb *= mix(1.0, stoneCavityAO, 0.68);
          roughnessFactor = clamp(roughnessFactor + (1.0 - stoneCavityAO) * 0.34 - mG1 * 0.06, 0.14, 0.99);`
        );

        // Add Horizon-Based Indirect Bounce (HBIL) from the twin fire cauldrons & upper lancet windows,
        // and apply Specular Micro-Occlusion in mortar crevices so grooves never have plastic shine.
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <lights_fragment_end>',
          `#include <lights_fragment_end>
          reflectedLight.directDiffuse *= mix(1.0, stoneCavityAO, 0.45);
          reflectedLight.indirectDiffuse *= stoneCavityAO;
          reflectedLight.directSpecular *= stoneCavityAO * stoneCavityAO;
          reflectedLight.indirectSpecular *= stoneCavityAO * stoneCavityAO;

          // Physical multi-bounce warm firelight GI from the twin atrium braziers & flanking columns
          vec3 toBrazierL = vec3(-3.65, 1.35, 0.0) - vStoneWorldPos;
          vec3 toBrazierR = vec3(3.65, 1.35, 0.0) - vStoneWorldPos;
          float distSqL = dot(toBrazierL, toBrazierL) + 2.6;
          float distSqR = dot(toBrazierR, toBrazierR) + 2.6;
          vec3 wNormal = inverseTransformDirection(normal, viewMatrix);
          float bounceL = max(0.0, dot(wNormal, normalize(toBrazierL)) * 0.65 + 0.35) / distSqL;
          float bounceR = max(0.0, dot(wNormal, normalize(toBrazierR)) * 0.65 + 0.35) / distSqR;
          vec3 fireBounceGI = vec3(1.0, 0.54, 0.20) * (bounceL + bounceR) * 5.2 * uFireBounceStrength * stoneCavityAO;

          // Analytic raking window-sill & end-wall grazing light (replaces 14 static PointLights at zero BRDF cost)
          vec3 toSideWin = vec3(sign(vStoneWorldPos.x) * 6.8, 3.8, vStoneWorldPos.z) - vStoneWorldPos;
          float sideWinDistSq = dot(toSideWin, toSideWin) + 3.2;
          float sideWinGraze = max(0.0, dot(wNormal, normalize(toSideWin)) * 0.75 + 0.25) / sideWinDistSq;
          vec3 windowGrazeGI = vec3(0.84, 0.89, 0.96) * sideWinGraze * 0.95 * stoneCavityAO;
          reflectedLight.indirectDiffuse += (fireBounceGI + windowGrazeGI) * diffuseColor.rgb;`
        );
      };
      mat.needsUpdate = true;
    }

    function setWallStoneLook() {
      currentWallStoneLookIdx = 0;
      const cfg = WALL_STONE_LOOKS[0];

      for (const mat of cathedralWallMats) {
        mat.map = mat.userData.origMap || mat.map;
        mat.normalMap = mat.userData.origNormalMap || mat.normalMap;
        mat.roughnessMap = mat.userData.origRoughnessMap || mat.roughnessMap;
        mat.emissiveMap = mat.userData.origEmissiveMap || null;
        mat.emissiveIntensity = 0.08;
        mat.roughness = cfg.roughness;
        mat.metalness = 0.02;
        if ('envMapIntensity' in mat) mat.envMapIntensity = 0.45;
        if (mat.color) mat.color.setRGB(1, 1, 1);
        if (mat.normalScale) mat.normalScale.set(cfg.normalScale, cfg.normalScale);
        mat.needsUpdate = true;
      }

      for (const mat of cathedralColumnMats) {
        mat.map = mat.userData.origMap || mat.map;
        mat.normalMap = mat.userData.origNormalMap || mat.normalMap;
        mat.roughnessMap = mat.userData.origRoughnessMap || mat.roughnessMap;
        mat.emissiveMap = mat.userData.origEmissiveMap || null;
        mat.emissiveIntensity = 0.08;
        mat.roughness = cfg.roughness;
        mat.metalness = 0.02;
        if ('envMapIntensity' in mat) mat.envMapIntensity = 0.48;
        if (mat.color) mat.color.setRGB(1, 1, 1);
        if (mat.normalScale) mat.normalScale.set(cfg.colNormalScale, cfg.colNormalScale);
        mat.needsUpdate = true;
      }

      return { index: 0, name: cfg.name, fullName: cfg.fullName };
    }

    function setFloorStoneLook() {
      currentFloorStoneLookIdx = 0;
      const cfg = FLOOR_STONE_LOOKS[0];

      for (const mat of cathedralFloorMats) {
        mat.map = mat.userData.origMap || mat.map;
        mat.normalMap = mat.userData.origNormalMap || mat.normalMap;
        mat.roughnessMap = mat.userData.origRoughnessMap || mat.roughnessMap;
        mat.emissiveMap = mat.userData.origEmissiveMap || null;
        mat.emissiveIntensity = 0.06;
        mat.roughness = cfg.roughness;
        mat.metalness = cfg.metalness;
        if (mat.color) mat.color.setRGB(1, 1, 1);
        if ('envMapIntensity' in mat) mat.envMapIntensity = 0.36;
        if (mat.normalScale) mat.normalScale.set(cfg.normalScale, cfg.normalScale);
        mat.needsUpdate = true;
      }

      return { index: 0, name: cfg.name, fullName: cfg.fullName };
    }

    function nextWallStoneLook() {
      return setWallStoneLook(0);
    }
    function prevWallStoneLook() {
      return setWallStoneLook(0);
    }
    function nextFloorStoneLook() {
      return setFloorStoneLook(0);
    }
    function prevFloorStoneLook() {
      return setFloorStoneLook(0);
    }

    // Zafer Vitrayları: katedral yüklenince pencerelere takılır
    let vitrayWindows = null;

    async function loadAllAssets() {
      const loaderBar = document.getElementById('loader-bar');
      const loaderText = document.getElementById('loader-text');
      const totalItems = PIECE_TYPES.length + 1;

      async function loadGltfModel(baseName) {
        let arrayBuffer = null;
        try {
          const resB64 = await fetch(`./assets/glb/${baseName}.glb.gz.b64`);
          if (resB64.ok) {
            const b64Text = (await resB64.text()).trim();
            if (b64Text.length > 64) {
              const binStr = atob(b64Text);
              const gzBytes = new Uint8Array(binStr.length);
              for (let i = 0; i < binStr.length; i++) {
                gzBytes[i] = binStr.charCodeAt(i);
              }
              const ds = new DecompressionStream('gzip');
              const stream = new Blob([gzBytes]).stream().pipeThrough(ds);
              arrayBuffer = await new Response(stream).arrayBuffer();
            }
          }
        } catch (e) {}

        if (!arrayBuffer) {
          const resGlb = await fetch(`./assets/glb/${baseName}.glb`);
          if (!resGlb.ok) throw new Error(`Failed to fetch ${baseName}`);
          arrayBuffer = await resGlb.arrayBuffer();
        }

        return new Promise((resolve, reject) => {
          gltfLoader.parse(arrayBuffer, './assets/glb/', (gltf) => resolve(gltf), (err) => reject(err));
        });
      }
      let loadedCount = 0;

      function bumpProgress(label) {
        loadedCount++;
        const pct = Math.min(100, Math.round((loadedCount / totalItems) * 100));
        if (loaderBar) loaderBar.style.width = `${pct}%`;
        if (loaderText) loaderText.textContent = label;
      }

      // Instantiate custom GLSL shaders for the 3 sculpted brazier flame layers & charred ember logs
      const flameCoreShader = createSculptedFlameTongueShader({
        baseColor: [1.0, 0.96, 0.72],
        midColor: [1.0, 0.64, 0.12],
        tipColor: [1.0, 0.36, 0.03],
        strength: 1.85,
        opacity: 0.92,
        zMin: 0.60,
        zMax: 1.64,
        layerSeed: 0.0
      });
      const flameMidShader = createSculptedFlameTongueShader({
        baseColor: [1.0, 0.78, 0.25],
        midColor: [1.0, 0.40, 0.04],
        tipColor: [0.92, 0.16, 0.01],
        strength: 1.35,
        opacity: 0.82,
        zMin: 0.60,
        zMax: 1.52,
        layerSeed: 2.1
      });
      const flameOuterShader = createSculptedFlameTongueShader({
        baseColor: [1.0, 0.45, 0.06],
        midColor: [0.88, 0.18, 0.015],
        tipColor: [0.45, 0.03, 0.002],
        strength: 0.95,
        opacity: 0.68,
        zMin: 0.60,
        zMax: 1.36,
        layerSeed: 4.4
      });
      const charredEmberLogsShader = createCharredEmberLogsShader();

      // 1. Load Native Full-Height Cathedral Environment (shifted by z = -0.65 so the Obsidian Altar is centered at 0, 0.7215, 0)
      const maxAniso = renderer.capabilities.getMaxAnisotropy() || 8;
      await new Promise((resolve) => {
        loadGltfModel('option8_cathedral').then(
          (gltf) => {
            const cathedralRoot = gltf.scene;
            cathedralRoot.position.set(0, 0, -0.65);

            cathedralRoot.traverse((child) => {
              if (!child.isMesh) return;
              child.receiveShadow = true;
              const meshName = child.name || '';
              const mNameFirst = (Array.isArray(child.material) ? child.material[0]?.name : child.material?.name) || '';

              if (meshName.includes('Brazier_Flame_Core') || mNameFirst.includes('Flame_Core')) {
                child.material = flameCoreShader;
                child.castShadow = false;
                child.receiveShadow = false;
                child.renderOrder = 12;
                return;
              }
              if (meshName.includes('Brazier_Flame_Mid') || mNameFirst.includes('Flame_Mid')) {
                stripIcosphereSparksFromFlameGeometry(child.geometry);
                child.material = flameMidShader;
                child.castShadow = false;
                child.receiveShadow = false;
                child.renderOrder = 11;
                return;
              }
              if (meshName.includes('Brazier_Flame_Outer') || mNameFirst.includes('Flame_Outer')) {
                child.material = flameOuterShader;
                child.castShadow = false;
                child.receiveShadow = false;
                child.renderOrder = 10;
                return;
              }
              if (meshName.includes('Embers_Logs') || mNameFirst.includes('Ember')) {
                child.material = charredEmberLogsShader;
                child.castShadow = false;
                child.receiveShadow = false;
                return;
              }

              // Only the central Obsidian Altar casts real-time directional shadows;
              // cathedral columns/walls/ceiling and twin braziers use baked 3D Chiaroscuro & BVH ray-traced AO
              // so they never project clipped or directional shadows across the floor.
              const isShadowCasterProp =
                meshName.includes('Obsidian_Altar') ||
                meshName.includes('Altar_Golden_Runes');

              const mats = Array.isArray(child.material) ? child.material : [child.material];
              for (const mat of mats) {
                if (!mat) continue;
                const mName = mat.name || '';
                const isAmberGlass =
                  mName.includes('Amber') ||
                  mName.includes('Narthex_Amber') ||
                  meshName.includes('Narthex_Amber');
                const isGlass =
                  isAmberGlass ||
                  mName.includes('Glass') ||
                  mName.includes('Lancet') ||
                  mName.includes('Rose') ||
                  meshName.includes('Glass') ||
                  meshName.includes('Window');
                const isRay = mName.includes('GodRay') || meshName.includes('GodRay');

                for (const texKey of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap']) {
                  if (mat[texKey]) {
                    mat[texKey].anisotropy = maxAniso;
                    mat[texKey].needsUpdate = true;
                  }
                }

                // Preserve native 1024x1024 GLB-baked textures before any look switching
                if (!mat.userData.origCaptured) {
                  mat.userData.origCaptured = true;
                  mat.userData.origMap = mat.map || null;
                  mat.userData.origNormalMap = mat.normalMap || null;
                  mat.userData.origRoughnessMap = mat.roughnessMap || null;
                  mat.userData.origEmissiveMap = mat.emissiveMap || null;
                }

                if (mat.normalMap && mat.normalScale) {
                  const isDoorMat = mName.includes('Oak') || mName.includes('Door') || meshName.includes('Door');
                  const nScale = isDoorMat ? 1.05 : 1.15;
                  mat.normalScale.set(nScale, nScale);
                }

                if (isAmberGlass) {
                  mat.vertexColors = false;
                  mat.color = new THREE.Color(0xffe6b8);
                  mat.emissive = new THREE.Color(0xffa033);
                  mat.emissiveIntensity = 2.45;
                  mat.roughness = 0.15;
                  mat.metalness = 0.0;
                  mat.side = THREE.DoubleSide;
                  child.castShadow = false;
                } else if (isGlass) {
                  mat.vertexColors = false;
                  mat.color = new THREE.Color(0xdbeeff);
                  mat.emissive = new THREE.Color(0x68a8ff);
                  mat.emissiveIntensity = 2.65;
                  mat.roughness = 0.15;
                  mat.metalness = 0.0;
                  mat.side = THREE.DoubleSide;
                  child.castShadow = false;
                } else if (isRay) {
                  child.visible = false;
                  child.castShadow = false;
                  child.receiveShadow = false;
                } else {
                  if (mat.map) {
                    mat.vertexColors = true;
                  }
                  child.castShadow = isShadowCasterProp;

                  // Register Wall, Column/Arch/Plinth, and Floor stone materials for live 6-look switching & Realism Shader
                  if (mName.includes('Floor') || mName.includes('Flagstone') || meshName.includes('Floor')) {
                    applyCathedralStoneRealismShader(mat, true);
                    if (!cathedralFloorMats.includes(mat)) cathedralFloorMats.push(mat);
                  } else if (
                    mName.includes('Column_Stone') ||
                    mName.includes('Tracery') ||
                    meshName.includes('Plinth') ||
                    meshName.includes('Tracery')
                  ) {
                    applyCathedralStoneRealismShader(mat, false);
                    if (!cathedralColumnMats.includes(mat)) cathedralColumnMats.push(mat);
                  } else if (
                    mName.includes('Gothic_Ashlar') ||
                    mName.includes('Ashlar') ||
                    mName.includes('Vault') ||
                    meshName.includes('Cathedral_Stone')
                  ) {
                    applyCathedralStoneRealismShader(mat, false);
                    if (!cathedralWallMats.includes(mat)) cathedralWallMats.push(mat);
                  }
                }
                mat.needsUpdate = true;
              }
            });

            // Initialize default Look 1/6 (Original Ashlar & Abbey Flagstone) on Wall/Column Stone and Floor Stone
            setWallStoneLook(0);
            setFloorStoneLook(0);
            scene.add(cathedralRoot);
            const glassMeshes = [];
            cathedralRoot.traverse((o) => {
              if (o.isMesh && o.name.includes('Glass')) glassMeshes.push(o);
            });
            vitrayWindows = createVitrayWindows(scene, glassMeshes);

            bumpProgress('Cathedral Architecture Loaded...');
            resolve();
          },
          (err) => {
            console.warn('Cathedral GLB load warning:', err);
            bumpProgress('Cathedral Loaded');
            resolve();
          }
        );
      });

      // 2. Load 6 Sculpted & Rigged Chess Piece Models (shared between White & Black with PBR materials)
      for (const type of PIECE_TYPES) {
        await new Promise((resolve) => {
          loadGltfModel(`${type}_white`).then(
            (gltf) => {
              const toRemove = [];
              gltf.scene.traverse((child) => {
                const nm = child.name || '';
                if (nm.includes('Icosphere') || nm.includes('glTF_not_exported')) {
                  child.visible = false;
                  toRemove.push(child);
                }
              });
              for (const rem of toRemove) {
                if (rem.parent) rem.parent.remove(rem);
              }

              const tpl = {
                scene: gltf.scene,
                animations: gltf.animations || []
              };
              pieceTemplates[`${type}_w`] = tpl;
              pieceTemplates[`${type}_b`] = tpl;
              bumpProgress(`Summoned ${type.toUpperCase()} Statue...`);
              resolve();
            },
            (err) => {
              console.warn(`Piece load warning (${type}):`, err);
              bumpProgress(`Loaded ${type}`);
              resolve();
            }
          );
        });
      }

      document.getElementById('loading-overlay')?.classList.add('hidden');
      emitGameEvent('cm:ready', {});
    }

    // =========================================================================
    // Chess Game State, Complete Move Rules, and AI Engine
    // =========================================================================
    let boardState = Array.from({ length: 8 }, () => Array(8).fill(null));
    let currentTurn = 'w';
    let selectedSquare = null;
    let validMoves = [];
    let isAnimatingMove = false;
    let gameOver = false;
    let capturedByWhite = 0;
    let capturedByBlack = 0;

    // Mode & Player Configuration
    let gameMode = 'single'; // 'single' | 'multi'
    let playerColor = 'w';   // 'w' | 'b' | 'spectator'
    let aiAutoPlay = true;
    let aiTimer = null;

    // Masaüstü sürümü: menü / bot maçı durumu
    let gameActive = false;       // menüdeyken false: bot oynamaz, tıklama kapalı
    let botLevel = 4;
    let aiThinking = false;
    let aiRequestSeq = 0;
    let cinematicCaptures = true;
    // Animasyon hızı: 'cinematic' (varsayılan), 'fast' (taş alma sinematiği yok, hareketler ~2 kat hızlı),
    // 'instant' (hamle animasyonu aynı karede tamamlanır)
    let animSpeedMode = 'cinematic';
    const FAST_ANIM_SCALE = 2.2;
    let positionKeys = [];        // üç kez tekrar tespiti
    let halfmoveClock = 0;        // 50 hamle kuralı
    let enPassantTarget = null;   // geçerken alma karesi {r,c}: son hamle iki kare piyon ilerlemesiyse
    let pendingPromotion = null;  // oyuncunun terfi seçimi beklenen hamlesi
    let halfmoveHistory = [];
    let resultEmitted = false;
    let lastCheckKey = '';
    let hotseatMode = false;      // aynı ekranda 2 oyuncu: bot yok, iki renk de oynanır
    let spectatorMode = false;    // online izleyici: tahtaya dokunulamaz
    let onlineMode = false;       // online maç: bot yok, rakip hamleleri ağdan gelir
    // Bulmaca modu: çözüm hamleleri (UCI), sıradaki hamle sırası; rakip hamleleri otomatik oynanır
    let puzzle = null;            // { moves: string[], idx: number, done: boolean, ask: number[] | null }
    // Sıradaki bulmaca hamlesini oyuncu mu yapar: bulmacada tek sıralılar, Ölümsüz Maçlar'da yalnızca sorulanlar
    const puzzleAsks = () => (puzzle.ask ? puzzle.ask.includes(puzzle.idx) : puzzle.idx % 2 === 1);
    let puzzleTimer = null;
    const remoteMoveQueue = [];

    function emitGameEvent(name, detail) {
      try {
        window.dispatchEvent(new CustomEvent(name, { detail }));
      } catch (e) {}
    }

    function boardCells() {
      return boardState.map((row) =>
        row.map((p) => (p ? { type: p.type, color: p.color, hasMoved: Boolean(p.hasMoved) } : null))
      );
    }

    // Bot hesaplaması Web Worker içinde; desteklenmezse aynı iş parçacığında çalışır
    let aiWorker = null;
    const aiPending = new Map();
    const aiPendingJobs = new Map();
    try {
      aiWorker = new Worker(new URL('./game/aiWorker.js', import.meta.url), { type: 'module' });
      aiWorker.onmessage = (e) => {
        const { id, result } = e.data || {};
        const cb = aiPending.get(id);
        aiPendingJobs.delete(id);
        if (cb) {
          aiPending.delete(id);
          cb(result);
        }
      };
      aiWorker.onerror = (err) => {
        console.warn('AI worker unavailable, falling back to main thread', err && err.message);
        aiWorker = null;
        // bekleyen istekleri ana iş parçacığında çöz
        for (const [id, job] of aiPendingJobs) {
          aiPendingJobs.delete(id);
          const cb = aiPending.get(id);
          aiPending.delete(id);
          if (cb) {
            try { cb(findBestMove(job.request, job.level)); } catch (e) { cb(null); }
          }
        }
      };
    } catch (e) {
      aiWorker = null;
    }

    let botStyle = null;
    let customStart = false;
    let captureCam = false;       // süren hamlede kamerayı düello sahnesi yönetiyor
    let film = null;              // Katedral Sineması: { saved, shot, onFrame }
    function uciHistoryList() {
      const P = { queen: 'q', rook: 'r', bishop: 'b', knight: 'n' };
      return moveHistory.map((h) => {
        const m = h.move;
        return 'abcdefgh'[m.fromC] + (8 - m.fromR) + 'abcdefgh'[m.toC] + (8 - m.toR) + (m.promotion ? P[m.promotion] || '' : '');
      });
    }
    function computeMoveAsync(level, withStyle = false) {
      const style = withStyle && botStyle && !customStart && variant === 'standard' && !duelMode ? botStyle : null;
      const request = {
        ...(style ? { style, uciHistory: uciHistoryList() } : {}),
        cells: boardCells(),
        turn: currentTurn,
        ep: enPassantTarget,
        ...(vopts() || {}),
        ...duelRestrictionsFor(currentTurn),
        history: moveHistory.map((h) => ({ cells: h.snapshot.cells, turn: h.snapshot.currentTurn, ep: h.snapshot.enPassantTarget }))
      };
      return new Promise((resolve) => {
        if (aiWorker) {
          const id = 'ai' + Math.random().toString(36).slice(2);
          aiPending.set(id, resolve);
          aiPendingJobs.set(id, { request, level });
          aiWorker.postMessage({ id, request, level });
          // güvenlik: işçi yanıt vermezse ana iş parçacığında hesapla
          const limit = (typeof level === 'object' ? level.time : 4000) + 6000;
          setTimeout(() => {
            if (!aiPending.has(id)) return;
            aiPending.delete(id);
            aiPendingJobs.delete(id);
            try { resolve(findBestMove(request, level)); } catch (e) { resolve(null); }
          }, limit);
        } else {
          setTimeout(() => {
            try {
              resolve(findBestMove(request, level));
            } catch (e) {
              resolve(null);
            }
          }, 30);
        }
      });
    }

    // Multiplayer State
    let roomCode = null;
    let playerToken = localStorage.getItem('cathedral_mate_token') || '';
    let roomEventSource = null;
    let roomPollTimer = null;
    let appliedMoveSeq = 0;
    let appliedResetCount = 0;

    // Camera Animation & Telemetry State
    const cameraTelemetry = {
      lastAttackSamples: [],
      attackCount: 0,
      maxStepDelta: 0,
      columnDeflections: 0,
      minColumnClearance: Infinity,
      lastColumnClearance: Infinity
    };
    window.__cathedralMateTelemetry = cameraTelemetry;

    let activeCamTransition = null; // { startPos, endPos, startTarget, endTarget, elapsed, duration }

    function flushOrbitControlsDamping() {
      const wasDamping = orbitControls.enableDamping;
      orbitControls.enableDamping = false;
      orbitControls.update();
      enforceCathedralBoundsAndSolidColumns(null, camera.position, orbitControls.target);
      camera.lookAt(orbitControls.target);
      orbitControls.enableDamping = wasDamping;
    }

    function smoothCameraTo(targetPos, targetLookAt, duration = 0.75) {
      flushOrbitControlsDamping();
      const clampedPos = targetPos.clone();
      const clampedLook = targetLookAt.clone();
      enforceCathedralBoundsAndSolidColumns(clampedPos, clampedPos, clampedLook);
      activeCamTransition = {
        startPos: camera.position.clone(),
        endPos: clampedPos,
        startTarget: orbitControls.target.clone(),
        endTarget: clampedLook,
        elapsed: 0,
        duration: Math.max(0.05, duration)
      };
    }

    function setCameraForSide(color, immediate = false) {
      // White sits at +Z looking toward -Z (across the Obsidian Altar down the Cathedral Nave & Rose Window)
      // Black sits at -Z looking toward +Z (across the Obsidian Altar toward the South Narthex Royal Amber Triptych)
      const zSign = color === 'b' ? -1 : 1;
      const desiredPos = new THREE.Vector3(0, 2.22, zSign * 2.72);
      const desiredTarget = new THREE.Vector3(0, 0.85, zSign * -0.15);
      if (immediate) {
        activeCamTransition = null;
        camera.position.copy(desiredPos);
        orbitControls.target.copy(desiredTarget);
        flushOrbitControlsDamping();
      } else {
        smoothCameraTo(desiredPos, desiredTarget, 0.8);
      }
    }

    function instantiatePiece(type, color, r, c) {
      const tpl = pieceTemplates[`${type}_${color}`];
      let root;
      let mixer = null;
      const actions = {};

      if (tpl && tpl.scene) {
        root = SkeletonUtils.clone(tpl.scene);
        const primaryMat = color === 'w' ? whitePieceMat : blackPieceMat;
        root.traverse((child) => {
          const nm = child.name || '';
          if (nm.includes('Icosphere') || nm.includes('glTF_not_exported')) {
            child.visible = false;
            return;
          }
          if (child.isMesh) {
            const mName = child.material?.name || '';
            if (mName.includes('Gold') || mName.includes('Trim') || mName.includes('Bronze') || mName.includes('Glow')) {
              child.material = goldTrimMat;
            } else if (mName.includes('Steel')) {
              child.material = forgedSteelMat;
            } else {
              child.material = primaryMat;
            }
            child.castShadow = true;
            child.receiveShadow = true;
          }
        });
        mixer = new THREE.AnimationMixer(root);
        for (const clip of tpl.animations) {
          actions[clip.name] = mixer.clipAction(clip);
        }
        activeMixers.push(mixer);
      } else {
        root = new THREE.Mesh(
          new THREE.CylinderGeometry(0.1, 0.14, 0.42, 16),
          color === 'w' ? whitePieceMat : blackPieceMat
        );
      }

      const worldPos = boardToWorld(r, c);
      root.position.copy(worldPos);
      const scale = BOARD_SQ_SIZE;
      root.scale.set(scale, scale, scale);
      // White (at +Z, r=6,7) faces -Z (Math.PI); Black (at -Z, r=0,1) faces +Z (0)
      root.rotation.y = color === 'w' ? Math.PI : 0;
      scene.add(root);

      const pieceObj = {
        type,
        color,
        r,
        c,
        mesh: root,
        mixer,
        actions,
        currentAction: null,
        hasMoved: false
      };

      root.traverse((child) => {
        child.userData.piece = pieceObj;
      });
      // Hızlı animasyon modunda sadece hareket eden taşın klibi hızlanır, boştaki taşların nefes alması değil
      if (mixer) mixer.__piece = pieceObj;

      playPieceClip(pieceObj, 'Idle', true, 0);
      return pieceObj;
    }

    // Exact per-piece Attack keyframe synchronization (24 fps Blender clips, zero overhead suspension freeze):
    // - All 6 pieces wind up smoothly through Frame 8..10 (0.29s..0.38s), launch their weapon strike at Frame 9..10 (0.35s..0.38s),
    //   make physical weapon contact at Frame 15 (0.58s..0.60s), and drive through the opponent at Frame 19.5..20 (0.76s..0.79s) before shatter burst!
    const ATTACK_SYNC_PROFILES = {
      pawn:   { timeScale: 1.15, swingStartClip: 0.36, contactClip: 0.60, blowClip: 0.78, maxLunge: 0.095 },
      king:   { timeScale: 1.10, swingStartClip: 0.34, contactClip: 0.56, blowClip: 0.75, maxLunge: 0.080 },
      queen:  { timeScale: 1.08, swingStartClip: 0.35, contactClip: 0.58, blowClip: 0.77, maxLunge: 0.065 },
      rook:   { timeScale: 1.06, swingStartClip: 0.35, contactClip: 0.58, blowClip: 0.77, maxLunge: 0.055 },
      knight: { timeScale: 1.08, swingStartClip: 0.35, contactClip: 0.58, blowClip: 0.77, maxLunge: 0.060 },
      bishop: { timeScale: 1.08, swingStartClip: 0.35, contactClip: 0.58, blowClip: 0.77, maxLunge: 0.065 }
    };

    function playPieceClip(piece, clipKeyword, loop = true, fadeSeconds = 0.18) {
      if (!piece || !piece.actions) return;
      const lowerKw = clipKeyword.toLowerCase();
      const key = Object.keys(piece.actions).find((k) =>
        k.toLowerCase().includes(lowerKw)
      );
      if (!key) return;
      const nextAction = piece.actions[key];
      const isIdle = lowerKw.includes('idle');
      const isAttack = lowerKw.includes('attack');
      if (piece.currentAction && piece.currentAction !== nextAction) {
        piece.currentAction.fadeOut(fadeSeconds);
      }
      nextAction.reset();
      nextAction.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, loop ? Infinity : 1);
      nextAction.clampWhenFinished = !loop;
      if (isAttack) {
        const prof = ATTACK_SYNC_PROFILES[piece.type] || ATTACK_SYNC_PROFILES.queen;
        nextAction.timeScale = prof.timeScale;
      } else {
        // Deliberate, weighty stone stride and idle breathing (another 10% slower than 0.90)
        nextAction.timeScale = 0.81;
      }
      if (isIdle && (!fadeSeconds || fadeSeconds <= 0.01)) {
        // Stagger initial idle phase per board square so the 32 pieces breathe organically out of lockstep
        nextAction.time = ((piece.r * 5 + piece.c * 3) % 16) * 0.11;
      }
      nextAction.fadeIn(fadeSeconds).play();
      piece.currentAction = nextAction;
      piece.currentIsIdle = isIdle;
      if (piece.mixer) {
        piece.mixer.update(0.016);
      }
      renderer.shadowMap.needsUpdate = true;
    }

    function clearAllPieces() {
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          if (boardState[r][c] && boardState[r][c].mesh) {
            scene.remove(boardState[r][c].mesh);
          }
          boardState[r][c] = null;
        }
      }
      activeMixers.length = 0;
    }

    // Scripted Chess Notation & Step-Through Choreography State (Features 3a, 3b, 3c)
    let scriptedGameActive = false;
    let scriptDeviated = false;
    let scriptMoves = [];
    let scriptCursor = 0;
    let moveHistory = [];
    let preMoveHighlightTask = null;
    let activeDuelSavedCam = null;
    let checkmateState = {
      active: false,
      bannerVisible: false,
      defeatedColor: null,
      winnerColor: null,
      kingFallAngleDeg: 0,
      phase: 'none'
    };

    function clearCheckmateSequence() {
      checkmateState.active = false;
      checkmateState.bannerVisible = false;
      checkmateState.defeatedColor = null;
      checkmateState.winnerColor = null;
      checkmateState.kingFallAngleDeg = 0;
      checkmateState.phase = 'none';
      const overlay = document.getElementById('checkmate-overlay');
      if (overlay) {
        overlay.classList.remove('visible');
      }
    }

    function captureBoardSnapshot() {
      return {
        currentTurn,
        gameOver,
        capturedByWhite,
        capturedByBlack,
        scriptCursor,
        scriptedGameActive,
        scriptDeviated,
        enPassantTarget,
        duel: duelSnapshot(),
        cells: boardState.map((row) =>
          row.map((p) => (p ? { type: p.type, color: p.color, hasMoved: Boolean(p.hasMoved) } : null))
        )
      };
    }

    function restoreBoardSnapshot(snap) {
      if (!snap) return false;
      if (aiTimer) {
        clearTimeout(aiTimer);
        aiTimer = null;
      }
      preMoveHighlightTask = null;
      activeMoveTweens.length = 0;
      clearCheckmateSequence();
      for (const d of shatterDebris) {
        if (d.mesh) scene.remove(d.mesh);
      }
      shatterDebris.length = 0;
      // Işık gizlenmez, yalnızca söner: ışık sayısı değişince bütün malzemeler yeniden derlenir ve oyun donar
      impactFlashLight.intensity = 0;
      if (activeDuelSavedCam) {
        camera.position.copy(activeDuelSavedCam.pos);
        orbitControls.target.copy(activeDuelSavedCam.target);
        activeDuelSavedCam = null;
      }
      orbitControls.enabled = true;
      orbitControls.update();

      clearAllPieces();
      clearSquareHighlights();
      selectedSquare = null;
      validMoves = [];
      isAnimatingMove = false;
      currentTurn = snap.currentTurn;
      gameOver = snap.gameOver;
      enPassantTarget = snap.enPassantTarget || null;
      pendingPromotion = null;
      setTimeout(() => {
        const prev = moveHistory[moveHistory.length - 1];
        setLastMoveHighlight(prev ? prev.move : null);
      }, 0);
      capturedByWhite = snap.capturedByWhite;
      capturedByBlack = snap.capturedByBlack;
      if (typeof snap.scriptCursor === 'number') {
        scriptCursor = snap.scriptCursor;
      }
      if (typeof snap.scriptedGameActive === 'boolean') {
        scriptedGameActive = snap.scriptedGameActive;
      }
      if (typeof snap.scriptDeviated === 'boolean') {
        scriptDeviated = snap.scriptDeviated;
      }

      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const cell = snap.cells[r][c];
          if (cell) {
            const inst = instantiatePiece(cell.type, cell.color, r, c);
            inst.hasMoved = Boolean(cell.hasMoved);
            boardState[r][c] = inst;
          }
        }
      }

      duelRestore(snap.duel);
      if (duelMode) showDuelTargets(null);
      updateVariantFx();
      renderer.shadowMap.needsUpdate = true;
      updateTurnUI();
      if (typeof updateScriptBarUI === 'function') updateScriptBarUI();
      emitDuelState();
      return true;
    }

    function resetChessBoard(orientCamera = true, preserveScript = false) {
      if (aiTimer) {
        clearTimeout(aiTimer);
        aiTimer = null;
      }
      preMoveHighlightTask = null;
      activeMoveTweens.length = 0;
      clearCheckmateSequence();
      if (activeDuelSavedCam) {
        camera.position.copy(activeDuelSavedCam.pos);
        orbitControls.target.copy(activeDuelSavedCam.target);
        activeDuelSavedCam = null;
      }
      orbitControls.enabled = true;
      clearAllPieces();
      clearSquareHighlights();
      selectedSquare = null;
      validMoves = [];
      currentTurn = 'w';
      isAnimatingMove = false;
      gameOver = false;
      capturedByWhite = 0;
      capturedByBlack = 0;
      moveHistory = [];
      scriptDeviated = false;
      if (!preserveScript) {
        scriptCursor = 0;
      }
      aiThinking = false;
      aiRequestSeq++;
      positionKeys = [];
      halfmoveClock = 0;
      enPassantTarget = null;
      setLastMoveHighlight(null);
      pendingPromotion = null;
      halfmoveHistory = [];
      resultEmitted = false;
      lastCheckKey = '';
      duelState = freshDuelState();
      showDuelTargets(null);
      clearHintArrow();
      if (typeof cancelPremove === 'function') cancelPremove();

      const backRow = variant === 'chess960' ? chess960BackRank(variant960) : CLASSIC_BACK;
      for (let c = 0; c < 8; c++) {
        boardState[7][c] = instantiatePiece(backRow[c], 'w', 7, c);
        boardState[6][c] = instantiatePiece('pawn', 'w', 6, c);
        boardState[1][c] = instantiatePiece('pawn', 'b', 1, c);
        boardState[0][c] = instantiatePiece(backRow[c], 'b', 0, c);
      }

      if (orientCamera) {
        const viewSide = playerColor === 'b' ? 'b' : 'w';
        playerCamSide = viewSide;
        setActiveCamButton('btn-cam-player');
        setCameraForSide(viewSide, false);
      }

      positionKeys.push(positionKey(boardCells(), currentTurn, enPassantTarget, vopts()));
      updateVariantFx();
      renderer.shadowMap.needsUpdate = true;
      updateTurnUI();
      if (typeof updateScriptBarUI === 'function') updateScriptBarUI();
      emitGameEvent('cm:reset', { playerColor, variant, variant960: variant === 'chess960' ? variant960 : null });
      emitDuelState();
      maybeScheduleAIMove();
    }

    // =========================================================================
    // Legal Chess Move Generation (Including Check Filtering)
    // =========================================================================
    function getPseudoMovesForPiece(r, c, board = boardState) {
      const piece = board[r][c];
      if (!piece) return [];
      const moves = [];
      const { type, color } = piece;
      const dir = color === 'w' ? -1 : 1;

      const inBounds = (nr, nc) => nr >= 0 && nr < 8 && nc >= 0 && nc < 8;
      const addMove = (nr, nc) => {
        if (!inBounds(nr, nc)) return false;
        const target = board[nr][nc];
        if (!target) {
          moves.push({ r: nr, c: nc, capture: false });
          return true;
        } else if (target.color !== color) {
          moves.push({ r: nr, c: nc, capture: true });
          return false;
        }
        return false;
      };

      if (type === 'pawn') {
        if (inBounds(r + dir, c) && !board[r + dir][c]) {
          moves.push({ r: r + dir, c, capture: false });
          const startRow = color === 'w' ? 6 : 1;
          if (r === startRow && !board[r + dir * 2][c]) {
            moves.push({ r: r + dir * 2, c, capture: false });
          }
        }
        for (const dc of [-1, 1]) {
          if (inBounds(r + dir, c + dc)) {
            const target = board[r + dir][c + dc];
            if (target && target.color !== color) {
              moves.push({ r: r + dir, c: c + dc, capture: true });
            }
          }
        }
      } else if (type === 'knight') {
        const jumps = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]];
        for (const [dr, dc] of jumps) addMove(r + dr, c + dc);
      } else if (type === 'king') {
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            if (dr !== 0 || dc !== 0) addMove(r + dr, c + dc);
          }
        }
      } else {
        const dirs = [];
        if (type === 'rook' || type === 'queen') dirs.push([-1,0],[1,0],[0,-1],[0,1]);
        if (type === 'bishop' || type === 'queen') dirs.push([-1,-1],[-1,1],[1,-1],[1,1]);
        for (const [dr, dc] of dirs) {
          for (let step = 1; step < 8; step++) {
            if (!addMove(r + dr * step, c + dc * step)) break;
          }
        }
      }
      return moves;
    }

    function isKingInCheck(color, board = boardState) {
      let kingR = -1;
      let kingC = -1;
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const p = board[r][c];
          if (p && p.color === color && p.type === 'king') {
            kingR = r;
            kingC = c;
            break;
          }
        }
      }
      if (kingR === -1) return true;
      const oppColor = color === 'w' ? 'b' : 'w';
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const p = board[r][c];
          if (p && p.color === oppColor) {
            const oppMoves = getPseudoMovesForPiece(r, c, board);
            if (oppMoves.some((m) => m.r === kingR && m.c === kingC)) {
              return true;
            }
          }
        }
      }
      return false;
    }

    function getLegalMovesForPiece(r, c) {
      const piece = boardState[r][c];
      if (!piece) return [];
      if (variantRules()) return variantLegalFor(r, c);
      const pseudo = getPseudoMovesForPiece(r, c, boardState);
      const legal = [];
      for (const m of pseudo) {
        const savedTarget = boardState[m.r][m.c];
        boardState[m.r][m.c] = piece;
        boardState[r][c] = null;
        const inCheck = isKingInCheck(piece.color, boardState);
        boardState[r][c] = piece;
        boardState[m.r][m.c] = savedTarget;
        if (!inCheck) legal.push(m);
      }

      // Castling (Kingside O-O to c=6, Queenside O-O-O to c=2)
      const homeRow = piece.color === 'w' ? 7 : 0;
      if (
        piece.type === 'king' &&
        !piece.hasMoved &&
        r === homeRow &&
        c === 4 &&
        !isKingInCheck(piece.color, boardState)
      ) {
        // Kingside (O-O: King e->g [4->6], Rook h->f [7->5])
        const kRook = boardState[homeRow][7];
        if (
          kRook &&
          kRook.type === 'rook' &&
          kRook.color === piece.color &&
          !kRook.hasMoved &&
          !boardState[homeRow][5] &&
          !boardState[homeRow][6]
        ) {
          boardState[homeRow][5] = piece;
          boardState[homeRow][4] = null;
          const checkF = isKingInCheck(piece.color, boardState);
          boardState[homeRow][6] = piece;
          boardState[homeRow][5] = null;
          const checkG = isKingInCheck(piece.color, boardState);
          boardState[homeRow][4] = piece;
          boardState[homeRow][6] = null;
          if (!checkF && !checkG) {
            legal.push({ r: homeRow, c: 6, capture: false, castle: 'k', rookFromC: 7, rookToC: 5 });
          }
        }
        // Queenside (O-O-O: King e->c [4->2], Rook a->d [0->3])
        const qRook = boardState[homeRow][0];
        if (
          qRook &&
          qRook.type === 'rook' &&
          qRook.color === piece.color &&
          !qRook.hasMoved &&
          !boardState[homeRow][1] &&
          !boardState[homeRow][2] &&
          !boardState[homeRow][3]
        ) {
          boardState[homeRow][3] = piece;
          boardState[homeRow][4] = null;
          const checkD = isKingInCheck(piece.color, boardState);
          boardState[homeRow][2] = piece;
          boardState[homeRow][3] = null;
          const checkC = isKingInCheck(piece.color, boardState);
          boardState[homeRow][4] = piece;
          boardState[homeRow][2] = null;
          if (!checkD && !checkC) {
            legal.push({ r: homeRow, c: 2, capture: false, castle: 'q', rookFromC: 0, rookToC: 3 });
          }
        }
      }

      // Geçerken alma: yalnızca motor da yasal sayıyorsa (açmaz kontrolü dahil)
      if (piece.type === 'pawn' && enPassantTarget && piece.color === currentTurn) {
        const dir = piece.color === 'w' ? -1 : 1;
        const ep = enPassantTarget;
        if (r + dir === ep.r && Math.abs(c - ep.c) === 1) {
          try {
            const ok = legalMoveList(boardCells(), currentTurn, ep).some(
              (m) => m.enPassant && m.fromR === r && m.fromC === c && m.toR === ep.r && m.toC === ep.c
            );
            if (ok) legal.push({ r: ep.r, c: ep.c, capture: true, enPassant: true });
          } catch (e) {}
        }
      }

      return duelMode ? legal.filter((m) => duelMoveAllowed(piece, r, m)) : legal;
    }

    function getAllLegalMoves(color) {
      const all = [];
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const p = boardState[r][c];
          if (p && p.color === color) {
            const moves = getLegalMovesForPiece(r, c);
            for (const m of moves) {
              all.push({ fromR: r, fromC: c, toR: m.r, toC: m.c, capture: m.capture, castle: m.castle || null });
            }
          }
        }
      }
      return all;
    }

    // =========================================================================
    // Büyücü Düellosu: mana ve büyüler
    // Her oyuncu kendi hamlesinden önce en fazla bir büyü yapar, sonra normal hamlesini oynar.
    // Mana: her hamlede +1, taş alınca +1 daha (en fazla DUEL_MANA_MAX).
    //   Buz Mührü (3): rakibin şah dışı bir taşı, rakibin sıradaki turunda oynayamaz.
    //   Kraliyet Kalkanı (2): kendi şah dışı taşın, rakibin sıradaki turunda alınamaz.
    //   Diriliş (4): kaybedilen bir piyon, kendi 2. sırandaki boş bir kareye geri döner.
    // Büyü rakibi hiç yasal hamlesiz bırakırsa büyü bozulur (büyüyle mat/pat yok).
    // =========================================================================
    const DUEL_SPELLS = {
      freeze: { cost: 3, name: 'Buz Mührü' },
      shield: { cost: 2, name: 'Kraliyet Kalkanı' },
      revive: { cost: 4, name: 'Diriliş' }
    };
    const DUEL_MANA_MAX = 7;
    let duelMode = false;

    // =========================================================================
    // Varyantlar: standard | chess960 | koth (Sunak Hâkimiyeti) | atomic | fog (Savaş Sisi)
    // Chess960, Sunak ve Atomik'te kurallar chessAI.js'teki tek hamle üreticisinden gelir
    // (bot ile oyuncu aynı kuralları kullanır). Savaş Sisi kural olarak klasiktir.
    // =========================================================================
    let variant = 'standard';
    let variant960 = 518; // klasik dizilim numarası
    let variantCastle = null; // Chess960: { k, kr, qr } dosyaları
    const CLASSIC_BACK = ['rook', 'knight', 'bishop', 'queen', 'king', 'bishop', 'knight', 'rook'];
    function variantRules() {
      return variant === 'chess960' || variant === 'koth' || variant === 'atomic';
    }
    function vopts(extra) {
      if (!variantRules()) return extra || undefined;
      return { variant, castle: variantCastle || undefined, ...(extra || {}) };
    }
    function variantLegalFor(r, c) {
      const piece = boardState[r][c];
      if (!piece) return [];
      const list = legalMoveList(boardCells(), piece.color, piece.color === currentTurn ? enPassantTarget : null, vopts());
      const out = [];
      for (const m of list) {
        if (m.fromR !== r || m.fromC !== c) continue;
        if (m.promotion && m.promotion !== 'queen') continue; // terfi seçimi ayrıca sorulur
        const target = boardState[m.toR][m.toC];
        const entry = { r: m.toR, c: m.toC, capture: Boolean(m.enPassant || (target && target.color !== piece.color && !m.castle)) };
        if (m.enPassant) entry.enPassant = true;
        if (m.castle) {
          entry.castle = m.castle;
          entry.rookFromC = m.castle === 'k' ? (variantCastle ? variantCastle.kr : 7) : (variantCastle ? variantCastle.qr : 0);
          entry.rookToC = m.castle === 'k' ? 5 : 3;
        }
        out.push(entry);
      }
      // aynı kareye hem normal şah hamlesi hem rok varsa normal hamle önce gelsin (rok için kaleye tıklanır)
      out.sort((a, b) => (a.castle ? 1 : 0) - (b.castle ? 1 : 0));
      return out;
    }
    function variantStatus() {
      return gameStatus(boardCells(), currentTurn, enPassantTarget, vopts());
    }

    // Atomik patlama: kareleri boşalt, taşları parçala, kısa bir ışık patlaması
    function atomicExplode(toR, toC, moverColor) {
      const blast = atomicBlast(boardCells(), toR, toC);
      let n = 0;
      for (const [r, c] of blast) {
        const p = boardState[r][c];
        if (!p) continue;
        if (p.mesh) {
          const origin = p.mesh.position.clone();
          scene.remove(p.mesh);
          spawnStoneShatter(origin, p.color);
        }
        boardState[r][c] = null;
        if (r !== toR || c !== toC) {
          if (p.color !== moverColor) {
            if (moverColor === 'w') capturedByWhite += 1;
            else capturedByBlack += 1;
          }
        }
        n++;
      }
      const at = boardToWorld(toR, toC);
      impactFlashLight.position.set(at.x, BOARD_SURFACE_Y + 0.3, at.z);
      impactFlashLight.visible = true;
      impactFlashLight.intensity = 9;
      let t = 0;
      activeMoveTweens.push((dt) => {
        t += dt;
        impactFlashLight.intensity = Math.max(0, 9 * (1 - t / 0.6));
        if (t >= 0.6) { impactFlashLight.intensity = 0; impactFlashLight.visible = false; return true; }
        return false;
      });
      renderer.shadowMap.needsUpdate = true;
      emitGameEvent('cm:explosion', { r: toR, c: toC, pieces: n });
    }

    // Sunak Hâkimiyeti: merkezdeki 4 kare altın ışıkla parlar
    const hillGroup = new THREE.Group();
    {
      const geo = new THREE.PlaneGeometry(BOARD_SQ_SIZE * 0.96, BOARD_SQ_SIZE * 0.96).rotateX(-Math.PI / 2);
      const mat = new THREE.MeshBasicMaterial({ color: 0xffc94a, transparent: true, opacity: 0.28, depthWrite: false });
      for (const [r, c] of [[3, 3], [3, 4], [4, 3], [4, 4]]) {
        const m = new THREE.Mesh(geo, mat);
        const at = boardToWorld(r, c);
        m.position.set(at.x, BOARD_SURFACE_Y + 0.006, at.z);
        m.renderOrder = 2;
        hillGroup.add(m);
      }
      hillGroup.visible = false;
      hillGroup.userData.mat = mat;
      scene.add(hillGroup);
    }

    // Savaş Sisi: oyuncunun taşlarının göremediği kareler karanlık, oradaki rakip taşlar gizli
    const fogGroup = new THREE.Group();
    const fogTiles = [];
    {
      const geo = new THREE.PlaneGeometry(BOARD_SQ_SIZE * 1.0, BOARD_SQ_SIZE * 1.0).rotateX(-Math.PI / 2);
      const mat = new THREE.MeshBasicMaterial({ color: 0x0b0d14, transparent: true, opacity: 0.78, depthWrite: false });
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const m = new THREE.Mesh(geo, mat);
          const at = boardToWorld(r, c);
          m.position.set(at.x, BOARD_SURFACE_Y + 0.008, at.z);
          m.renderOrder = 3;
          m.visible = false;
          fogGroup.add(m);
          fogTiles.push(m);
        }
      }
      fogGroup.visible = false;
      scene.add(fogGroup);
    }
    let fogVisible = null; // 8x8 boolean
    function fogViewer() {
      // aynı ekranda iki kişide sıradaki oyuncunun gözünden; diğer modlarda oyuncunun rengi
      return hotseatMode ? currentTurn : playerColor;
    }
    function computeFogVisibility(color) {
      const vis = Array.from({ length: 8 }, () => Array(8).fill(false));
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const p = boardState[r][c];
          if (!p || p.color !== color) continue;
          vis[r][c] = true;
          for (const m of getPseudoMovesForPiece(r, c, boardState)) vis[m.r][m.c] = true;
          if (p.type === 'pawn') {
            const dir = color === 'w' ? -1 : 1;
            for (const dc of [-1, 1]) {
              const rr = r + dir, cc = c + dc;
              if (rr >= 0 && rr < 8 && cc >= 0 && cc < 8) vis[rr][cc] = true;
            }
          }
        }
      }
      if (enPassantTarget && color === currentTurn) vis[enPassantTarget.r][enPassantTarget.c] = vis[enPassantTarget.r][enPassantTarget.c] || false;
      return vis;
    }
    function updateVariantFx() {
      hillGroup.visible = variant === 'koth' && gameActive;
      const fogOn = variant === 'fog' && gameActive && !gameOver && !puzzle;
      fogGroup.visible = fogOn;
      fogVisible = fogOn ? computeFogVisibility(fogViewer()) : null;
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const tile = fogTiles[r * 8 + c];
          tile.visible = Boolean(fogOn && !fogVisible[r][c]);
          const p = boardState[r][c];
          if (p && p.mesh) {
            const hide = fogOn && p.color !== fogViewer() && !fogVisible[r][c];
            p.mesh.visible = !hide;
          }
        }
      }
    }
    window.__cmFog = () => (fogVisible ? fogVisible.map((row) => row.slice()) : null);
    let duelBypass = false;
    function freshDuelState() {
      return { mana: { w: 0, b: 0 }, cast: false, frozen: null, shield: null, targeting: null };
    }
    let duelState = freshDuelState();

    function findPieceSquare(piece) {
      if (!piece) return null;
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          if (boardState[r][c] === piece) return { r, c };
        }
      }
      return null;
    }

    function duelMoveAllowed(piece, fromR, m) {
      if (!duelMode || duelBypass) return true;
      const fz = duelState.frozen;
      if (fz && fz.piece === piece && fz.by !== piece.color) return false;
      const sh = duelState.shield;
      if (sh && sh.by !== piece.color) {
        const victim = m.enPassant ? boardState[fromR][m.c] : boardState[m.r][m.c];
        if (victim && victim === sh.piece) return false;
      }
      return true;
    }

    function duelPawnCount(color) {
      let n = 0;
      for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
        const p = boardState[r][c];
        if (p && p.color === color && p.type === 'pawn') n++;
      }
      return n;
    }

    function duelPublicState() {
      const sq = (e) => {
        if (!e) return null;
        const s = findPieceSquare(e.piece);
        return s ? { r: s.r, c: s.c, by: e.by } : null;
      };
      return {
        active: duelMode,
        mana: { ...duelState.mana },
        max: DUEL_MANA_MAX,
        cast: duelState.cast,
        turn: currentTurn,
        targeting: duelState.targeting,
        frozen: sq(duelState.frozen),
        shield: sq(duelState.shield),
        canRevive: { w: duelPawnCount('w') < 8, b: duelPawnCount('b') < 8 }
      };
    }
    function emitDuelState() {
      if (!duelMode) return;
      emitGameEvent('cm:duel', duelPublicState());
    }

    // Büyünün geçerli hedef kareleri (oyuncuya gösterilir)
    function duelTargets(spell, color) {
      const out = [];
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const p = boardState[r][c];
          if (spell === 'freeze' && p && p.color !== color && p.type !== 'king') out.push({ r, c });
          else if (spell === 'shield' && p && p.color === color && p.type !== 'king') out.push({ r, c });
          else if (spell === 'revive' && !p && r === (color === 'w' ? 6 : 1)) out.push({ r, c });
        }
      }
      return out;
    }

    function duelCanCast(spell, color = currentTurn) {
      const def = DUEL_SPELLS[spell];
      if (!duelMode || !def || !gameActive || gameOver || isAnimatingMove) return false;
      if (color !== currentTurn || duelState.cast) return false;
      if (duelState.mana[color] < def.cost) return false;
      if (spell === 'revive' && duelPawnCount(color) >= 8) return false;
      return duelTargets(spell, color).length > 0;
    }

    function duelCast(spell, r, c, color = currentTurn) {
      if (!duelCanCast(spell, color)) return false;
      if (!duelTargets(spell, color).some((t) => t.r === r && t.c === c)) return false;
      const def = DUEL_SPELLS[spell];
      duelState.mana[color] -= def.cost;
      duelState.cast = true;
      duelState.targeting = null;
      if (spell === 'freeze') duelState.frozen = { piece: boardState[r][c], by: color };
      else if (spell === 'shield') duelState.shield = { piece: boardState[r][c], by: color };
      else if (spell === 'revive') {
        const inst = instantiatePiece('pawn', color, r, c);
        inst.hasMoved = false;
        boardState[r][c] = inst;
        duelReviveFx(inst);
        renderer.shadowMap.needsUpdate = true;
      }
      selectedSquare = null;
      validMoves = [];
      clearSquareHighlights();
      duelSpellBurst(spell, r, c);
      lastSpellCast = { s: spell, r, c, color };
      emitGameEvent('cm:spell', { spell, name: def.name, color, r, c });
      updateTurnUI();
      emitDuelState();
      return true;
    }

    // Hamle bittiğinde (currentTurn rakibe geçtikten sonra) çağrılır
    function duelAfterMove(moverColor, didCapture) {
      if (!duelMode) return;
      duelState.mana[moverColor] = Math.min(DUEL_MANA_MAX, duelState.mana[moverColor] + 1 + (didCapture ? 1 : 0));
      if (duelState.frozen && (duelState.frozen.by !== moverColor || !findPieceSquare(duelState.frozen.piece))) duelState.frozen = null;
      if (duelState.shield && (duelState.shield.by !== moverColor || !findPieceSquare(duelState.shield.piece))) duelState.shield = null;
      duelState.cast = false;
      duelState.targeting = null;
      // Büyü sıradaki oyuncuyu hamlesiz bırakıyorsa bozulur
      if ((duelState.frozen || duelState.shield) && getAllLegalMoves(currentTurn).length === 0) {
        duelBypass = true;
        const free = getAllLegalMoves(currentTurn).length;
        duelBypass = false;
        if (free > 0) {
          duelState.frozen = null;
          duelState.shield = null;
          emitGameEvent('cm:spell-broken', { color: currentTurn });
        }
      }
      emitDuelState();
    }

    function duelSnapshot() {
      if (!duelMode) return null;
      const sq = (e) => {
        if (!e) return null;
        const s = findPieceSquare(e.piece);
        return s ? { r: s.r, c: s.c, by: e.by } : null;
      };
      return { mana: { ...duelState.mana }, cast: duelState.cast, frozen: sq(duelState.frozen), shield: sq(duelState.shield) };
    }
    // Online düello: bu turda atılan büyü hamleyle birlikte rakibe gönderilir
    let lastSpellCast = null;
    function duelRestore(snap) {
      lastSpellCast = null;
      if (!duelMode) return;
      duelState = freshDuelState();
      if (!snap) return;
      duelState.mana = { ...snap.mana };
      duelState.cast = Boolean(snap.cast);
      if (snap.frozen && boardState[snap.frozen.r][snap.frozen.c]) duelState.frozen = { piece: boardState[snap.frozen.r][snap.frozen.c], by: snap.frozen.by };
      if (snap.shield && boardState[snap.shield.r][snap.shield.c]) duelState.shield = { piece: boardState[snap.shield.r][snap.shield.c], by: snap.shield.by };
    }

    // Bot için: sıradaki tarafın donmuş taşları ve alamayacağı kalkanlı taşlar
    function duelRestrictionsFor(color) {
      if (!duelMode) return { frozen: [], shielded: [] };
      const frozen = [];
      const shielded = [];
      if (duelState.frozen && duelState.frozen.by !== color) {
        const s = findPieceSquare(duelState.frozen.piece);
        if (s) frozen.push(s);
      }
      if (duelState.shield && duelState.shield.by !== color) {
        const s = findPieceSquare(duelState.shield.piece);
        if (s) shielded.push(s);
      }
      return { frozen, shielded };
    }

    // ---- Bot büyüleri ----
    function attackersOf(r, c, byColor) {
      const out = [];
      for (let rr = 0; rr < 8; rr++) {
        for (let cc = 0; cc < 8; cc++) {
          const p = boardState[rr][cc];
          if (!p || p.color !== byColor) continue;
          if (getPseudoMovesForPiece(rr, cc, boardState).some((m) => m.r === r && m.c === c && m.capture)) {
            out.push({ r: rr, c: cc, piece: p });
          }
        }
      }
      return out;
    }
    function isDefended(r, c, ownColor) {
      // kareye geçici olarak rakip piyon koyup kendi taşlarının oraya "alabildiğine" bakılır
      const saved = boardState[r][c];
      boardState[r][c] = { type: 'pawn', color: ownColor === 'w' ? 'b' : 'w' };
      const d = attackersOf(r, c, ownColor).length > 0;
      boardState[r][c] = saved;
      return d;
    }
    // Taşın tehlikede olma değeri: savunmasızsa tamamı, savunuluyorsa daha ucuz saldırgana karşı fark
    function threatOn(r, c) {
      const p = boardState[r][c];
      if (!p || p.type === 'king') return { value: 0, attackers: [] };
      const enemy = p.color === 'w' ? 'b' : 'w';
      const attackers = attackersOf(r, c, enemy);
      if (!attackers.length) return { value: 0, attackers };
      const v = PIECE_VALUES[p.type];
      const cheapest = Math.min(...attackers.map((a) => PIECE_VALUES[a.piece.type]));
      const value = isDefended(r, c, p.color) ? Math.max(0, v - cheapest) : v;
      return { value, attackers };
    }

    // Bot, hamlesini bildikten sonra büyüsünü seçer: hamle sonrası konuma bakar
    function duelBotPlan(color, mv) {
      if (!duelMode || duelState.cast) return null;
      const mana = duelState.mana[color];
      const enemy = color === 'w' ? 'b' : 'w';
      if (botLevel <= 2 && Math.random() < 0.5) return null;
      const piece = mv ? boardState[mv.fromR][mv.fromC] : null;
      const target = mv ? boardState[mv.toR][mv.toC] : null;
      if (mv && piece) {
        boardState[mv.toR][mv.toC] = piece;
        boardState[mv.fromR][mv.fromC] = null;
      }
      let best = null;
      const consider = (spell, sq, value) => {
        if (mana < DUEL_SPELLS[spell].cost || value < 250) return;
        if (!best || value > best.value) best = { spell, r: sq.r, c: sq.c, value };
      };
      try {
        for (let r = 0; r < 8; r++) {
          for (let c = 0; c < 8; c++) {
            const p = boardState[r][c];
            if (!p || p.type === 'king') continue;
            const t = threatOn(r, c);
            if (!t.value) continue;
            if (p.color === color) {
              // kendi taşımız tehlikede: kalkan ya da tek saldırganı dondur
              consider('shield', { r, c }, t.value);
              if (t.attackers.length === 1 && t.attackers[0].piece.type !== 'king') consider('freeze', t.attackers[0], t.value - 10);
            } else if (p.color === enemy) {
              // rakip taşı tehlikede: kaçamasın diye dondur
              consider('freeze', { r, c }, t.value - 40);
            }
          }
        }
      } finally {
        if (mv && piece) {
          boardState[mv.fromR][mv.fromC] = piece;
          boardState[mv.toR][mv.toC] = target;
        }
      }
      if (!best) return null;
      // hamle sonrası konumda bulundu: kare hamle öncesine çevrilir (oynayacak taşın kendisiyse eski karesi)
      if (mv && best.r === mv.toR && best.c === mv.toC && piece && piece.color === color) {
        best = { ...best, r: mv.fromR, c: mv.fromC };
      } else if (mv && best.r === mv.toR && best.c === mv.toC) {
        return null;
      }
      return best;
    }
    function duelBotPreRevive(color) {
      if (!duelMode || duelState.cast) return false;
      if (duelState.mana[color] < 6 || duelPawnCount(color) >= 8) return false;
      const targets = duelTargets('revive', color);
      if (!targets.length) return false;
      // merkeze yakın sütunlar önce
      targets.sort((a, b) => Math.abs(3.5 - a.c) - Math.abs(3.5 - b.c));
      const t = targets[0];
      return duelCast('revive', t.r, t.c, color);
    }

    // ---- Büyü görselleri ----
    const duelFxGroup = new THREE.Group();
    scene.add(duelFxGroup);
    const iceMat = new THREE.MeshBasicMaterial({ color: 0x8fd8ff, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide });
    const iceRingMat = new THREE.MeshBasicMaterial({ color: 0x9be7ff, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide });
    const shieldMat = new THREE.MeshBasicMaterial({ color: 0xffd36b, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide });
    const shieldRingMat = new THREE.MeshBasicMaterial({ color: 0xffc94a, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide });
    const targetMat = new THREE.MeshBasicMaterial({ color: 0xb48cff, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide });
    const ringGeoDuel = new THREE.RingGeometry(0.125, 0.16, 36);
    ringGeoDuel.rotateX(-Math.PI / 2);
    const iceGeo = new THREE.CylinderGeometry(0.13, 0.15, 0.42, 6, 1, true);
    const domeGeo = new THREE.SphereGeometry(0.17, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2);
    const iceFx = new THREE.Group();
    {
      const cyl = new THREE.Mesh(iceGeo, iceMat);
      cyl.position.y = 0.21;
      iceFx.add(cyl);
      iceFx.add(new THREE.Mesh(ringGeoDuel, iceRingMat));
    }
    const shieldFx = new THREE.Group();
    {
      const dome = new THREE.Mesh(domeGeo, shieldMat);
      dome.scale.set(1, 2.2, 1);
      shieldFx.add(dome);
      shieldFx.add(new THREE.Mesh(ringGeoDuel, shieldRingMat));
    }
    // Işıklar hep sahnede kalır (yalnızca parlaklık değişir), böylece ışık sayısı değişip gölgelendiriciler yeniden derlenmez
    const iceLight = new THREE.PointLight(0x7fd0ff, 0, 0.9, 2);
    const shieldLight = new THREE.PointLight(0xffc860, 0, 0.9, 2);
    const burstLight = new THREE.PointLight(0xffffff, 0, 1.6, 2);
    scene.add(iceLight, shieldLight, burstLight);
    iceFx.visible = false;
    shieldFx.visible = false;
    duelFxGroup.add(iceFx);
    duelFxGroup.add(shieldFx);
    const duelTargetGroup = new THREE.Group();
    duelFxGroup.add(duelTargetGroup);
    const duelBursts = [];

    function placeFxOn(fx, light, entry, power) {
      const p = entry && entry.piece;
      if (!duelMode || !p || !p.mesh || !findPieceSquare(p)) {
        fx.visible = false;
        light.intensity = 0;
        return;
      }
      fx.visible = true;
      fx.position.set(p.mesh.position.x, BOARD_SURFACE_Y + 0.012, p.mesh.position.z);
      light.position.set(p.mesh.position.x, BOARD_SURFACE_Y + 0.3, p.mesh.position.z);
      light.intensity = power;
    }
    function showDuelTargets(spell) {
      duelTargetGroup.clear();
      if (!spell) return;
      for (const t of duelTargets(spell, currentTurn)) {
        const m = new THREE.Mesh(ringGeoDuel, targetMat);
        const p = boardToWorld(t.r, t.c);
        m.position.set(p.x, BOARD_SURFACE_Y + 0.014, p.z);
        duelTargetGroup.add(m);
      }
    }
    function duelSpellBurst(spell, r, c) {
      const color = spell === 'freeze' ? 0x8fd8ff : spell === 'shield' ? 0xffc94a : 0xb48cff;
      const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide });
      const m = new THREE.Mesh(ringGeoDuel, mat);
      const p = boardToWorld(r, c);
      m.position.set(p.x, BOARD_SURFACE_Y + 0.016, p.z);
      duelFxGroup.add(m);
      burstLight.color.setHex(color);
      burstLight.position.set(p.x, BOARD_SURFACE_Y + 0.35, p.z);
      duelBursts.push({ mesh: m, t: 0 });
    }
    function duelReviveFx(inst) {
      if (!inst || !inst.mesh) return;
      const target = inst.mesh.position.y;
      inst.mesh.position.y = target - 0.3;
      let tt = 0;
      activeMoveTweens.push((dt) => {
        tt = Math.min(1, tt + dt / 0.7);
        const e = 1 - Math.pow(1 - tt, 3);
        inst.mesh.position.y = target - 0.3 * (1 - e);
        return tt >= 1;
      });
    }
    function updateDuelFx(dt) {
      placeFxOn(iceFx, iceLight, duelState.frozen, 0.9);
      placeFxOn(shieldFx, shieldLight, duelState.shield, 0.8);
      if (iceFx.visible) iceFx.rotation.y += dt * 0.6;
      if (shieldFx.visible) shieldFx.children[0].material.opacity = 0.16 + 0.08 * Math.sin(elapsedTotal * 3);
      if (duelTargetGroup.children.length) targetMat.opacity = 0.55 + 0.35 * Math.sin(elapsedTotal * 5);
      for (let i = duelBursts.length - 1; i >= 0; i--) {
        const b = duelBursts[i];
        b.t += dt;
        const u = Math.min(1, b.t / 0.8);
        b.mesh.scale.setScalar(1 + u * 2.5);
        b.mesh.material.opacity = 0.9 * (1 - u);
        burstLight.intensity = 3 * (1 - u);
        if (u >= 1) {
          duelFxGroup.remove(b.mesh);
          b.mesh.material.dispose();
          duelBursts.splice(i, 1);
        }
      }
    }

    // =========================================================================
    // Square Highlights
    // =========================================================================
    function clearSquareHighlights() {
      while (squareHighlightsGroup.children.length > 0) {
        squareHighlightsGroup.remove(squareHighlightsGroup.children[0]);
      }
    }

    function showSquareHighlights(r, c, moves) {
      clearSquareHighlights();
      const selGeo = new THREE.RingGeometry(0.115, 0.155, 32);
      selGeo.rotateX(-Math.PI / 2);
      const selMat = new THREE.MeshBasicMaterial({ color: 0xf5d76e, side: THREE.DoubleSide });
      const selMesh = new THREE.Mesh(selGeo, selMat);
      const selPos = boardToWorld(r, c);
      selMesh.position.set(selPos.x, BOARD_SURFACE_Y + 0.01, selPos.z);
      squareHighlightsGroup.add(selMesh);

      for (const m of moves) {
        if (m.castle && variant === 'chess960' && typeof m.rookFromC === 'number' && m.rookFromC !== m.c) {
          // Chess960: rok için kaleye de tıklanabilir
          const rp = boardToWorld(m.r, m.rookFromC);
          const rg = new THREE.RingGeometry(0.12, 0.16, 32);
          rg.rotateX(-Math.PI / 2);
          const rm = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ color: 0x8fd16a, side: THREE.DoubleSide }));
          rm.position.set(rp.x, BOARD_SURFACE_Y + 0.012, rp.z);
          squareHighlightsGroup.add(rm);
        }
        const pos = boardToWorld(m.r, m.c);
        if (m.capture) {
          const capGeo = new THREE.RingGeometry(0.12, 0.16, 32);
          capGeo.rotateX(-Math.PI / 2);
          const capMat = new THREE.MeshBasicMaterial({ color: 0xe63946, side: THREE.DoubleSide });
          const capMesh = new THREE.Mesh(capGeo, capMat);
          capMesh.position.set(pos.x, BOARD_SURFACE_Y + 0.012, pos.z);
          squareHighlightsGroup.add(capMesh);
        } else {
          const dotGeo = new THREE.CircleGeometry(0.06, 24);
          dotGeo.rotateX(-Math.PI / 2);
          const dotMat = new THREE.MeshBasicMaterial({
            color: 0x4ea8de,
            transparent: true,
            opacity: 0.85,
            side: THREE.DoubleSide
          });
          const dotMesh = new THREE.Mesh(dotGeo, dotMat);
          dotMesh.position.set(pos.x, BOARD_SURFACE_Y + 0.01, pos.z);
          squareHighlightsGroup.add(dotMesh);
        }
      }
    }

    // =========================================================================
    // Son hamle vurgusu ve tahta koordinatları (a–h / 1–8)
    // =========================================================================
    const lastMoveGroup = new THREE.Group();
    scene.add(lastMoveGroup);
    const lastMoveGeo = new THREE.PlaneGeometry(BOARD_SQ_SIZE * 0.97, BOARD_SQ_SIZE * 0.97);
    lastMoveGeo.rotateX(-Math.PI / 2);
    const lastMoveMat = new THREE.MeshBasicMaterial({
      color: 0xf2c14e,
      transparent: true,
      opacity: 0.32,
      depthWrite: false
    });
    function clearAnnotationsSafe() {
      try {
        clearAnnotations();
      } catch (e) {
        // açılışta henüz tanımlı değil
      }
    }
    function setLastMoveHighlight(mv) {
      try {
        lastMoveGroup.clear();
        if (!mv) {
          clearAnnotationsSafe();
          return;
        }
        for (const [r, c] of [[mv.fromR, mv.fromC], [mv.toR, mv.toC]]) {
          const m = new THREE.Mesh(lastMoveGeo, lastMoveMat);
          const p = boardToWorld(r, c);
          m.position.set(p.x, BOARD_SURFACE_Y + 0.004, p.z);
          m.renderOrder = 2;
          lastMoveGroup.add(m);
        }
      } catch (e) {
        // sahne henüz kurulmadıysa (açılış) yok say
      }
    }

    const coordGroup = new THREE.Group();
    scene.add(coordGroup);
    function makeCoordSprite(text) {
      const cv = document.createElement('canvas');
      cv.width = 64;
      cv.height = 64;
      const g = cv.getContext('2d');
      // Koyu madalyon zemin: rakam, altındaki şerit deseninden bağımsız okunur
      const bgGrad = g.createRadialGradient(28, 26, 4, 32, 32, 30);
      bgGrad.addColorStop(0, 'rgba(38,28,18,0.92)');
      bgGrad.addColorStop(1, 'rgba(10,8,6,0.88)');
      g.fillStyle = bgGrad;
      g.beginPath();
      g.arc(32, 32, 27, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = 'rgba(232,195,90,0.9)';
      g.lineWidth = 3;
      g.stroke();
      g.font = 'bold 36px Georgia, serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.shadowColor = 'rgba(0,0,0,0.9)';
      g.shadowBlur = 4;
      g.fillStyle = '#f5d76e';
      g.fillText(text, 32, 34);
      const tex = new THREE.CanvasTexture(cv);
      tex.colorSpace = THREE.SRGBColorSpace;
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
      sp.scale.set(0.1, 0.1, 0.1);
      return sp;
    }
    (function buildCoords() {
      const edge = 4.0 * BOARD_SQ_SIZE + 0.13;
      const y = BOARD_SURFACE_Y + 0.03;
      for (let i = 0; i < 8; i++) {
        const file = 'abcdefgh'[i];
        for (const zs of [-1, 1]) {
          const sp = makeCoordSprite(file);
          sp.position.set((i - 3.5) * BOARD_SQ_SIZE, y, zs * edge);
          coordGroup.add(sp);
        }
        const rank = String(8 - i);
        for (const xs of [-1, 1]) {
          const sp = makeCoordSprite(rank);
          sp.position.set(xs * edge, y, (i - 3.5) * BOARD_SQ_SIZE);
          coordGroup.add(sp);
        }
      }
    })();

    // =========================================================================
    // Stone Shatter Debris Physics (Shared VBO to avoid mid-attack GPU buffer allocation)
    // =========================================================================
    const sharedShardGeo = new THREE.DodecahedronGeometry(1, 0);

    function spawnStoneShatter(worldPos, color) {
      const mat = color === 'w' ? whitePieceMat : blackPieceMat;
      for (let i = 0; i < 32; i++) {
        const sz = 0.024 + Math.random() * 0.048;
        const frag = new THREE.Mesh(sharedShardGeo, mat);
        frag.scale.setScalar(sz);
        frag.position.set(
          worldPos.x + (Math.random() - 0.5) * 0.16,
          worldPos.y + 0.10 + Math.random() * 0.28,
          worldPos.z + (Math.random() - 0.5) * 0.16
        );
        frag.castShadow = true;
        scene.add(frag);
        shatterDebris.push({
          mesh: frag,
          baseScale: sz,
          vel: new THREE.Vector3(
            (Math.random() - 0.5) * 2.2,
            1.2 + Math.random() * 2.0,
            (Math.random() - 0.5) * 2.2
          ),
          rotVel: new THREE.Vector3(
            Math.random() * 9,
            Math.random() * 9,
            Math.random() * 9
          ),
          life: 2.2
        });
      }
      impactFlashLight.position.set(worldPos.x, worldPos.y + 0.4, worldPos.z);
      impactFlashLight.intensity = 7.5;
    }

    // =========================================================================
    // Concrete 3D Piece Dimensions & Anti-Clipping Collision Constants
    // =========================================================================
    const PIECE_HEIGHTS = {
      pawn: 0.36,
      rook: 0.46,
      knight: 0.50,
      bishop: 0.51,
      queen: 0.55,
      king: 0.59
    };
    const MIN_PIECE_SEP = 0.318; // Stone pedestal diameter is ~0.29m; 0.318m enforces a solid concrete gap
    const MELEE_STANDOFF = 0.36; // Optimal melee standoff (1.06 squares) so sword blades visibly bridge the gap and cleave into defender before burst

    // =========================================================================
    // Smooth Attack Camera & Move Execution Choreography
    // =========================================================================
    function executeChessMove(fromR, fromC, toR, toC, options = {}) {
      const piece = boardState[fromR]?.[fromC];
      if (!piece || isAnimatingMove || gameOver) return false;
      if (piece.color !== currentTurn) return false;

      let targetOnDest = boardState[toR]?.[toC];
      // Varyant kuralları: hamle tek hamle üreticisinden doğrulanır; Chess960 rokunda şah kendi kalesinin
      // karesine gidebilir, bu yüzden "dost taşa gitme" kontrolü rok için atlanır.
      let vCastle = null;
      if (variantRules()) {
        const list = variantLegalFor(fromR, fromC).filter((m) => m.r === toR && m.c === toC);
        let lm = null;
        if (options.castle) lm = list.find((m) => m.castle) || null;
        else if (options.castle === false) lm = list.find((m) => !m.castle) || null;
        else lm = list.find((m) => !m.castle) || list[0] || null;
        if (!lm) return false;
        if (lm.castle) {
          vCastle = lm;
          targetOnDest = null;
        }
      }
      // Strictly forbid friendly fire (a piece can never move onto or attack a piece of the same color)
      if (!vCastle && targetOnDest && targetOnDest.color === piece.color) {
        return false;
      }

      if (!options.fromRemote && !variantRules()) {
        const legalForPiece = getLegalMovesForPiece(fromR, fromC);
        if (!legalForPiece.some((m) => m.r === toR && m.c === toC)) {
          return false;
        }
      }

      // Bulmaca: oyuncunun hamlesi çözümle aynı olmalı (ya da doğrudan mat etmeli)
      if (puzzle && !options.puzzleAuto) {
        if (puzzle.done || piece.color !== playerColor || !puzzleAsks()) return false;
        const want = puzzle.moves[puzzle.idx];
        const promoLetter = { queen: 'q', rook: 'r', bishop: 'b', knight: 'n' };
        const isPromo = piece.type === 'pawn' && (toR === 0 || toR === 7);
        const uci = sqUci(fromR, fromC) + sqUci(toR, toC) + (isPromo ? promoLetter[options.promotion] || 'q' : '');
        // alts: son hamlede kabul edilen, çözüme denk öteki hamleler (Kırık Cam)
        let ok = uci === want || (puzzle.idx === puzzle.moves.length - 1 && puzzle.alts.includes(uci));
        if (!ok) {
          try {
            ok = moveToSAN(boardCells(), currentTurn, fromR, fromC, toR, toC, enPassantTarget, isPromo ? options.promotion || 'queen' : null).endsWith('#');
          } catch (e) {}
        }
        if (!ok) {
          emitGameEvent('cm:puzzle-wrong', { uci, idx: puzzle.idx });
          clearSquareHighlights();
          selectedSquare = null;
          validMoves = [];
          return false;
        }
      }

      if (preMoveHighlightTask) {
        preMoveHighlightTask = null;
      }

      const isPromotionMove = piece.type === 'pawn' && (toR === 0 || toR === 7);
      const promotionType = isPromotionMove
        ? ['queen', 'rook', 'bishop', 'knight'].includes(options.promotion) ? options.promotion : 'queen'
        : null;
      const isEnPassant =
        piece.type === 'pawn' && fromC !== toC && !targetOnDest && enPassantTarget &&
        enPassantTarget.r === toR && enPassantTarget.c === toC;
      pendingPromotion = null;

      let sanBase = '';
      try {
        sanBase = moveToSAN(boardCells(), currentTurn, fromR, fromC, toR, toC, enPassantTarget, promotionType, vopts(variantRules() ? { castleMove: Boolean(vCastle) } : undefined)).replace(/[+#]$/, '');
      } catch (e) {}

      // Save board state snapshot (including pre-move scriptCursor & scriptDeviated) so Left Arrow / [ can step backward & re-record
      moveHistory.push({
        snapshot: captureBoardSnapshot(),
        move: {
          color: piece.color,
          pieceType: piece.type,
          fromR,
          fromC,
          toR,
          toC,
          capture: Boolean(targetOnDest) || Boolean(isEnPassant),
          promotion: promotionType,
          enPassant: Boolean(isEnPassant),
          castle: vCastle ? vCastle.castle : null
        }
      });

      // Geçerken alma: alınan piyon, saldırı animasyonu normal çalışsın diye hedef kareye kayar
      if (isEnPassant) {
        const victim = boardState[fromR][toC];
        if (victim && victim.type === 'pawn' && victim.color !== piece.color) {
          boardState[fromR][toC] = null;
          boardState[toR][toC] = victim;
          victim.r = toR;
          victim.c = toC;
          if (victim.mesh) {
            const from3 = victim.mesh.position.clone();
            const to3 = boardToWorld(toR, toC);
            let tt = 0;
            activeMoveTweens.push((dt) => {
              tt = Math.min(1, tt + dt / 0.22);
              const e = tt * tt * (3 - 2 * tt);
              victim.mesh.position.set(from3.x + (to3.x - from3.x) * e, BOARD_SURFACE_Y + Math.sin(tt * Math.PI) * 0.04, from3.z + (to3.z - from3.z) * e);
              return tt >= 1;
            });
          }
          targetOnDest = victim;
        }
      }

      // Advance scriptCursor if executing a scripted move or a manual move matching the script;
      // otherwise mark scriptDeviated = true and exit scriptedGameActive so the user takes over cleanly
      if (options.fromScript) {
        scriptCursor = Math.min(scriptMoves.length, scriptCursor + 1);
      } else if (!scriptDeviated && scriptCursor < scriptMoves.length) {
        const expected = scriptMoves[scriptCursor];
        if (
          expected &&
          expected.fromR === fromR &&
          expected.fromC === fromC &&
          expected.toR === toR &&
          expected.toC === toC
        ) {
          scriptCursor = Math.min(scriptMoves.length, scriptCursor + 1);
        } else {
          scriptDeviated = true;
          scriptedGameActive = false;
        }
      } else if (scriptMoves.length > 0) {
        scriptDeviated = true;
        scriptedGameActive = false;
      }
      if (typeof updateScriptBarUI === 'function') updateScriptBarUI();

      clearHintArrow();
      const captured = targetOnDest;
      const didCapture = Boolean(captured);
      const isCapture = didCapture && cinematicCaptures && variant !== 'atomic' && variant !== 'fog';
      isAnimatingMove = true;
      captureCam = isCapture;
      activeCamTransition = null;
      clearSquareHighlights();
      selectedSquare = null;
      validMoves = [];

      // Broadcast to multiplayer room (cloud API + static BroadcastChannel/localStorage fallback)
      if (gameMode === 'multi' && roomCode && !options.fromRemote) {
        sendMultiplayerMove({
          playerToken,
          color: piece.color,
          from: { r: fromR, c: fromC },
          to: { r: toR, c: toC },
          promotion: 'queen'
        });
      }

      const startPos = boardToWorld(fromR, fromC);
      const endPos = boardToWorld(toR, toC);
      const dx = endPos.x - startPos.x;
      const dz = endPos.z - startPos.z;
      const dist = Math.hypot(dx, dz) || 1;
      const dirX = dx / dist;
      const dirZ = dz / dist;
      const moveHeading = Math.atan2(dx, dz);
      piece.mesh.rotation.y = moveHeading;
      playPieceClip(piece, 'Move', true, 0.10);

      // Detect Castling (King moves 2 files horizontally: e1->g1/c1 or e8->g8/c8) and animate the Rook simultaneously
      const isCastling = vCastle ? true : !variantRules() && piece.type === 'king' && fromR === toR && Math.abs(toC - fromC) === 2;
      const castleRookFromC = vCastle ? vCastle.rookFromC : isCastling ? (toC > fromC ? 7 : 0) : -1;
      const castleRookToC = vCastle ? vCastle.rookToC : isCastling ? (toC > fromC ? 5 : 3) : -1;
      const castleRook = isCastling ? boardState[fromR][castleRookFromC] : null;
      const castleRookStartPos = castleRook ? boardToWorld(fromR, castleRookFromC) : null;
      const castleRookEndPos = castleRook ? boardToWorld(fromR, castleRookToC) : null;
      if (castleRook && castleRook.mesh) {
        const rDx = castleRookEndPos.x - castleRookStartPos.x;
        const rDz = castleRookEndPos.z - castleRookStartPos.z;
        castleRook.mesh.rotation.y = Math.atan2(rDx, rDz);
        playPieceClip(castleRook, 'Move', true, 0.10);
      }

      // Defending enemy statue turns to face the incoming attacker shield-to-shield
      if (isCapture && captured && captured.mesh) {
        captured.mesh.rotation.y = Math.atan2(-dx, -dz);
      }

      // Full Concrete Standoff Distance for Melee Strike (0.36m for multi-square captures, scaled to 0.76*dist for 1-square captures so attacker always steps forward)
      const stopOffset = isCapture ? Math.min(MELEE_STANDOFF, dist * 0.76) : 0;
      const strikePos = new THREE.Vector3(
        endPos.x - dirX * stopOffset,
        BOARD_SURFACE_Y,
        endPos.z - dirZ * stopOffset
      );

      // Collect all bystander pieces (both friendly and enemy) on the board for concrete collision avoidance
      const bystanders = [];
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const other = boardState[r][c];
          if (other && other !== piece && other !== captured && other.mesh) {
            bystanders.push({
              piece: other,
              homePos: boardToWorld(r, c),
              height: PIECE_HEIGHTS[other.type] || 0.45
            });
          }
        }
      }

      // Pre-analyze Knight path vs bystanders so Knights cleanly skirt single blockers or vault high over walls
      const segDx = (isCapture ? strikePos.x : endPos.x) - startPos.x;
      const segDz = (isCapture ? strikePos.z : endPos.z) - startPos.z;
      const segLen = Math.hypot(segDx, segDz) || 0.001;
      const segUx = segDx / segLen;
      const segUz = segDz / segLen;
      const segPerpX = -segUz;
      const segPerpZ = segUx;

      let knightLateralSign = 0;
      let knightVaultPeak = 0;
      if (piece.type === 'knight') {
        let blockedPosSide = false;
        let blockedNegSide = false;
        let maxBlockerHeight = 0;
        for (const b of bystanders) {
          const relX = b.homePos.x - startPos.x;
          const relZ = b.homePos.z - startPos.z;
          const proj = relX * segUx + relZ * segUz;
          if (proj > 0.04 && proj < segLen - 0.04) {
            const signedPerp = relX * segPerpX + relZ * segPerpZ;
            if (Math.abs(signedPerp) < MIN_PIECE_SEP) {
              if (signedPerp >= 0) blockedPosSide = true;
              if (signedPerp <= 0) blockedNegSide = true;
              if (b.height > maxBlockerHeight) maxBlockerHeight = b.height;
            }
          }
        }
        if (blockedPosSide && !blockedNegSide) {
          knightLateralSign = -1; // Skirt cleanly around the open -perp channel
        } else if (blockedNegSide && !blockedPosSide) {
          knightLateralSign = 1;  // Skirt cleanly around the open +perp channel
        } else if (blockedPosSide && blockedNegSide) {
          // Solid wall of pieces across both L-channels: vault high above the tallest blocker's crown/helmet
          knightVaultPeak = maxBlockerHeight + 0.09;
        }
      }

      function resetBystandersToHome() {
        for (const b of bystanders) {
          b.piece.mesh.position.copy(b.homePos);
        }
      }

      // Concrete 3D Trajectory Solver: enforces zero mesh intersection against all friendly & enemy bystanders
      const isDiagonalSlide =
        Math.abs(toR - fromR) === Math.abs(toC - fromC) &&
        Math.abs(toR - fromR) >= 1 &&
        piece.type !== 'knight';

      function applyConcreteTrajectory(u, fromVec, toVec) {
        const ease = isCapture ? (0.28 * u + 0.72 * easeInOutCubic(u)) : easeInOutCubic(u);
        let bx = fromVec.x + (toVec.x - fromVec.x) * ease;
        let bz = fromVec.z + (toVec.z - fromVec.z) * ease;
        let by = BOARD_SURFACE_Y;

        const archSin = Math.sin(u * Math.PI);

        if (piece.type === 'knight') {
          if (knightLateralSign !== 0) {
            // Curve horizontally through the open L-corridor
            bx += segPerpX * knightLateralSign * 0.165 * archSin;
            bz += segPerpZ * knightLateralSign * 0.165 * archSin;
            by = BOARD_SURFACE_Y + archSin * 0.06;
          } else if (knightVaultPeak > 0) {
            // Broad, high stone-steed vault that clears the full height of blocking pieces
            by = BOARD_SURFACE_Y + Math.pow(archSin, 0.65) * knightVaultPeak;
          } else {
            by = BOARD_SURFACE_Y + archSin * 0.06;
          }
        }

        // Check every bystander (friendly or enemy) for concrete 3D non-penetration
        const effectiveMinSep = isDiagonalSlide ? 0.262 : MIN_PIECE_SEP;
        for (const b of bystanders) {
          const hx = b.homePos.x;
          const hz = b.homePos.z;
          const dHomeX = bx - hx;
          const dHomeZ = bz - hz;
          const dHome = Math.hypot(dHomeX, dHomeZ);

          // If the moving piece is already vertically above this bystander's top + 2.5cm margin, no horizontal push needed
          if (by >= BOARD_SURFACE_Y + b.height + 0.025) {
            b.piece.mesh.position.copy(b.homePos);
            continue;
          }

          // When squeezing diagonally between adjacent pieces, bystanders subtly yield outward within their square
          if (dHome < 0.36 && dHome > 0.001 && knightVaultPeak === 0) {
            const yieldProx = Math.max(0, (0.36 - dHome) / 0.36) * archSin;
            const yieldDist = Math.min(0.068, yieldProx * 0.082);
            b.piece.mesh.position.set(
              hx - (dHomeX / dHome) * yieldDist,
              BOARD_SURFACE_Y,
              hz - (dHomeZ / dHome) * yieldDist
            );
          } else {
            b.piece.mesh.position.copy(b.homePos);
          }

          // Hard concrete cylinder separation against bystander's instantaneous position
          const curBx = b.piece.mesh.position.x;
          const curBz = b.piece.mesh.position.z;
          const sepX = bx - curBx;
          const sepZ = bz - curBz;
          const sepDist = Math.hypot(sepX, sepZ);

          if (sepDist < effectiveMinSep) {
            if (piece.type === 'knight' && knightVaultPeak > 0) {
              // Ensure Knight pedestal bottom clears the blocker's crown/helmet
              by = Math.max(by, BOARD_SURFACE_Y + b.height + 0.03);
            } else if (sepDist > 0.0001) {
              const push = effectiveMinSep - sepDist;
              bx += (sepX / sepDist) * push;
              bz += (sepZ / sepDist) * push;
            } else {
              bx += segPerpX * effectiveMinSep;
              bz += segPerpZ * effectiveMinSep;
            }
          }
        }

        piece.mesh.position.set(bx, by, bz);
      }

      // Save Player Camera State for Smooth Eased Entry & Return
      const savedCamPos = camera.position.clone();
      const savedTarget = orbitControls.target.clone();

      // Calculate Optimal Unobstructed 3/4 Duel Camera Angle
      const midPoint = new THREE.Vector3(
        (strikePos.x + endPos.x) * 0.5,
        BOARD_SURFACE_Y + 0.32,
        (strikePos.z + endPos.z) * 0.5
      );

      // Score both perpendicular sides for foreground bystander occlusion across both mid and close camera poses
      const perpA = new THREE.Vector3(-dirZ, 0, dirX);
      const perpB = new THREE.Vector3(dirZ, 0, -dirX);
      const camFromMid = new THREE.Vector3().subVectors(savedCamPos, midPoint);
      const prefPerp = camFromMid.dot(perpA) >= 0 ? perpA : perpB;
      const altPerp = prefPerp === perpA ? perpB : perpA;

      function scoreDuelPerpOcclusion(perpVec) {
        let penalty = 0;
        const probes = [
          { perpMul: 1.24, dirMul: -0.34 },
          { perpMul: 0.92, dirMul: 0.14 }
        ];
        for (const pr of probes) {
          const camX = midPoint.x + perpVec.x * pr.perpMul + dirX * pr.dirMul;
          const camZ = midPoint.z + perpVec.z * pr.perpMul + dirZ * pr.dirMul;
          const rayX = midPoint.x - camX;
          const rayZ = midPoint.z - camZ;
          const rayLenSq = Math.max(0.0001, rayX * rayX + rayZ * rayZ);
          for (const b of bystanders) {
            const bPos = b.piece && b.piece.mesh ? b.piece.mesh.position : b.homePos;
            if (!bPos) continue;
            const px = bPos.x - camX;
            const pz = bPos.z - camZ;
            const t = (px * rayX + pz * rayZ) / rayLenSq;
            if (t > 0.10 && t < 0.98) {
              const cx = camX + rayX * t;
              const cz = camZ + rayZ * t;
              const distB = Math.hypot(bPos.x - cx, bPos.z - cz);
              if (distB < 0.44) {
                penalty += (0.44 - distB) * 12.0;
              }
            }
          }
        }
        return penalty;
      }

      const chosenPerp =
        scoreDuelPerpOcclusion(prefPerp) > scoreDuelPerpOcclusion(altPerp) + 0.25 ? altPerp : prefPerp;

      // Continuous Quadratic Bezier 3/4 orbit-and-dolly arc (savedCamPos -> duelCamMid -> duelCamClose)
      // so the attack camera glides in a single unbroken C-infinity sweep across approach + strike without ever stalling at tApproach
      const duelCamMid = new THREE.Vector3(
        midPoint.x + chosenPerp.x * 1.34 - dirX * 0.44,
        BOARD_SURFACE_Y + 0.96,
        midPoint.z + chosenPerp.z * 1.34 - dirZ * 0.44
      );
      const duelCamClose = new THREE.Vector3(
        midPoint.x + chosenPerp.x * 0.92 + dirX * 0.18,
        BOARD_SURFACE_Y + 0.74,
        midPoint.z + chosenPerp.z * 0.92 + dirZ * 0.18
      );
      const duelTargetStart = new THREE.Vector3(
        strikePos.x + dirX * 0.10,
        BOARD_SURFACE_Y + 0.34,
        strikePos.z + dirZ * 0.10
      );
      const duelTargetEnd = new THREE.Vector3(
        endPos.x - dirX * 0.05,
        BOARD_SURFACE_Y + 0.30,
        endPos.z - dirZ * 0.05
      );

      function evalQuadraticBezier(outVec, p0, p1, p2, t) {
        const inv = 1 - t;
        const c0 = inv * inv;
        const c1 = 2 * inv * t;
        const c2 = t * t;
        outVec.set(
          c0 * p0.x + c1 * p1.x + c2 * p2.x,
          c0 * p0.y + c1 * p1.y + c2 * p2.y,
          c0 * p0.z + c1 * p1.z + c2 * p2.z
        );
      }

      if (isCapture) {
        activeDuelSavedCam = {
          pos: savedCamPos.clone(),
          target: savedTarget.clone()
        };
        orbitControls.enabled = false;
        cameraTelemetry.lastAttackSamples = [];
        cameraTelemetry.attackCount += 1;
        cameraTelemetry.maxStepDelta = 0;
        cameraTelemetry.minCombatSeparation = Infinity;
      } else {
        cameraTelemetry.lastSpaceMoveSamples = [];
      }

      // Distance-scaled piece movement duration (slowed by ~12-18% + scaled per square so 4-5 space Bishop/Rook/Queen glides feel weighty and unhurried):
      // - 1 square move: 0.64s
      // - 4-5 square move: 1.10s - 1.29s
      const squaresMoved = Math.max(1, Math.hypot(toR - fromR, toC - fromC));
      const stdMoveDuration = Number((0.64 + Math.max(0, squaresMoved - 1) * 0.14).toFixed(3));
      const atkProfile = ATTACK_SYNC_PROFILES[piece.type] || ATTACK_SYNC_PROFILES.queen;
      const SWING_START_CLIP_TIME = atkProfile.swingStartClip;
      const CONTACT_CLIP_TIME = atkProfile.contactClip; // Weapon physically strikes defender, triggering flash & flinch
      const BLOW_CLIP_TIME = atkProfile.blowClip;       // After visible weapon impact, defender explodes into stone shards
      const tApproach = isCapture
        ? Number((0.66 + Math.max(0, squaresMoved - 1) * 0.125).toFixed(3))
        : stdMoveDuration;
      const tContact = isCapture ? (tApproach + CONTACT_CLIP_TIME / atkProfile.timeScale) : stdMoveDuration;
      const tImpact = isCapture ? (tApproach + BLOW_CLIP_TIME / atkProfile.timeScale) : stdMoveDuration;
      const tStrikeDone = isCapture ? (tImpact + 0.48) : stdMoveDuration;
      // Slower, distance-aware post-attack camera return (~1.30s - 1.60s instead of 0.64s)
      const camReturnDist = savedCamPos.distanceTo(duelCamClose);
      const returnDuration = isCapture ? Number((1.18 + Math.min(0.42, camReturnDist * 0.10)).toFixed(3)) : 0;
      const totalDuration = isCapture ? (tStrikeDone + returnDuration) : stdMoveDuration;

      if (!isCapture) {
        cameraTelemetry.lastSpaceMoveDuration = stdMoveDuration;
        cameraTelemetry.lastSquaresMoved = Number(squaresMoved.toFixed(3));
      } else {
        cameraTelemetry.lastCaptureTiming = {
          pieceType: piece.type,
          squaresMoved: Number(squaresMoved.toFixed(3)),
          tApproach: Number(tApproach.toFixed(3)),
          tContact: Number(tContact.toFixed(3)),
          tImpact: Number(tImpact.toFixed(3)),
          tStrikeDone: Number(tStrikeDone.toFixed(3)),
          returnDuration: Number(returnDuration.toFixed(3)),
          totalDuration: Number(totalDuration.toFixed(3))
        };
      }

      let elapsed = 0;
      let attackAnimStarted = false;
      let defenderFlinchTriggered = false;
      let shatterTriggered = false;
      let impactActualTime = tImpact;
      const postShatterPiecePos = strikePos.clone();
      const postStrikePiecePos = strikePos.clone();
      let prevCamPos = camera.position.clone();
      let prevPiecePos = piece.mesh.position.clone();

      function finishMove() {
        resetBystandersToHome();
        boardState[fromR][fromC] = null;
        if (isCastling && castleRook) boardState[fromR][castleRookFromC] = null;
        boardState[toR][toC] = piece;
        piece.r = toR;
        piece.c = toC;
        piece.hasMoved = true;

        if (isCastling && castleRook) {
          boardState[fromR][castleRookToC] = castleRook;
          castleRook.r = fromR;
          castleRook.c = castleRookToC;
          castleRook.hasMoved = true;
          if (castleRook.mesh) {
            castleRook.mesh.position.copy(castleRookEndPos);
            castleRook.mesh.rotation.y = castleRook.color === 'w' ? Math.PI : 0;
          }
          playPieceClip(castleRook, 'Idle', true, 0.18);
        }

        // Piyon terfisi (seçilen taşa)
        if (isPromotionMove) {
          scene.remove(piece.mesh);
          const promoted = instantiatePiece(promotionType || 'queen', piece.color, toR, toC);
          promoted.hasMoved = true;
          boardState[toR][toC] = promoted;
        } else {
          piece.mesh.position.copy(endPos);
          piece.mesh.rotation.y = piece.color === 'w' ? Math.PI : 0;
          playPieceClip(piece, 'Idle', true, 0.18);
        }

        if (didCapture && !isCapture) {
          if (piece.color === 'w') capturedByWhite += 1;
          else capturedByBlack += 1;
        }
        // Atomik: alan taş, alınan taş ve çevredeki piyon dışı taşlar patlar
        if (variant === 'atomic' && didCapture) atomicExplode(toR, toC, piece.color);
        if (isCapture) {
          if (piece.color === 'w') capturedByWhite += 1;
          else capturedByBlack += 1;
          activeDuelSavedCam = null;
          camera.position.copy(savedCamPos);
          orbitControls.target.copy(savedTarget);
          orbitControls.enabled = true;
          orbitControls.update();
        }

        currentTurn = currentTurn === 'w' ? 'b' : 'w';
        isAnimatingMove = false;
        halfmoveHistory.push(halfmoveClock);
        halfmoveClock = didCapture || piece.type === 'pawn' ? 0 : halfmoveClock + 1;
        enPassantTarget =
          piece.type === 'pawn' && Math.abs(toR - fromR) === 2 ? { r: (fromR + toR) / 2, c: fromC } : null;
        duelAfterMove(piece.color, didCapture);
        positionKeys.push(positionKey(boardCells(), currentTurn, enPassantTarget, vopts()));
        let sanFinal = sanBase;
        if (variantRules()) {
          const st = variantStatus();
          if (st.over && st.winner) sanFinal += '#';
          else if (st.inCheck) sanFinal += '+';
        } else if (isKingInCheck(currentTurn, boardState)) {
          sanFinal += getAllLegalMoves(currentTurn).length === 0 ? '#' : '+';
        }
        clearAnnotationsSafe();
        // Savaş Sisi: rakibin hamlesi sisin içindeyse son hamle izi gösterilmez
        if (variant === 'fog' && piece.color !== playerColor && !hotseatMode) setLastMoveHighlight(null);
        else setLastMoveHighlight({ fromR, fromC, toR, toC });
        updateVariantFx();
        emitGameEvent('cm:move', {
          san: sanFinal,
          color: piece.color,
          pieceType: piece.type,
          from: { r: fromR, c: fromC },
          to: { r: toR, c: toC },
          capture: didCapture,
          capturedType: captured ? captured.type : null,
          castle: isCastling,
          promotion: isPromotionMove,
          promotionType,
          enPassant: Boolean(isEnPassant),
          ply: moveHistory.length,
          spell: duelMode && lastSpellCast && lastSpellCast.color === piece.color ? { s: lastSpellCast.s, r: lastSpellCast.r, c: lastSpellCast.c } : null
        });
        lastSpellCast = null;
        updateTurnUI();
        if (puzzle) puzzleAfterMove();
        maybeScheduleAIMove();
        if (premove && currentTurn === playerColor && !hotseatMode) setTimeout(tryPremove, 60);
      }

      let quickShattered = false;
      function stepMove(dt) {
        elapsed += dt;

        if (!isCapture) {
          const u = Math.min(1, elapsed / totalDuration);
          applyConcreteTrajectory(u, startPos, endPos);
          if (didCapture && !quickShattered && u >= 0.55 && captured && captured.mesh) {
            quickShattered = true;
            const shatterOrigin = captured.mesh.position.clone();
            scene.remove(captured.mesh);
            spawnStoneShatter(shatterOrigin, captured.color);
          }
          if (isCastling && castleRook && castleRook.mesh) {
            const rEase = easeInOutCubic(u);
            castleRook.mesh.position.set(
              castleRookStartPos.x + (castleRookEndPos.x - castleRookStartPos.x) * rEase,
              BOARD_SURFACE_Y + Math.sin(u * Math.PI) * 0.05,
              castleRookStartPos.z + (castleRookEndPos.z - castleRookStartPos.z) * rEase
            );
          }
          const pDelta = piece.mesh.position.distanceTo(prevPiecePos);
          prevPiecePos.copy(piece.mesh.position);
          cameraTelemetry.lastSpaceMoveSamples.push({
            t: Number(elapsed.toFixed(3)),
            u: Number(u.toFixed(3)),
            piecePos: [
              Number(piece.mesh.position.x.toFixed(3)),
              Number(piece.mesh.position.y.toFixed(3)),
              Number(piece.mesh.position.z.toFixed(3))
            ],
            pieceStep: Number(pDelta.toFixed(4))
          });
          if (u >= 1) {
            finishMove();
            return true;
          }
          return false;
        }

        // Capture Sequence with Continuous C-infinity Quadratic Bezier Camera & Zero-Freeze Piece Choreography
        let phaseName = 'approach';
        if (elapsed <= tStrikeDone) {
          // Single unbroken C-infinity camera arc across both approach and strike (never stops at tApproach!)
          const uActive = Math.min(1, elapsed / tStrikeDone);
          const sActive = 0.38 * uActive + 0.62 * easeInOutCubic(uActive);
          evalQuadraticBezier(camera.position, savedCamPos, duelCamMid, duelCamClose, sActive);
          evalQuadraticBezier(orbitControls.target, savedTarget, duelTargetStart, duelTargetEnd, sActive);

          if (elapsed <= tApproach) {
            // Phase 1: Smooth Glide-In to Concrete Standoff Position
            phaseName = 'approach';
            const u = Math.min(1, elapsed / tApproach);
            applyConcreteTrajectory(u, startPos, strikePos);
          } else {
            // Phase 2: Rigged Attack (Continuous Stalk -> Physical Weapon Impact -> Shatter Burst -> Follow-Through Advance)
            phaseName = 'strike';
            if (!attackAnimStarted) {
              attackAnimStarted = true;
              playPieceClip(piece, 'Attack', false, 0.08);
            }

            // Keep any bystanders immediately adjacent to strikePos yielded slightly outward during the weapon swing
            for (const b of bystanders) {
              const dxB = strikePos.x - b.homePos.x;
              const dzB = strikePos.z - b.homePos.z;
              const dB = Math.hypot(dxB, dzB);
              if (dB < 0.42 && dB > 0.001) {
                const yieldDist = ((0.42 - dB) / 0.42) * 0.068;
                b.piece.mesh.position.set(
                  b.homePos.x - (dxB / dB) * yieldDist,
                  BOARD_SURFACE_Y,
                  b.homePos.z - (dzB / dB) * yieldDist
                );
              } else {
                b.piece.mesh.position.copy(b.homePos);
              }
            }

            const atkClipTime = (elapsed - tApproach) * atkProfile.timeScale;

            // Keep attacker continuously moving forward during wind-up stalk, downward strike, and post-shatter follow-through
            if (!shatterTriggered && captured && captured.mesh) {
              const stalkLead = 0.028;
              let lungeOffset = 0;
              if (atkClipTime < SWING_START_CLIP_TIME) {
                const windupProgress = Math.min(1, atkClipTime / Math.max(0.05, SWING_START_CLIP_TIME));
                lungeOffset = windupProgress * stalkLead;
              } else {
                const slashPhase = Math.min(
                  1,
                  (atkClipTime - SWING_START_CLIP_TIME) / Math.max(0.05, BLOW_CLIP_TIME - SWING_START_CLIP_TIME)
                );
                lungeOffset =
                  stalkLead + Math.sin(slashPhase * Math.PI * 0.85) * Math.max(0.018, atkProfile.maxLunge - stalkLead);
              }
              piece.mesh.position.set(
                strikePos.x + dirX * lungeOffset,
                BOARD_SURFACE_Y,
                strikePos.z + dirZ * lungeOffset
              );
              if (atkClipTime < CONTACT_CLIP_TIME) {
                captured.mesh.position.copy(endPos);
              } else {
                // Weapon makes physical impact on defender before defender bursts
                const shoveProgress = Math.min(
                  1,
                  (atkClipTime - CONTACT_CLIP_TIME) / Math.max(0.04, BLOW_CLIP_TIME - CONTACT_CLIP_TIME)
                );
                const shoveDist = shoveProgress * 0.045;
                captured.mesh.position.set(
                  endPos.x + dirX * shoveDist,
                  BOARD_SURFACE_Y,
                  endPos.z + dirZ * shoveDist
                );
              }

              const curSep = piece.mesh.position.distanceTo(captured.mesh.position);
              if (curSep < (cameraTelemetry.minCombatSeparation ?? Infinity)) {
                cameraTelemetry.minCombatSeparation = Number(curSep.toFixed(3));
              }
            }

            // Contact: weapon physically strikes defender
            if (
              !defenderFlinchTriggered &&
              (atkClipTime >= CONTACT_CLIP_TIME || elapsed >= tContact + 0.06)
            ) {
              defenderFlinchTriggered = true;
              if (captured) {
                playPieceClip(captured, 'Shatter', false, 0.04);
                impactFlashLight.position.set(
                  endPos.x - dirX * 0.08,
                  BOARD_SURFACE_Y + 0.28,
                  endPos.z - dirZ * 0.08
                );
                impactFlashLight.intensity = 4.5;
              }
            }

            // Blow Burst: after visible weapon impact & follow-through, defender explodes into stone shards!
            if (!shatterTriggered && (atkClipTime >= BLOW_CLIP_TIME || elapsed >= tImpact + 0.06)) {
              shatterTriggered = true;
              impactActualTime = elapsed;
              postShatterPiecePos.copy(piece.mesh.position);
              if (captured && captured.mesh) {
                const shatterOrigin = captured.mesh.position.clone();
                scene.remove(captured.mesh);
                spawnStoneShatter(shatterOrigin, captured.color);
              }
            }

            // Immediately after shattering defender, attacker smoothly begins advancing toward endPos (no post-impact freeze!)
            if (shatterTriggered) {
              const postStrikeSpan = Math.max(0.08, tStrikeDone - impactActualTime);
              const uFollow = Math.min(1, Math.max(0, (elapsed - impactActualTime) / postStrikeSpan));
              piece.mesh.position.lerpVectors(postShatterPiecePos, endPos, uFollow * 0.38);
              postStrikePiecePos.copy(piece.mesh.position);
            }

            // Subtle damped perpendicular impact vibration right when the blow shatters the defender
            if (shatterTriggered && elapsed >= impactActualTime && elapsed <= impactActualTime + 0.26) {
              const shakeProgress = (elapsed - impactActualTime) / 0.26;
              const decay = (1 - shakeProgress) * (1 - shakeProgress);
              const amp = 0.024 * decay;
              camera.position.y += Math.sin(shakeProgress * Math.PI * 8) * amp;
            }
          }
        } else {
          // Phase 3: Complete Advance onto Captured Square & Smooth Unhurried Camera Ease-Back
          phaseName = 'return';
          const uReturn = Math.min(1, (elapsed - tStrikeDone) / Math.max(0.1, totalDuration - tStrikeDone));
          const easeRet = easeInOutCubic(uReturn);
          const pieceAdvanceBlend = 0.35 * uReturn + 0.65 * easeRet;

          piece.mesh.position.lerpVectors(postStrikePiecePos, endPos, pieceAdvanceBlend);
          camera.position.lerpVectors(duelCamClose, savedCamPos, easeRet);
          orbitControls.target.lerpVectors(duelTargetEnd, savedTarget, easeRet);
        }

        camera.lookAt(orbitControls.target);

        const stepDelta = camera.position.distanceTo(prevCamPos);
        const pieceStepDelta = piece.mesh.position.distanceTo(prevPiecePos);
        if (stepDelta > cameraTelemetry.maxStepDelta) {
          cameraTelemetry.maxStepDelta = stepDelta;
        }
        prevCamPos.copy(camera.position);
        prevPiecePos.copy(piece.mesh.position);

        cameraTelemetry.lastAttackSamples.push({
          t: Number(elapsed.toFixed(3)),
          phase: phaseName,
          camStep: Number(stepDelta.toFixed(4)),
          pieceStep: Number(pieceStepDelta.toFixed(4)),
          pos: [
            Number(camera.position.x.toFixed(3)),
            Number(camera.position.y.toFixed(3)),
            Number(camera.position.z.toFixed(3))
          ],
          target: [
            Number(orbitControls.target.x.toFixed(3)),
            Number(orbitControls.target.y.toFixed(3)),
            Number(orbitControls.target.z.toFixed(3))
          ],
          piecePos: [
            Number(piece.mesh.position.x.toFixed(3)),
            Number(piece.mesh.position.y.toFixed(3)),
            Number(piece.mesh.position.z.toFixed(3))
          ]
        });

        if (elapsed >= totalDuration) {
          finishMove();
          return true;
        }
        return false;
      }

      activeMoveTweens.push(stepMove);
      return true;
    }

    const activeMoveTweens = [];

    // =========================================================================
    // Single-Player Tactical AI (Auto-Plays Opponent Turn + Manual AI Button)
    // =========================================================================
    function chooseSmartAIMove(color) {
      const legalMoves = getAllLegalMoves(color);
      if (legalMoves.length === 0) return null;

      let bestScore = -Infinity;
      let bestCandidates = [];

      for (const m of legalMoves) {
        const piece = boardState[m.fromR][m.fromC];
        const target = boardState[m.toR][m.toC];
        let score = 0;

        // Material gain on capture
        if (target) {
          score += PIECE_VALUES[target.type] * 1.15 - PIECE_VALUES[piece.type] * 0.08;
        }

        // Center control bonus
        const centerDist = Math.abs(3.5 - m.toR) + Math.abs(3.5 - m.toC);
        score += (7 - centerDist) * 8;

        // Pawn advancement bonus
        if (piece.type === 'pawn') {
          const advance = color === 'w' ? (6 - m.toR) : (m.toR - 1);
          score += advance * 12;
        }

        // Simulate move to check if destination is hanging or gives check
        boardState[m.toR][m.toC] = piece;
        boardState[m.fromR][m.fromC] = null;
        const oppColor = color === 'w' ? 'b' : 'w';
        if (isKingInCheck(oppColor, boardState)) {
          score += 45;
        }
        // Check if opponent can recapture on destination square
        for (let rr = 0; rr < 8; rr++) {
          for (let cc = 0; cc < 8; cc++) {
            const opp = boardState[rr][cc];
            if (opp && opp.color === oppColor) {
              const oppMoves = getPseudoMovesForPiece(rr, cc, boardState);
              if (oppMoves.some((om) => om.r === m.toR && om.c === m.toC)) {
                score -= PIECE_VALUES[piece.type] * 0.75;
                break;
              }
            }
          }
        }
        boardState[m.fromR][m.fromC] = piece;
        boardState[m.toR][m.toC] = target;

        // Small jitter so AI varies openings
        score += (Math.random() - 0.5) * 14;

        if (score > bestScore + 1) {
          bestScore = score;
          bestCandidates = [m];
        } else if (Math.abs(score - bestScore) <= 1) {
          bestCandidates.push(m);
        }
      }

      return bestCandidates[Math.floor(Math.random() * bestCandidates.length)] || legalMoves[0];
    }

    function triggerAIMoveNow() {
      if (isAnimatingMove || gameOver || aiThinking || puzzle) return false;
      aiThinking = true;
      const seqAtStart = aiRequestSeq;
      const turnAtStart = currentTurn;
      const plyAtStart = moveHistory.length;
      emitGameEvent('cm:thinking', { thinking: true });
      const started = performance.now();
      // Büyücü Düellosu: bot bol manası varsa önce kayıp piyonunu diriltir
      if (duelMode && !hotseatMode) duelBotPreRevive(currentTurn);
      computeMoveAsync(botLevel, !hotseatMode).then((chosen) => {
        // Bot en az ~0.45 sn düşünsün (doğal his)
        const wait = Math.max(0, 450 - (performance.now() - started));
        setTimeout(() => {
          aiThinking = false;
          emitGameEvent('cm:thinking', { thinking: false });
          if (!gameActive || gameOver || currentTurn !== turnAtStart || moveHistory.length !== plyAtStart) return;
          if (seqAtStart !== aiRequestSeq) return;
          let mv = chosen;
          if (!mv) mv = chooseSmartAIMove(currentTurn);
          if (!mv) return;
          if (duelMode && !hotseatMode) {
            const plan = duelBotPlan(currentTurn, mv);
            if (plan) duelCast(plan.spell, plan.r, plan.c, currentTurn);
          }
          if (!executeChessMove(mv.fromR, mv.fromC, mv.toR, mv.toC, { promotion: mv.promotion || 'queen', castle: variantRules() ? Boolean(mv.castle) : undefined })) {
            const fb = chooseSmartAIMove(currentTurn);
            if (fb) executeChessMove(fb.fromR, fb.fromC, fb.toR, fb.toC, variantRules() ? { castle: Boolean(fb.castle) } : {});
          }
        }, wait);
      });
      return true;
    }

    async function requestHint() {
      if (!gameActive || gameOver || isAnimatingMove || aiThinking || onlineMode) return null;
      if (!hotseatMode && currentTurn !== playerColor) return null;
      const plyAtStart = moveHistory.length;
      const turnAtStart = currentTurn;
      const mv = await computeMoveAsync({ depth: 64, time: 900, noise: 0, blunder: 0 });
      if (!mv || moveHistory.length !== plyAtStart || currentTurn !== turnAtStart) return null;
      selectedSquare = { r: mv.fromR, c: mv.fromC };
      validMoves = getLegalMovesForPiece(mv.fromR, mv.fromC);
      showSquareHighlights(mv.fromR, mv.fromC, validMoves.filter((m) => m.r === mv.toR && m.c === mv.toC));
      showHintArrow({ r: mv.fromR, c: mv.fromC }, { r: mv.toR, c: mv.toC });
      return mv;
    }

    function maybeScheduleAIMove() {
      if (aiTimer) {
        clearTimeout(aiTimer);
        aiTimer = null;
      }
      if (gameOver || isAnimatingMove || preMoveHighlightTask) return;
      if (!gameActive || aiThinking || onlineMode || hotseatMode || puzzle) return;
      if (scriptedGameActive) return;
      if (gameMode !== 'single' || !aiAutoPlay) return;

      const aiColor = playerColor === 'w' ? 'b' : 'w';
      if (currentTurn === aiColor) {
        aiTimer = setTimeout(() => {
          aiTimer = null;
          if (
            !scriptedGameActive &&
            gameMode === 'single' &&
            currentTurn === aiColor &&
            !isAnimatingMove &&
            !gameOver
          ) {
            triggerAIMoveNow();
          }
        }, 540);
      }
    }

    // =========================================================================
    // Feature 3 (3a, 3b, 3c): Chess Notation Parser & Step-Through Choreography
    // =========================================================================
    function createInitialVirtualBoard() {
      const b = Array.from({ length: 8 }, () => Array(8).fill(null));
      const backRow = ['rook', 'knight', 'bishop', 'queen', 'king', 'bishop', 'knight', 'rook'];
      for (let c = 0; c < 8; c++) {
        b[7][c] = { type: backRow[c], color: 'w', hasMoved: false };
        b[6][c] = { type: 'pawn', color: 'w', hasMoved: false };
        b[1][c] = { type: 'pawn', color: 'b', hasMoved: false };
        b[0][c] = { type: backRow[c], color: 'b', hasMoved: false };
      }
      return b;
    }

    function getVirtualLegalMovesForSquare(r, c, vBoard) {
      const piece = vBoard[r][c];
      if (!piece) return [];
      const pseudo = getPseudoMovesForPiece(r, c, vBoard);
      const legal = [];
      for (const m of pseudo) {
        const savedTarget = vBoard[m.r][m.c];
        vBoard[m.r][m.c] = piece;
        vBoard[r][c] = null;
        const inCheck = isKingInCheck(piece.color, vBoard);
        vBoard[r][c] = piece;
        vBoard[m.r][m.c] = savedTarget;
        if (!inCheck) legal.push(m);
      }
      return legal;
    }

    function parseNotationToMoves(notationText) {
      const cleaned = String(notationText || '')
        .replace(/\[[^\]]*\]/g, ' ')
        .replace(/\{[^}]*\}/g, ' ')
        .replace(/;[^\n]*/g, ' ')
        .replace(/\([^)]*\)/g, ' ');

      const rawTokens = cleaned
        .split(/\s+/)
        .map((t) => t.replace(/^\d+\.+/g, '').trim())
        .filter((t) => t && !/^(1-0|0-1|1\/2-1\/2|\*|\d+\.?)$/.test(t));

      const vBoard = createInitialVirtualBoard();
      let turn = 'w';
      const parsedMoves = [];
      const promoMap = { q: 'queen', r: 'rook', b: 'bishop', n: 'knight' };
      const sanPieceMap = { N: 'knight', B: 'bishop', R: 'rook', Q: 'queen', K: 'king', P: 'pawn' };

      for (const rawTok of rawTokens) {
        let tok = rawTok.replace(/[+#!?]+$/g, '');
        if (!tok) continue;

        let matched = null;

        // 1. Castling (O-O / 0-0 / O-O-O / 0-0-0)
        if (/^(O-O-O|0-0-0|O-O|0-0)$/i.test(tok)) {
          const isQueenside = tok.length >= 5;
          const kr = turn === 'w' ? 7 : 0;
          const fromC = 4;
          const toC = isQueenside ? 2 : 6;
          if (vBoard[kr][fromC] && vBoard[kr][fromC].type === 'king') {
            matched = {
              fromR: kr,
              fromC,
              toR: kr,
              toC,
              pieceType: 'king',
              capture: false,
              promotion: null,
              castling: isQueenside ? 'q' : 'k'
            };
          }
        }

        // 2. Coordinate / UCI notation (e.g. e2e4, e2-e4, e4xd5, g1f3, e7e8q)
        if (!matched) {
          const uciMatch = tok.match(/^([a-h])([1-8])[-x]?([a-h])([1-8])(?:=?([qrbnQRBN]))?$/);
          if (uciMatch) {
            const fromC = uciMatch[1].charCodeAt(0) - 97;
            const fromR = 8 - parseInt(uciMatch[2], 10);
            const toC = uciMatch[3].charCodeAt(0) - 97;
            const toR = 8 - parseInt(uciMatch[4], 10);
            const promoChar = uciMatch[5] ? uciMatch[5].toLowerCase() : null;
            const p = vBoard[fromR]?.[fromC];
            if (p && p.color === turn) {
              matched = {
                fromR,
                fromC,
                toR,
                toC,
                pieceType: p.type,
                capture: Boolean(vBoard[toR]?.[toC]),
                promotion: promoChar ? promoMap[promoChar] : null
              };
            }
          }
        }

        // 3. Standard Algebraic Notation (SAN: e4, exd5, Nf3, Nc6, Bc4, Qxd5, Nbd7, R1e2, e8=Q)
        if (!matched) {
          let promotion = null;
          const promoEq = tok.match(/=([QRBNqrbn])$/);
          if (promoEq) {
            promotion = promoMap[promoEq[1].toLowerCase()] || 'queen';
            tok = tok.slice(0, -2);
          }

          let pieceType = 'pawn';
          let rest = tok;
          if (/^[NBRQK]/.test(rest)) {
            pieceType = sanPieceMap[rest[0]];
            rest = rest.slice(1);
          } else if (/^P/.test(rest)) {
            pieceType = 'pawn';
            rest = rest.slice(1);
          }

          const destMatch = rest.match(/([a-h])([1-8])$/);
          if (destMatch) {
            const toC = destMatch[1].charCodeAt(0) - 97;
            const toR = 8 - parseInt(destMatch[2], 10);
            const prefix = rest.slice(0, rest.length - 2).replace(/x/g, '');

            let disambigC = null;
            let disambigR = null;
            for (const ch of prefix) {
              if (ch >= 'a' && ch <= 'h') disambigC = ch.charCodeAt(0) - 97;
              else if (ch >= '1' && ch <= '8') disambigR = 8 - parseInt(ch, 10);
            }

            const candidates = [];
            for (let r = 0; r < 8; r++) {
              for (let c = 0; c < 8; c++) {
                const p = vBoard[r][c];
                if (!p || p.color !== turn || p.type !== pieceType) continue;
                if (disambigC !== null && c !== disambigC) continue;
                if (disambigR !== null && r !== disambigR) continue;
                const legals = getVirtualLegalMovesForSquare(r, c, vBoard);
                const hit = legals.find((m) => m.r === toR && m.c === toC);
                if (hit) {
                  candidates.push({
                    fromR: r,
                    fromC: c,
                    toR,
                    toC,
                    pieceType,
                    capture: Boolean(hit.capture || vBoard[toR][toC]),
                    promotion
                  });
                }
              }
            }
            if (candidates.length > 0) {
              matched = candidates[0];
            }
          }
        }

        if (!matched) {
          console.warn('Could not parse notation token:', rawTok);
          break;
        }

        const movingPiece = vBoard[matched.fromR][matched.fromC];
        vBoard[matched.fromR][matched.fromC] = null;
        if (matched.castling) {
          const kr = matched.fromR;
          if (matched.castling === 'k') {
            vBoard[kr][5] = vBoard[kr][7];
            vBoard[kr][7] = null;
          } else {
            vBoard[kr][3] = vBoard[kr][0];
            vBoard[kr][0] = null;
          }
        }
        const finalType =
          matched.promotion ||
          (movingPiece.type === 'pawn' && (matched.toR === 0 || matched.toR === 7)
            ? 'queen'
            : movingPiece.type);
        vBoard[matched.toR][matched.toC] = {
          type: finalType,
          color: turn,
          hasMoved: true
        };

        parsedMoves.push({
          index: parsedMoves.length,
          ply: parsedMoves.length + 1,
          moveNumber: Math.floor(parsedMoves.length / 2) + 1,
          color: turn,
          san: rawTok,
          fromR: matched.fromR,
          fromC: matched.fromC,
          toR: matched.toR,
          toC: matched.toC,
          pieceType: matched.pieceType,
          capture: matched.capture,
          promotion: matched.promotion || 'queen'
        });

        turn = turn === 'w' ? 'b' : 'w';
      }

      return parsedMoves;
    }

    function updateScriptBarUI() {
      const label = document.getElementById('script-step-label');
      const statusMsg = document.getElementById('script-status-msg');
      const prevBtn = document.getElementById('btn-script-prev');
      const nextBtn = document.getElementById('btn-script-next');

      const total = scriptMoves.length;
      if (label) {
        if (total === 0) {
          label.textContent = `Move ${moveHistory.length}`;
        } else if (scriptDeviated) {
          label.textContent = `Move ${moveHistory.length} • Custom Takeover`;
        } else if (scriptCursor < total) {
          const nextSan = scriptMoves[scriptCursor].san;
          label.textContent = `Step ${scriptCursor}/${total} • Next: ${nextSan}`;
        } else {
          label.textContent = `Step ${total}/${total} (Done)`;
        }
      }
      if (prevBtn) {
        prevBtn.disabled = moveHistory.length === 0 && !preMoveHighlightTask && !isAnimatingMove;
      }
      if (nextBtn) {
        nextBtn.disabled = gameOver || (!scriptDeviated && total > 0 && scriptCursor >= total && !preMoveHighlightTask);
      }
      if (statusMsg && total > 0) {
        if (scriptDeviated) {
          statusMsg.textContent = `Custom takeover active at Move ${moveHistory.length} (Use [ to step back or ] for AI move).`;
        } else {
          statusMsg.textContent = `Loaded ${total} half-moves. Step ${scriptCursor}/${total} ready (Use [ and ] to step, Arrow keys to rotate cam).`;
        }
      }
    }

    const DEFAULT_DIRECTOR_NOTATION =
      '1. e4 d5 2. exd5 Qxd5 3. Nc3 Qd8 4. d4 c6 5. Bc4 h6 6. Nf3 Bg4 7. Bxf7+ Kxf7 8. Ne5+ Ke8 9. Qxg4 Nf6 10. Qg6#';

    function loadNotationScript(notationStr, options = {}) {
      const parsed = parseNotationToMoves(notationStr);
      scriptMoves = parsed;
      scriptCursor = 0;
      scriptDeviated = false;
      scriptedGameActive = parsed.length > 0;
      const inputEl = document.getElementById('input-notation');
      if (inputEl && notationStr) {
        inputEl.value = notationStr;
      }
      resetChessBoard(Boolean(options.orientCamera), true);
      updateScriptBarUI();
      return {
        ok: parsed.length > 0,
        count: parsed.length,
        moves: parsed
      };
    }

    function completeCurrentMoveImmediately() {
      if (preMoveHighlightTask) {
        const mv = preMoveHighlightTask.move;
        const fromScriptFlag = Boolean(preMoveHighlightTask.fromScript);
        preMoveHighlightTask = null;
        executeChessMove(mv.fromR, mv.fromC, mv.toR, mv.toC, { fromScript: fromScriptFlag });
      }
      let safety = 0;
      while (activeMoveTweens.length > 0 && safety < 200) {
        safety++;
        for (let i = activeMoveTweens.length - 1; i >= 0; i--) {
          const done = activeMoveTweens[i](0.05);
          if (done) activeMoveTweens.splice(i, 1);
        }
      }
    }

    function isScriptMoveLegalOnCurrentBoard(mv) {
      if (!mv) return false;
      const piece = boardState[mv.fromR]?.[mv.fromC];
      if (!piece || piece.color !== currentTurn) return false;
      const destPiece = boardState[mv.toR]?.[mv.toC];
      if (destPiece && destPiece.color === piece.color) return false;
      const legals = getLegalMovesForPiece(mv.fromR, mv.fromC);
      return legals.some((m) => m.r === mv.toR && m.c === mv.toC);
    }

    function stepScriptForward() {
      if (gameOver) return false;

      // If a move animation or pre-move highlight is currently running, finish it cleanly before advancing
      if (isAnimatingMove || preMoveHighlightTask) {
        completeCurrentMoveImmediately();
        if (gameOver) return false;
        if (!scriptDeviated && scriptMoves.length > 0 && scriptCursor >= scriptMoves.length) return false;
      }

      // If no notation script has been loaded yet and no moves have been played, parse the default script in #input-notation
      if (scriptMoves.length === 0 && moveHistory.length === 0) {
        const defaultPgn =
          document.getElementById('input-notation')?.value || DEFAULT_DIRECTOR_NOTATION;
        loadNotationScript(defaultPgn, { orientCamera: false });
      }

      if (aiTimer) {
        clearTimeout(aiTimer);
        aiTimer = null;
      }

      // Determine whether the next scripted move is still valid on the current board
      let nextMove = null;
      let isFromScript = false;
      if (!scriptDeviated && scriptCursor < scriptMoves.length) {
        const candidate = scriptMoves[scriptCursor];
        if (isScriptMoveLegalOnCurrentBoard(candidate)) {
          nextMove = candidate;
          isFromScript = true;
          scriptedGameActive = true;
        } else {
          scriptDeviated = true;
          scriptedGameActive = false;
        }
      }

      // If the user took over and deviated from the script, Next ] cleanly executes a smart legal move for currentTurn
      if (!nextMove) {
        if (!scriptDeviated && scriptMoves.length > 0 && scriptCursor >= scriptMoves.length) {
          return false;
        }
        const aiFallback = chooseSmartAIMove(currentTurn);
        if (!aiFallback) return false;
        nextMove = {
          fromR: aiFallback.fromR,
          fromC: aiFallback.fromC,
          toR: aiFallback.toR,
          toC: aiFallback.toC,
          color: currentTurn
        };
        isFromScript = false;
      }

      const chkHighlight = document.getElementById('chk-premove-highlight');
      const chkBoth = document.getElementById('chk-premove-both');
      const showPreHighlight = chkHighlight ? chkHighlight.checked : true;
      const highlightBothSides = chkBoth ? chkBoth.checked : false;

      // Feature 3c: When triggering moves for the player's side (or both sides if toggled),
      // first show selecting the piece and its legal destination squares before executing the move!
      if (showPreHighlight && (nextMove.color === playerColor || highlightBothSides)) {
        selectedSquare = { r: nextMove.fromR, c: nextMove.fromC };
        validMoves = getLegalMovesForPiece(nextMove.fromR, nextMove.fromC);
        showSquareHighlights(nextMove.fromR, nextMove.fromC, validMoves);
        preMoveHighlightTask = {
          move: nextMove,
          fromScript: isFromScript,
          elapsedSim: 0,
          startWallMs: performance.now(),
          duration: 0.62
        };
        updateScriptBarUI();
        return true;
      }

      return executeChessMove(nextMove.fromR, nextMove.fromC, nextMove.toR, nextMove.toC, {
        fromScript: isFromScript
      });
    }

    function stepScriptBackward() {
      if (preMoveHighlightTask) {
        preMoveHighlightTask = null;
        clearSquareHighlights();
        selectedSquare = null;
        validMoves = [];
        updateScriptBarUI();
        return true;
      }

      if (moveHistory.length === 0) {
        return false;
      }

      const lastEntry = moveHistory.pop();
      restoreBoardSnapshot(lastEntry.snapshot);
      return true;
    }

    // =========================================================================
    // Feature 1: Toggle All On-Screen UI Off/On for Clean Cinematic Recording
    // =========================================================================
    function toggleUI(forceHidden) {
      const shouldHide =
        typeof forceHidden === 'boolean'
          ? forceHidden
          : !document.body.classList.contains('cinematic-ui-hidden');
      document.body.classList.toggle('cinematic-ui-hidden', shouldHide);
      const btnHide = document.getElementById('btn-hide-ui');
      if (btnHide) {
        btnHide.textContent = shouldHide ? 'Arayüzü göster [H]' : 'Arayüzü gizle [H]';
      }
      return shouldHide;
    }

    // =========================================================================
    // Feature 4: Video-Game Style WASD + R/F Translation & Arrow-Key Rotation
    // with Configurable Speed (Default 10%) & Smooth Ease-In / Ease-Out
    // =========================================================================
    const heldCameraKeys = new Set();
    const CAM_MOVE_KEY_CODES = new Set([
      'KeyW',
      'KeyA',
      'KeyS',
      'KeyD',
      'KeyR',
      'KeyF',
      'ArrowUp',
      'ArrowDown',
      'ArrowLeft',
      'ArrowRight'
    ]);
    let cameraKeySpeedPct = 35;
    let cameraRotSpeedPct = 35;
    const keyMoveVelocity = new THREE.Vector3(0, 0, 0);
    const keyRotVelocity = { yaw: 0, pitch: 0 };

    function setCameraKeySpeedPercent(pct) {
      const clamped = Math.max(1, Math.min(200, Math.round(Number(pct) || 10)));
      cameraKeySpeedPct = clamped;
      const sliderEl = document.getElementById('input-cam-speed');
      const valEl = document.getElementById('cam-speed-val');
      if (sliderEl && Number(sliderEl.value) !== clamped) {
        sliderEl.value = String(clamped);
      }
      if (valEl) {
        valEl.textContent = `${clamped}%`;
      }
      return cameraKeySpeedPct;
    }

    function setCameraRotSpeedPercent(pct) {
      const clamped = Math.max(1, Math.min(200, Math.round(Number(pct) || 10)));
      cameraRotSpeedPct = clamped;
      const sliderEl = document.getElementById('input-rot-speed');
      const valEl = document.getElementById('rot-speed-val');
      if (sliderEl && Number(sliderEl.value) !== clamped) {
        sliderEl.value = String(clamped);
      }
      if (valEl) {
        valEl.textContent = `${clamped}%`;
      }
      return cameraRotSpeedPct;
    }

    const camSpeedSliderEl = document.getElementById('input-cam-speed');
    if (camSpeedSliderEl) {
      camSpeedSliderEl.addEventListener('input', (e) => {
        setCameraKeySpeedPercent(e.target.value);
      });
      camSpeedSliderEl.addEventListener('change', (e) => {
        setCameraKeySpeedPercent(e.target.value);
      });
    }

    const rotSpeedSliderEl = document.getElementById('input-rot-speed');
    if (rotSpeedSliderEl) {
      rotSpeedSliderEl.addEventListener('input', (e) => {
        setCameraRotSpeedPercent(e.target.value);
      });
      rotSpeedSliderEl.addEventListener('change', (e) => {
        setCameraRotSpeedPercent(e.target.value);
      });
    }

    function isTypingInInput(el) {
      if (!el) return false;
      const tag = (el.tagName || '').toUpperCase();
      if (tag === 'TEXTAREA' || el.isContentEditable) return true;
      if (tag === 'INPUT') {
        const type = (el.type || '').toLowerCase();
        return type !== 'range' && type !== 'checkbox' && type !== 'button';
      }
      return false;
    }

    window.addEventListener('keydown', (e) => {
      if (isTypingInInput(document.activeElement)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      if (CAM_MOVE_KEY_CODES.has(e.code)) {
        e.preventDefault();
        heldCameraKeys.add(e.code);
        return;
      }

      if (e.code === 'KeyH' || e.code === 'KeyU') {
        e.preventDefault();
        toggleUI();
      }
    });

    window.addEventListener('keyup', (e) => {
      if (CAM_MOVE_KEY_CODES.has(e.code)) {
        heldCameraKeys.delete(e.code);
      }
    });

    window.addEventListener('blur', () => {
      heldCameraKeys.clear();
    });

    // =========================================================================
    // Feature 7: Checkmate Rigged King Fall-Over Animation & Cathedral Overlay
    // =========================================================================
    function spawnKingFallImpact(worldPos, color) {
      const mat = color === 'w' ? whitePieceMat : blackPieceMat;
      for (let i = 0; i < 18; i++) {
        const sz = 0.015 + Math.random() * 0.028;
        const geo = new THREE.DodecahedronGeometry(sz, 0);
        const frag = new THREE.Mesh(geo, mat);
        frag.position.set(
          worldPos.x + (Math.random() - 0.5) * 0.14,
          BOARD_SURFACE_Y + 0.04 + Math.random() * 0.10,
          worldPos.z + (Math.random() - 0.5) * 0.14
        );
        frag.castShadow = true;
        scene.add(frag);
        shatterDebris.push({
          mesh: frag,
          vel: new THREE.Vector3(
            (Math.random() - 0.5) * 1.45,
            0.65 + Math.random() * 1.25,
            (Math.random() - 0.5) * 1.45
          ),
          rotVel: new THREE.Vector3(
            Math.random() * 8,
            Math.random() * 8,
            Math.random() * 8
          ),
          life: 1.65
        });
      }
      impactFlashLight.position.set(worldPos.x, BOARD_SURFACE_Y + 0.35, worldPos.z);
      impactFlashLight.intensity = 6.2;
    }

    function showCheckmateBanner(winnerColor, defeatedColor) {
      const overlay = document.getElementById('checkmate-overlay');
      const crownEl = document.getElementById('checkmate-crown');
      const titleEl = document.getElementById('checkmate-title');
      const subEl = document.getElementById('checkmate-subtitle');

      const winnerName = winnerColor === 'w' ? 'White' : 'Black';
      const defeatedName = defeatedColor === 'w' ? 'White' : 'Black';

      if (crownEl) crownEl.textContent = winnerColor === 'w' ? '♔' : '♚';
      if (titleEl) titleEl.textContent = 'Checkmate';
      if (subEl) {
        subEl.textContent = `${winnerName} Triumphs • The ${defeatedName} King Has Fallen`;
      }
      void overlay;
      emitGameEvent('cm:checkmate-cinematic-done', { winner: winnerColor, defeated: defeatedColor });
      checkmateState.bannerVisible = true;
    }

    function triggerCheckmateSequence(defeatedColor = currentTurn, winnerColor = null) {
      const actualWinner = winnerColor || (defeatedColor === 'w' ? 'b' : 'w');

      // Find the defeated King on the board
      let kingPiece = null;
      let kingR = -1;
      let kingC = -1;
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const p = boardState[r][c];
          if (p && p.type === 'king' && p.color === defeatedColor) {
            kingPiece = p;
            kingR = r;
            kingC = c;
            break;
          }
        }
      }

      checkmateState.active = true;
      checkmateState.defeatedColor = defeatedColor;
      checkmateState.winnerColor = actualWinner;
      checkmateState.kingFallAngleDeg = 0;
      checkmateState.phase = 'stagger';

      if (!kingPiece || !kingPiece.mesh) {
        showCheckmateBanner(actualWinner, defeatedColor);
        return false;
      }

      // Find the checkmating attacker piece so the King falls away from the blow or into the clearest open square
      let attackerPos = null;
      if (moveHistory.length > 0) {
        const lastMv = moveHistory[moveHistory.length - 1].move;
        if (lastMv) {
          attackerPos = boardToWorld(lastMv.toR, lastMv.toC);
        }
      }
      if (!attackerPos) {
        for (let r = 0; r < 8; r++) {
          for (let c = 0; c < 8; c++) {
            const p = boardState[r][c];
            if (p && p.color === actualWinner) {
              const moves = getPseudoMovesForPiece(r, c, boardState);
              if (moves.some((m) => m.r === kingR && m.c === kingC)) {
                attackerPos = boardToWorld(r, c);
                break;
              }
            }
          }
        }
      }

      const homePos = boardToWorld(kingR, kingC);
      const forwardDirZ = defeatedColor === 'b' ? 1 : -1;

      // Evaluate 16 candidate fall directions around the King to pick the clearest open path on the board
      let bestDirX = 0.24;
      let bestDirZ = forwardDirZ * 0.97;
      let bestScore = -Infinity;

      const awayFromAttacker = attackerPos
        ? new THREE.Vector2(homePos.x - attackerPos.x, homePos.z - attackerPos.z).normalize()
        : new THREE.Vector2(0.25, forwardDirZ).normalize();

      for (let i = 0; i < 16; i++) {
        const ang = (i / 16) * Math.PI * 2;
        const dx = Math.cos(ang);
        const dz = Math.sin(ang);

        // Check where the King's crown (0.50m from base) lands in board coordinates
        const tipWorldX = homePos.x + dx * 0.44;
        const tipWorldZ = homePos.z + dz * 0.44;
        const tipC = Math.round(tipWorldX / BOARD_SQ_SIZE + 3.5);
        const tipR = Math.round(tipWorldZ / BOARD_SQ_SIZE + 3.5);

        let score = 0;
        // Prefer staying inside the 8x8 board surface
        if (tipR >= 0 && tipR < 8 && tipC >= 0 && tipC < 8) {
          score += 40;
          const occ = boardState[tipR]?.[tipC];
          if (!occ) {
            score += 65; // Open square for the fallen King's body & crown!
          } else if (occ !== kingPiece) {
            score -= 50;
          }
        } else {
          score -= 35;
        }

        // Prefer falling away from the attacker's blow or forward-diagonally toward the center
        score += (dx * awayFromAttacker.x + dz * awayFromAttacker.y) * 18;
        score += dz * forwardDirZ * 14;

        if (score > bestScore) {
          bestScore = score;
          bestDirX = dx;
          bestDirZ = dz;
        }
      }

      const fallLen = Math.hypot(bestDirX, bestDirZ) || 1;
      const fallDirX = bestDirX / fallLen;
      const fallDirZ = bestDirZ / fallLen;

      // Highlight the defeated King's square with a crimson-and-gold Checkmate ring
      clearSquareHighlights();
      const outerRingGeo = new THREE.RingGeometry(0.135, 0.175, 36);
      outerRingGeo.rotateX(-Math.PI / 2);
      const outerRingMat = new THREE.MeshBasicMaterial({ color: 0xe63946, side: THREE.DoubleSide });
      const outerRing = new THREE.Mesh(outerRingGeo, outerRingMat);
      outerRing.position.set(homePos.x, BOARD_SURFACE_Y + 0.012, homePos.z);
      squareHighlightsGroup.add(outerRing);

      const innerRingGeo = new THREE.RingGeometry(0.10, 0.125, 36);
      innerRingGeo.rotateX(-Math.PI / 2);
      const innerRingMat = new THREE.MeshBasicMaterial({ color: 0xf5d76e, side: THREE.DoubleSide });
      const innerRing = new THREE.Mesh(innerRingGeo, innerRingMat);
      innerRing.position.set(homePos.x, BOARD_SURFACE_Y + 0.014, homePos.z);
      squareHighlightsGroup.add(innerRing);

      // Pause the King's idle mixer so its stone statue mesh pivots cleanly as a rigid monument
      if (kingPiece.currentAction) {
        kingPiece.currentAction.paused = true;
      }

      // Face the King toward the checkmating attacker (or forward) before toppling
      const baseYaw = attackerPos
        ? Math.atan2(attackerPos.x - homePos.x, attackerPos.z - homePos.z)
        : (defeatedColor === 'w' ? Math.PI : 0);
      const qBaseFacing = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), baseYaw);
      // Right-handed horizontal axis perpendicular to fallDir so +angle pitches the King's crown toward (fallDirX, 0, fallDirZ)
      const tiltAxis = new THREE.Vector3(fallDirZ, 0, -fallDirX).normalize();
      const qTilt = new THREE.Quaternion();

      // Smoothly frame the checkmate on the board if the user isn't manually flying the camera with WASD
      if (heldCameraKeys.size === 0) {
        const camSideX = homePos.x >= 0 ? -1.35 : 1.35;
        const camSideZ = homePos.z + forwardDirZ * 1.45;
        smoothCameraTo(
          new THREE.Vector3(homePos.x + camSideX, BOARD_SURFACE_Y + 1.15, camSideZ),
          new THREE.Vector3(
            homePos.x + fallDirX * 0.22,
            BOARD_SURFACE_Y + 0.18,
            homePos.z + fallDirZ * 0.22
          ),
          0.95
        );
      }

      const RIM_RADIUS = 0.135;    // Pedestal bottom rim radius so the lower edge stays grounded on the board
      const MAX_FALL_RAD = 1.50;   // 86 degrees: King lies fallen on its side across the board tiles
      const tStagger = 0.36;
      const tImpact = 1.12;
      const tTotal = 1.82;

      let elapsed = 0;
      let impactTriggered = false;
      let bannerShown = false;

      function applyKingTopplePose(thetaRad, shudderRoll = 0) {
        const clampedTheta = Math.max(-0.15, Math.min(1.55, thetaRad));
        checkmateState.kingFallAngleDeg = Number(((clampedTheta * 180) / Math.PI).toFixed(1));

        const px = homePos.x + fallDirX * RIM_RADIUS * (1 - Math.cos(clampedTheta));
        const py = BOARD_SURFACE_Y + RIM_RADIUS * Math.sin(Math.max(0, clampedTheta));
        const pz = homePos.z + fallDirZ * RIM_RADIUS * (1 - Math.cos(clampedTheta));
        kingPiece.mesh.position.set(px, py, pz);

        qTilt.setFromAxisAngle(tiltAxis, clampedTheta);
        if (Math.abs(shudderRoll) > 1e-4) {
          const qShudder = new THREE.Quaternion().setFromAxisAngle(
            new THREE.Vector3(fallDirX, 0, fallDirZ),
            shudderRoll
          );
          qTilt.multiply(qShudder);
        }
        kingPiece.mesh.quaternion.copy(qTilt).multiply(qBaseFacing);
      }

      function stepKingFall(dt) {
        if (!checkmateState.active || !kingPiece.mesh) return true;
        elapsed += dt;

        if (!bannerShown && elapsed >= 0.48) {
          bannerShown = true;
          showCheckmateBanner(actualWinner, defeatedColor);
        }

        if (elapsed <= tStagger) {
          // Phase 1: Royal Stagger & Tremor as the checkmate blow echoes through the King statue
          checkmateState.phase = 'stagger';
          const u = elapsed / tStagger;
          const shudder = Math.sin(u * Math.PI * 6) * 0.065 * (1 - u * 0.3);
          const initialLean = u * u * 0.12;
          applyKingTopplePose(initialLean, shudder);
        } else if (elapsed <= tImpact) {
          // Phase 2: Accelerating Gravity Topple around the stone pedestal rim (0.12 rad -> 1.50 rad = 86 deg)
          checkmateState.phase = 'topple';
          const u = Math.min(1, (elapsed - tStagger) / (tImpact - tStagger));
          const gravCurve = Math.pow(u, 2.25);
          const theta = 0.12 + (MAX_FALL_RAD - 0.12) * gravCurve;
          applyKingTopplePose(theta, 0);
        } else {
          // Phase 3: Heavy Stone Impact, Crown Shard Burst & Damped Restitution Bounce
          checkmateState.phase = 'impact';
          if (!impactTriggered) {
            impactTriggered = true;
            const crownImpactPos = new THREE.Vector3(
              homePos.x + fallDirX * 0.45,
              BOARD_SURFACE_Y,
              homePos.z + fallDirZ * 0.45
            );
            spawnKingFallImpact(crownImpactPos, defeatedColor);
          }

          const uBounce = Math.min(1, (elapsed - tImpact) / (tTotal - tImpact));
          const bounceAmp = 0.13 * Math.pow(1 - uBounce, 1.85);
          const theta = MAX_FALL_RAD - Math.abs(Math.sin(uBounce * Math.PI * 2.0)) * bounceAmp;
          applyKingTopplePose(theta, 0);

          // Subtle damped camera tremor when the heavy stone King crashes onto the altar board
          if (elapsed <= tImpact + 0.28) {
            const sProg = (elapsed - tImpact) / 0.28;
            const decay = (1 - sProg) * (1 - sProg);
            camera.position.y += Math.cos(sProg * Math.PI * 8) * 0.022 * decay;
          }
        }

        if (elapsed >= tTotal) {
          applyKingTopplePose(MAX_FALL_RAD, 0);
          checkmateState.phase = 'fallen';
          if (!bannerShown) {
            showCheckmateBanner(actualWinner, defeatedColor);
          }
          return true;
        }
        return false;
      }

      activeMoveTweens.push(stepKingFall);
      return true;
    }

    // =========================================================================
    // UI & Turn Status Updates
    // =========================================================================
    function emitResultOnce(payload) {
      if (resultEmitted || !gameActive || puzzle) return;
      resultEmitted = true;
      if (aiTimer) {
        clearTimeout(aiTimer);
        aiTimer = null;
      }
      emitGameEvent('cm:gameover', { ...payload, playerColor, ply: moveHistory.length });
      updateVariantFx();
    }

    // Şah çekilen şahın altındaki kırmızı, nabız gibi atan halka
    const checkMarker = new THREE.Group();
    {
      const ringGeo = new THREE.RingGeometry(0.11, 0.165, 40);
      ringGeo.rotateX(-Math.PI / 2);
      const ringMat = new THREE.MeshBasicMaterial({ color: 0xff2a2a, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      const discGeo = new THREE.CircleGeometry(0.165, 40);
      discGeo.rotateX(-Math.PI / 2);
      const discMat = new THREE.MeshBasicMaterial({ color: 0xff0000, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false });
      const disc = new THREE.Mesh(discGeo, discMat);
      disc.position.y = -0.001;
      checkMarker.add(disc);
      checkMarker.add(ring);
      checkMarker.visible = false;
      scene.add(checkMarker);
    }
    const checkLight = new THREE.PointLight(0xff2020, 0, 1.2, 2);
    scene.add(checkLight);

    function updateCheckMarker(color) {
      if (!color) {
        checkMarker.visible = false;
        checkLight.intensity = 0;
        return;
      }
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const p = boardState[r][c];
          if (p && p.type === 'king' && p.color === color) {
            const pos = boardToWorld(r, c);
            checkMarker.position.set(pos.x, BOARD_SURFACE_Y + 0.014, pos.z);
            checkLight.position.set(pos.x, BOARD_SURFACE_Y + 0.25, pos.z);
            checkMarker.visible = true;
            return;
          }
        }
      }
    }

    function updateTurnUI() {
      const turnDot = document.getElementById('turn-dot');
      const turnText = document.getElementById('turn-text');
      const modeBadge = document.getElementById('mode-badge');
      const btnAiMove = document.getElementById('btn-ai-move');
      const btnSideToggle = document.getElementById('btn-side-toggle');
      const roomPill = document.getElementById('room-pill');
      const capturedTray = document.getElementById('captured-tray');

      if (turnDot) turnDot.className = 'turn-dot' + (currentTurn === 'b' ? ' black' : '');
      if (!turnText) return;

      const vst = variantRules() ? variantStatus() : null;
      const legalMoves = vst ? { length: vst.moves } : getAllLegalMoves(currentTurn);
      const inCheck = vst ? vst.inCheck : isKingInCheck(currentTurn, boardState);
      const cells = boardCells();
      const curKey = positionKeys[positionKeys.length - 1];
      const repetitions = curKey ? positionKeys.filter((k) => k === curKey).length : 0;
      let drawReason = null;
      if (legalMoves.length > 0) {
        if (repetitions >= 3) drawReason = 'repetition';
        else if (halfmoveClock >= 100) drawReason = 'fifty';
        else if ((variant === 'standard' || variant === 'chess960' || variant === 'fog') && insufficientMaterial(cells)) drawReason = 'material';
      }

      const sideName = (col) => (col === 'w' ? 'Beyaz' : 'Siyah');
      updateCheckMarker(inCheck && legalMoves.length > 0 ? currentTurn : null);

      if (vst && vst.over && (vst.reason === 'explosion' || vst.reason === 'hill')) {
        gameOver = true;
        const winner = vst.winner;
        turnText.textContent = vst.reason === 'hill' ? `${sideName(winner)} şahı sunağa çıktı — ${sideName(winner)} kazandı` : `Şah patladı — ${sideName(winner)} kazandı`;
        if (vst.reason === 'hill' && !checkmateState.active) triggerCheckmateSequence(currentTurn, winner);
        emitResultOnce({ result: winner, reason: vst.reason });
        updateVariantFx();
      } else if (legalMoves.length === 0) {
        gameOver = true;
        updateVariantFx();
        if (inCheck) {
          const winner = currentTurn === 'w' ? 'b' : 'w';
          turnText.textContent = `Şah Mat — ${sideName(winner)} kazandı`;
          if (!checkmateState.active) {
            triggerCheckmateSequence(currentTurn, winner);
          }
          emitResultOnce({ result: winner, reason: 'checkmate' });
        } else {
          turnText.textContent = 'Pat — Berabere';
          emitResultOnce({ result: 'draw', reason: 'stalemate' });
        }
      } else if (drawReason) {
        gameOver = true;
        updateVariantFx();
        turnText.textContent = 'Berabere';
        emitResultOnce({ result: 'draw', reason: drawReason });
      } else {
        const turnLabel = `${sideName(currentTurn)} oynuyor`;
        const aiColor = playerColor === 'w' ? 'b' : 'w';
        const isAiTurn = !hotseatMode && !scriptedGameActive && gameMode === 'single' && currentTurn === aiColor && !puzzle;
        if (puzzle && puzzle.done) {
          turnText.textContent = 'Bulmaca tamamlandı';
        } else if (inCheck) {
          turnText.textContent = `${turnLabel} — ŞAH!`;
        } else if (isAiTurn && gameActive) {
          turnText.textContent = `${turnLabel} (rakip düşünüyor)`;
        } else {
          turnText.textContent = turnLabel;
        }
      }
      const checkKey = inCheck && legalMoves.length > 0 ? `${moveHistory.length}:${currentTurn}` : '';
      if (checkKey !== lastCheckKey) {
        lastCheckKey = checkKey;
        emitGameEvent('cm:check', {
          inCheck: Boolean(checkKey),
          color: checkKey ? currentTurn : null,
          escapeMoves: checkKey ? legalMoves.length : 0
        });
      }

      if (modeBadge) {
        modeBadge.textContent = hotseatMode ? '2 kişi' : playerColor === 'w' ? 'Beyaz taşlar' : 'Siyah taşlar';
      }
      void btnAiMove; void btnSideToggle; void roomPill; void capturedTray;
      if (typeof updateScriptBarUI === 'function') updateScriptBarUI();
    }

    // =========================================================================
    // Raycasting & Board Interaction
    // =========================================================================
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };

    renderer.domElement.addEventListener('pointerdown', (e) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    });

    // ---- Sağ tıkla kare işaretleme ve ok çizme (sadece görsel, oyuna etkisi yok) ----
    const annotGroup = new THREE.Group();
    scene.add(annotGroup);
    const annotations = new Map(); // key -> mesh
    const annotMarkMat = new THREE.MeshBasicMaterial({ color: 0xe0483e, transparent: true, opacity: 0.5, depthWrite: false });
    const annotArrowMat = new THREE.MeshBasicMaterial({ color: 0xf2a33a, transparent: true, opacity: 0.82, depthWrite: false });
    const annotSquareGeo = new THREE.PlaneGeometry(BOARD_SQ_SIZE * 0.97, BOARD_SQ_SIZE * 0.97).rotateX(-Math.PI / 2);
    function squareAtEvent(e) {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(boardSquareMeshes, false);
      const o = hits[0] && hits[0].object;
      return o && o.userData && o.userData.isSquare ? { r: o.userData.r, c: o.userData.c } : null;
    }
    function makeArrowMesh(a, b) {
      const p1 = boardToWorld(a.r, a.c);
      const p2 = boardToWorld(b.r, b.c);
      const dx = p2.x - p1.x;
      const dz = p2.z - p1.z;
      const len = Math.hypot(dx, dz);
      const head = BOARD_SQ_SIZE * 0.42;
      const w = BOARD_SQ_SIZE * 0.16;
      const L = len - BOARD_SQ_SIZE * 0.18;
      const sh = new THREE.Shape();
      // ok, +x yönünde çizilir, sonra döndürülür
      sh.moveTo(0, -w / 2);
      sh.lineTo(L - head, -w / 2);
      sh.lineTo(L - head, -head * 0.6);
      sh.lineTo(L, 0);
      sh.lineTo(L - head, head * 0.6);
      sh.lineTo(L - head, w / 2);
      sh.lineTo(0, w / 2);
      sh.closePath();
      const geo = new THREE.ShapeGeometry(sh);
      geo.rotateX(-Math.PI / 2); // shape y -> -z
      const m = new THREE.Mesh(geo, annotArrowMat);
      m.position.set(p1.x, BOARD_SURFACE_Y + 0.012, p1.z);
      m.rotation.y = Math.atan2(-dz, dx);
      m.renderOrder = 4;
      return m;
    }
    // İpucu oku: tahtanın üstünde süzülen, parlayan turkuaz 3D ok
    let hintArrow = null;
    let hintArrowT = 0;
    const hintArrowMat = new THREE.MeshBasicMaterial({ color: 0x45e0d0, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending });
    function clearHintArrow() {
      if (!hintArrow) return;
      scene.remove(hintArrow);
      hintArrow.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
      hintArrow = null;
    }
    function showHintArrow(a, b) {
      clearHintArrow();
      const p1 = boardToWorld(a.r, a.c);
      const p2 = boardToWorld(b.r, b.c);
      const dx = p2.x - p1.x;
      const dz = p2.z - p1.z;
      const len = Math.hypot(dx, dz);
      const head = BOARD_SQ_SIZE * 0.45;
      const w = BOARD_SQ_SIZE * 0.17;
      const L = Math.max(head + 0.02, len - BOARD_SQ_SIZE * 0.12);
      const sh = new THREE.Shape();
      sh.moveTo(0, -w / 2);
      sh.lineTo(L - head, -w / 2);
      sh.lineTo(L - head, -head * 0.62);
      sh.lineTo(L, 0);
      sh.lineTo(L - head, head * 0.62);
      sh.lineTo(L - head, w / 2);
      sh.lineTo(0, w / 2);
      sh.closePath();
      const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.022, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 1 });
      geo.rotateX(-Math.PI / 2);
      const g = new THREE.Group();
      const body = new THREE.Mesh(geo, hintArrowMat);
      body.renderOrder = 6;
      g.add(body);
      const glow = new THREE.PointLight(0x45e0d0, 1.2, 0.9, 2);
      glow.position.set(L * 0.6, 0.08, 0);
      g.add(glow);
      g.position.set(p1.x, BOARD_SURFACE_Y + 0.11, p1.z);
      g.rotation.y = Math.atan2(-dz, dx);
      g.userData.baseY = BOARD_SURFACE_Y + 0.11;
      hintArrowT = 0;
      hintArrow = g;
      scene.add(g);
    }
    function updateHintArrow(dt) {
      if (!hintArrow) return;
      hintArrowT += dt;
      hintArrow.position.y = hintArrow.userData.baseY + Math.sin(hintArrowT * 3.2) * 0.018;
      hintArrowMat.opacity = 0.65 + Math.sin(hintArrowT * 4.5) * 0.2;
    }
    window.__cmHintArrow = () => Boolean(hintArrow);

    // Parlak hamle (!!): karenin üstünde altın ve turkuaz rün halkaları genişleyip söner
    const runeBursts = [];
    function makeRuneTexture() {
      const cv = document.createElement('canvas');
      cv.width = cv.height = 256;
      const g = cv.getContext('2d');
      g.translate(128, 128);
      g.strokeStyle = '#ffffff';
      g.lineWidth = 6;
      g.beginPath(); g.arc(0, 0, 118, 0, Math.PI * 2); g.stroke();
      g.lineWidth = 3;
      g.beginPath(); g.arc(0, 0, 96, 0, Math.PI * 2); g.stroke();
      g.font = 'bold 26px serif';
      g.fillStyle = '#ffffff';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      const runes = 'ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃ';
      for (let i = 0; i < runes.length; i++) {
        const a = (i / runes.length) * Math.PI * 2;
        g.save(); g.rotate(a); g.fillText(runes[i], 0, -107); g.restore();
      }
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        g.beginPath(); g.moveTo(Math.cos(a) * 30, Math.sin(a) * 30); g.lineTo(Math.cos(a) * 88, Math.sin(a) * 88); g.stroke();
      }
      const t = new THREE.CanvasTexture(cv);
      t.colorSpace = THREE.SRGBColorSpace;
      return t;
    }
    let runeTex = null;
    function spawnRuneBurst(r, c) {
      if (!runeTex) runeTex = makeRuneTexture();
      const at = boardToWorld(r, c);
      const group = new THREE.Group();
      group.position.set(at.x, BOARD_SURFACE_Y + 0.02, at.z);
      const colors = [0xffd166, 0x3ee6cf];
      const rings = colors.map((col, i) => {
        const m = new THREE.Mesh(
          new THREE.PlaneGeometry(BOARD_SQ_SIZE * 1.4, BOARD_SQ_SIZE * 1.4).rotateX(-Math.PI / 2),
          new THREE.MeshBasicMaterial({ map: runeTex, color: col, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })
        );
        m.position.y = i * 0.01;
        m.renderOrder = 7;
        group.add(m);
        return m;
      });
      const light = new THREE.PointLight(0x7ff5e0, 0, 1.6, 2);
      light.position.y = 0.25;
      group.add(light);
      scene.add(group);
      runeBursts.push({ group, rings, light, t: 0 });
      emitGameEvent('cm:brilliant-fx', { r, c });
    }
    function updateRuneBursts(dt) {
      for (let i = runeBursts.length - 1; i >= 0; i--) {
        const b = runeBursts[i];
        b.t += dt;
        const u = Math.min(1, b.t / 1.8);
        b.rings.forEach((m, k) => {
          const s = 0.6 + u * (k ? 2.6 : 1.9);
          m.scale.set(s, 1, s);
          m.rotation.y = (k ? -1 : 1) * b.t * 1.4;
          m.material.opacity = Math.sin(Math.min(1, u * 1.15) * Math.PI) * 0.95;
        });
        b.light.intensity = Math.sin(u * Math.PI) * 3.2;
        if (u >= 1) {
          scene.remove(b.group);
          b.rings.forEach((m) => { m.geometry.dispose(); m.material.dispose(); });
          runeBursts.splice(i, 1);
        }
      }
    }
    window.__cmRuneBursts = () => runeBursts.length;

    function toggleAnnotation(a, b) {
      const key = b ? `${a.r}${a.c}-${b.r}${b.c}` : `${a.r}${a.c}`;
      const old = annotations.get(key);
      if (old) {
        annotGroup.remove(old);
        if (b) old.geometry.dispose();
        annotations.delete(key);
        return;
      }
      let m;
      if (b) m = makeArrowMesh(a, b);
      else {
        m = new THREE.Mesh(annotSquareGeo, annotMarkMat);
        const p = boardToWorld(a.r, a.c);
        m.position.set(p.x, BOARD_SURFACE_Y + 0.008, p.z);
        m.renderOrder = 3;
      }
      annotGroup.add(m);
      annotations.set(key, m);
    }
    function clearAnnotations() {
      for (const [k, m] of annotations) {
        annotGroup.remove(m);
        if (k.includes('-')) m.geometry.dispose();
      }
      annotations.clear();
    }
    // ---- Premove: rakip düşünürken sıradaki hamleyi sıraya al ----
    let premove = null; // { fromR, fromC, toR, toC }
    let premoveSel = null; // { r, c } seçili taş
    const premoveGroup = new THREE.Group();
    scene.add(premoveGroup);
    const premoveMat = new THREE.MeshBasicMaterial({ color: 0xb07cff, transparent: true, opacity: 0.42, depthWrite: false });
    const premoveDotMat = new THREE.MeshBasicMaterial({ color: 0xb07cff, transparent: true, opacity: 0.75, depthWrite: false });
    const premoveSqGeo = new THREE.PlaneGeometry(BOARD_SQ_SIZE * 0.96, BOARD_SQ_SIZE * 0.96).rotateX(-Math.PI / 2);
    const premoveDotGeo = new THREE.CircleGeometry(0.045, 20).rotateX(-Math.PI / 2);
    function premoveAllowed() {
      return !spectatorMode && gameActive && !gameOver && !hotseatMode && !puzzle && !duelMode && !scriptedGameActive && currentTurn !== playerColor;
    }
    function premoveTargets(r, c) {
      // tahtada yalnızca bu taş varmış gibi geometrik hamleler (yol o ana kadar açılabilir)
      const p = boardState[r][c];
      if (!p) return [];
      const ghost = Array.from({ length: 8 }, () => Array(8).fill(null));
      ghost[r][c] = { type: p.type, color: p.color };
      const out = getPseudoMovesForPiece(r, c, ghost).map((m) => ({ r: m.r, c: m.c }));
      if (p.type === 'pawn') {
        const dir = p.color === 'w' ? -1 : 1;
        for (const dc of [-1, 1]) if (r + dir >= 0 && r + dir < 8 && c + dc >= 0 && c + dc < 8) out.push({ r: r + dir, c: c + dc });
      }
      if (p.type === 'king' && !p.hasMoved) {
        if (c + 2 < 8) out.push({ r, c: c + 2 });
        if (c - 2 >= 0) out.push({ r, c: c - 2 });
      }
      return out;
    }
    function drawPremove() {
      while (premoveGroup.children.length) premoveGroup.remove(premoveGroup.children[0]);
      const addSq = (r, c, mat, geo) => {
        const at = boardToWorld(r, c);
        const m = new THREE.Mesh(geo, mat);
        m.position.set(at.x, BOARD_SURFACE_Y + 0.009, at.z);
        m.renderOrder = 4;
        premoveGroup.add(m);
      };
      if (premove) {
        addSq(premove.fromR, premove.fromC, premoveMat, premoveSqGeo);
        addSq(premove.toR, premove.toC, premoveMat, premoveSqGeo);
      } else if (premoveSel) {
        addSq(premoveSel.r, premoveSel.c, premoveMat, premoveSqGeo);
        for (const t of premoveTargets(premoveSel.r, premoveSel.c)) addSq(t.r, t.c, premoveDotMat, premoveDotGeo);
      }
    }
    function cancelPremove() {
      const had = Boolean(premove || premoveSel);
      premove = null;
      premoveSel = null;
      drawPremove();
      if (had) emitGameEvent('cm:premove', { set: false });
    }
    function handlePremoveClick(sq) {
      if (!sq) return cancelPremove();
      const p = boardState[sq.r][sq.c];
      if (premoveSel) {
        const ok = premoveTargets(premoveSel.r, premoveSel.c).some((t) => t.r === sq.r && t.c === sq.c);
        if (ok) {
          premove = { fromR: premoveSel.r, fromC: premoveSel.c, toR: sq.r, toC: sq.c };
          premoveSel = null;
          drawPremove();
          emitGameEvent('cm:premove', { set: true, ...premove });
          return;
        }
      }
      if (p && p.color === playerColor) {
        premove = null;
        premoveSel = { r: sq.r, c: sq.c };
        drawPremove();
        return;
      }
      cancelPremove();
    }
    function tryPremove() {
      if (!premove) return;
      const pm = premove;
      premove = null;
      premoveSel = null;
      drawPremove();
      if (gameOver || !gameActive || currentTurn !== playerColor || isAnimatingMove) return;
      const legal = getLegalMovesForPiece(pm.fromR, pm.fromC).filter((m) => m.r === pm.toR && m.c === pm.toC);
      const piece = boardState[pm.fromR][pm.fromC];
      if (!legal.length || !piece || piece.color !== playerColor) {
        emitGameEvent('cm:premove', { set: false, failed: true });
        return;
      }
      const m = legal.find((x) => !x.castle) || legal[0];
      emitGameEvent('cm:premove', { set: false, played: true });
      executeChessMove(pm.fromR, pm.fromC, pm.toR, pm.toC, { promotion: 'queen', castle: variantRules() ? Boolean(m.castle) : undefined });
    }

    let annotStart = null;
    let annotPrevOrbit = true;
    renderer.domElement.addEventListener('contextmenu', (e) => e.preventDefault());
    renderer.domElement.addEventListener('pointerdown', (e) => {
      if (e.button === 0 && annotations.size) clearAnnotations();
      if (e.button === 2 && (premove || premoveSel)) {
        cancelPremove();
        return;
      }
      if (e.button !== 2 || !gameActive) return;
      annotStart = squareAtEvent(e);
      if (annotStart) {
        annotPrevOrbit = orbitControls.enabled;
        orbitControls.enabled = false;
      } // tahtadan başlayan sağ sürükleme kaydırma değil, ok çizer
    });
    window.addEventListener('pointerup', (e) => {
      if (e.button !== 2 || !annotStart) return;
      const start = annotStart;
      annotStart = null;
      orbitControls.enabled = annotPrevOrbit;
      const end = squareAtEvent(e);
      if (!end) return;
      if (end.r === start.r && end.c === start.c) toggleAnnotation(start, null);
      else toggleAnnotation(start, end);
    });

    renderer.domElement.addEventListener('pointerup', (e) => {
      if (e.button !== 0) return;
      const moveDist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (moveDist > 6) return;
      if (spectatorMode) return;
      if (premoveAllowed()) {
        handlePremoveClick(squareAtEvent(e));
        return;
      }
      if (isAnimatingMove || gameOver) return;
      if (!gameActive || aiThinking) return;
      if (!hotseatMode && gameMode === 'single' && currentTurn !== playerColor) return;

      // Enforce turn ownership in Multiplayer, and in Single Player only block while AI auto-move timer is actively pending
      if (!hotseatMode && gameMode === 'multi' && currentTurn !== playerColor) return;
      if (!hotseatMode && !scriptedGameActive && gameMode === 'single' && currentTurn !== playerColor && aiTimer !== null) return;

      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(pointer, camera);

      const pieceMeshes = [];
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          if (boardState[r][c] && boardState[r][c].mesh) {
            pieceMeshes.push(boardState[r][c].mesh);
          }
        }
      }

      const hits = raycaster.intersectObjects([...pieceMeshes, ...boardSquareMeshes], true);
      if (hits.length === 0) {
        if (preMoveHighlightTask) preMoveHighlightTask = null;
        clearSquareHighlights();
        selectedSquare = null;
        validMoves = [];
        return;
      }

      let clickedR = -1;
      let clickedC = -1;
      let obj = hits[0].object;
      while (obj) {
        if (obj.userData && obj.userData.piece) {
          clickedR = obj.userData.piece.r;
          clickedC = obj.userData.piece.c;
          break;
        }
        if (obj.userData && obj.userData.isSquare) {
          clickedR = obj.userData.r;
          clickedC = obj.userData.c;
          break;
        }
        obj = obj.parent;
      }

      if (clickedR === -1) return;

      // Büyücü Düellosu: büyü hedefi seçiliyorsa tıklama büyüyü yapar
      if (duelMode && duelState.targeting) {
        const spell = duelState.targeting;
        if (!duelCast(spell, clickedR, clickedC)) {
          duelState.targeting = null;
          emitDuelState();
        }
        showDuelTargets(null);
        return;
      }

      // Cancel any pending scripted pre-move highlight timer when the user manually interacts with the board
      if (preMoveHighlightTask) {
        preMoveHighlightTask = null;
      }

      if (selectedSquare) {
        const move = validMoves.find(
          (m) =>
            (m.r === clickedR && m.c === clickedC) ||
            (m.castle && m.r === clickedR && m.rookFromC === clickedC)
        );
        if (move) {
          const mover = boardState[selectedSquare.r][selectedSquare.c];
          if (mover && mover.type === 'pawn' && (move.r === 0 || move.r === 7)) {
            // Terfi: oyuncuya hangi taşa terfi edeceğini sor
            pendingPromotion = { fromR: selectedSquare.r, fromC: selectedSquare.c, toR: move.r, toC: move.c, color: mover.color };
            emitGameEvent('cm:promotion-request', { ...pendingPromotion });
            return;
          }
          executeChessMove(selectedSquare.r, selectedSquare.c, move.r, move.c, variantRules() ? { castle: Boolean(move.castle) } : {});
          return;
        }
      }

      const clickedPiece = boardState[clickedR][clickedC];
      if (clickedPiece && clickedPiece.color === currentTurn) {
        selectedSquare = { r: clickedR, c: clickedC };
        validMoves = getLegalMovesForPiece(clickedR, clickedC);
        showSquareHighlights(clickedR, clickedC, validMoves);
      } else {
        clearSquareHighlights();
        selectedSquare = null;
        validMoves = [];
      }
    });

    // =========================================================================
    // Multiplayer Room Synchronization (Same-Origin API + Static Site Fallback)
    // =========================================================================
    const CLOUD_MP_API_BASE = '';
    const isStaticHost =
      window.location.hostname.includes('zipline') ||
      window.location.hostname.includes('github.io') ||
      window.location.protocol === 'file:';

    let staticBroadcastChannel = null;
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        staticBroadcastChannel = new BroadcastChannel('cathedral_mate_mp_channel');
        staticBroadcastChannel.onmessage = (ev) => {
          const msg = ev.data;
          if (msg && msg.type === 'room_state' && msg.room && msg.room.code === roomCode) {
            applyRemoteRoomState(msg.room);
          }
        };
      }
    } catch (e) {}

    window.addEventListener('storage', (ev) => {
      if (ev.key === `cathedral_mate_room_${roomCode}` && ev.newValue) {
        try {
          applyRemoteRoomState(JSON.parse(ev.newValue));
        } catch (e) {}
      }
    });

    function getStaticRoom(code) {
      try {
        const raw = localStorage.getItem(`cathedral_mate_room_${code}`);
        return raw ? JSON.parse(raw) : null;
      } catch (e) {
        return null;
      }
    }

    function saveAndBroadcastStaticRoom(room) {
      try {
        localStorage.setItem(`cathedral_mate_room_${room.code}`, JSON.stringify(room));
      } catch (e) {}
      try {
        if (staticBroadcastChannel) {
          staticBroadcastChannel.postMessage({ type: 'room_state', room });
        }
      } catch (e) {}
    }

    function ensurePlayerToken() {
      if (!playerToken) {
        playerToken = 'tok_' + Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
        try {
          localStorage.setItem('cathedral_mate_token', playerToken);
        } catch (e) {}
      }
      return playerToken;
    }

    async function mpApiRequest(apiPath, options = {}) {
      const bases = isStaticHost
        ? (CLOUD_MP_API_BASE ? [CLOUD_MP_API_BASE] : [])
        : (CLOUD_MP_API_BASE ? ['', CLOUD_MP_API_BASE] : ['']);
      for (const base of bases) {
        try {
          const res = await fetch(`${base}${apiPath}`, options);
          if (res.ok) {
            const ct = res.headers.get('content-type') || '';
            if (ct.includes('application/json')) {
              return await res.json();
            }
          }
        } catch (e) {}
      }
      return null;
    }

    async function sendMultiplayerMove(movePayload) {
      if (!roomCode) return;
      // 1. Update static local/BroadcastChannel room store immediately
      const stRoom = getStaticRoom(roomCode);
      if (stRoom) {
        stRoom.moves = stRoom.moves || [];
        stRoom.moves.push({
          seq: stRoom.moves.length + 1,
          color: movePayload.color,
          from: movePayload.from,
          to: movePayload.to,
          promotion: movePayload.promotion || 'queen',
          ts: Date.now()
        });
        stRoom.turn = movePayload.color === 'w' ? 'b' : 'w';
        stRoom.updatedAt = Date.now();
        saveAndBroadcastStaticRoom(stRoom);
      }
      // 2. Also broadcast to cloud/local room API if reachable
      await mpApiRequest(`/api/rooms/${roomCode}/move`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(movePayload)
      });
    }

    function stopMultiplayerSync() {
      if (roomEventSource) {
        roomEventSource.close();
        roomEventSource = null;
      }
      if (roomPollTimer) {
        clearInterval(roomPollTimer);
        roomPollTimer = null;
      }
    }

    function applyRemoteRoomState(room) {
      if (!room) return;
      const statusEl = document.getElementById('hud-room-status');
      const bothReady = room.whiteJoined && room.blackJoined;
      if (statusEl) {
        statusEl.textContent = bothReady ? '2/2 Connected' : 'Waiting for Opponent';
      }
      const mpMsg = document.getElementById('mp-status-msg');
      if (mpMsg && roomCode) {
        mpMsg.textContent = bothReady
          ? `Both players connected to Room ${room.code}!`
          : `Room ${room.code} ready — waiting for second player to join...`;
      }

      if (room.resetCount > appliedResetCount) {
        appliedResetCount = room.resetCount;
        appliedMoveSeq = 0;
        resetChessBoard(false);
      }

      if (Array.isArray(room.moves) && room.moves.length > appliedMoveSeq) {
        const tryApplyNext = () => {
          if (isAnimatingMove) {
            setTimeout(tryApplyNext, 120);
            return;
          }
          if (appliedMoveSeq >= room.moves.length) return;
          const nextMove = room.moves[appliedMoveSeq];
          appliedMoveSeq = nextMove.seq || (appliedMoveSeq + 1);
          const pieceAtFrom = boardState[nextMove.from.r]?.[nextMove.from.c];
          if (pieceAtFrom) {
            executeChessMove(
              nextMove.from.r,
              nextMove.from.c,
              nextMove.to.r,
              nextMove.to.c,
              { fromRemote: true }
            );
          }
          if (appliedMoveSeq < room.moves.length) {
            setTimeout(tryApplyNext, 250);
          }
        };
        tryApplyNext();
      }
    }

    function startMultiplayerSync(code) {
      stopMultiplayerSync();
      roomCode = code;

      if (!isStaticHost) {
        try {
          roomEventSource = new EventSource(`/api/rooms/${code}/events`);
          roomEventSource.onmessage = (ev) => {
            try {
              const data = JSON.parse(ev.data);
              if (data.room) applyRemoteRoomState(data.room);
            } catch (e) {}
          };
        } catch (e) {}
      }

      roomPollTimer = setInterval(async () => {
        if (gameMode !== 'multi' || !roomCode) return;
        const data = await mpApiRequest(
          `/api/rooms/${roomCode}/state?playerToken=${encodeURIComponent(playerToken)}`
        );
        if (data && data.ok && data.room) {
          saveAndBroadcastStaticRoom(data.room);
          applyRemoteRoomState(data.room);
          return;
        }
        const stRoom = getStaticRoom(roomCode);
        if (stRoom) {
          applyRemoteRoomState(stRoom);
        }
      }, 1500);
    }

    async function createMultiplayerRoom(preferredColor) {
      const mpMsg = document.getElementById('mp-status-msg');
      mpMsg.textContent = 'Creating room...';
      ensurePlayerToken();

      let data = await mpApiRequest('/api/rooms/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ preferredColor, playerToken })
      });

      // Pure static fallback if neither local nor remote server is reachable
      if (!data || !data.ok) {
        const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
        let genCode = '';
        for (let i = 0; i < 4; i++) {
          genCode += chars[Math.floor(Math.random() * chars.length)];
        }
        const side = preferredColor === 'b' ? 'b' : 'w';
        const staticRoom = {
          code: genCode,
          status: 'waiting',
          whiteJoined: side === 'w',
          blackJoined: side === 'b',
          turn: 'w',
          moves: [],
          resetCount: 0,
          updatedAt: Date.now()
        };
        saveAndBroadcastStaticRoom(staticRoom);
        data = {
          ok: true,
          code: genCode,
          color: side,
          playerToken,
          room: staticRoom
        };
      } else if (data.room) {
        saveAndBroadcastStaticRoom(data.room);
      }

      playerToken = data.playerToken;
      try {
        localStorage.setItem('cathedral_mate_token', playerToken);
      } catch (e) {}
      scriptedGameActive = false;
      gameMode = 'multi';
      playerColor = data.color;
      roomCode = data.code;
      appliedMoveSeq = 0;
      appliedResetCount = data.room.resetCount || 0;

      document.getElementById('modal-room-code').textContent = roomCode;
      document.getElementById('room-created-panel').style.display = 'block';

      resetChessBoard(true);
      startMultiplayerSync(roomCode);
      applyRemoteRoomState(data.room);
      window.history.replaceState({}, '', `?room=${roomCode}`);
    }

    async function joinMultiplayerRoom(codeInput) {
      const code = String(codeInput || '').trim().toUpperCase();
      const mpMsg = document.getElementById('mp-status-msg');
      if (!code) {
        mpMsg.textContent = 'Please enter a 4-character Room Code.';
        return false;
      }
      mpMsg.textContent = `Joining room ${code}...`;
      ensurePlayerToken();

      let data = await mpApiRequest('/api/rooms/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, playerToken })
      });

      if (!data || !data.ok) {
        let stRoom = getStaticRoom(code);
        if (!stRoom) {
          stRoom = {
            code,
            status: 'playing',
            whiteJoined: true,
            blackJoined: true,
            turn: 'w',
            moves: [],
            resetCount: 0,
            updatedAt: Date.now()
          };
        } else {
          if (!stRoom.whiteJoined) stRoom.whiteJoined = true;
          else if (!stRoom.blackJoined) stRoom.blackJoined = true;
          stRoom.status = stRoom.whiteJoined && stRoom.blackJoined ? 'playing' : 'waiting';
          stRoom.updatedAt = Date.now();
        }
        const assignedColor = !stRoom.blackJoined ? 'w' : 'b';
        saveAndBroadcastStaticRoom(stRoom);
        data = {
          ok: true,
          code,
          color: assignedColor,
          playerToken,
          room: stRoom
        };
      } else if (data.room) {
        saveAndBroadcastStaticRoom(data.room);
      }

      playerToken = data.playerToken;
      try {
        localStorage.setItem('cathedral_mate_token', playerToken);
      } catch (e) {}
      scriptedGameActive = false;
      gameMode = 'multi';
      playerColor = data.color;
      roomCode = data.code;
      appliedMoveSeq = 0;
      appliedResetCount = data.room.resetCount || 0;

      resetChessBoard(true);
      startMultiplayerSync(roomCode);
      applyRemoteRoomState(data.room);
      window.history.replaceState({}, '', `?room=${roomCode}`);
      closeLobbyModal();
      return true;
    }

    // =========================================================================
    // Camera Presets & HUD Controls
    // =========================================================================
    const camButtons = [
      'btn-cam-player',
      'btn-cam-top',
      'btn-cam-side',
      'btn-cam-wide'
    ];

    function setActiveCamButton(activeId) {
      for (const id of camButtons) {
        const el = document.getElementById(id);
        if (el) el.classList.toggle('active', id === activeId);
      }
    }

    let playerCamSide = 'w';     // toggles 'w' (White) <-> 'b' (Black) on repeat click of Player Cam
    let overheadCamSide = 'w';   // toggles 'w' (White) <-> 'b' (Black) on repeat click of Overhead
    let sideCamSide = 'east';    // toggles 'east' (+X) <-> 'west' (-X) on repeat click of Side
    let cathedralWideSide = 'north'; // toggles 'north' (Rose Window) <-> 'south' (Narthex Triptych) on repeat click of Cathedral

    function setCameraPose(posArr, targetArr) {
      activeCamTransition = null;
      if (Array.isArray(posArr) && posArr.length === 3) {
        camera.position.set(posArr[0], posArr[1], posArr[2]);
      }
      if (Array.isArray(targetArr) && targetArr.length === 3) {
        orbitControls.target.set(targetArr[0], targetArr[1], targetArr[2]);
      }
      enforceCathedralBoundsAndSolidColumns(null, camera.position, orbitControls.target);
      flushOrbitControlsDamping();
    }

    function setCameraPreset(preset) {
      if (preset === 'player') {
        const wasPlayerActive = document.getElementById('btn-cam-player')?.classList.contains('active');
        if (wasPlayerActive) {
          playerCamSide = playerCamSide === 'w' ? 'b' : 'w';
        } else {
          playerCamSide = playerColor === 'b' ? 'b' : 'w';
        }
        setActiveCamButton('btn-cam-player');
        setCameraForSide(playerCamSide, false);
      } else if (preset === 'top') {
        const wasTopActive = document.getElementById('btn-cam-top')?.classList.contains('active');
        if (wasTopActive) {
          overheadCamSide = overheadCamSide === 'w' ? 'b' : 'w';
        } else {
          overheadCamSide = playerColor === 'b' ? 'b' : 'w';
        }
        setActiveCamButton('btn-cam-top');
        const zSign = overheadCamSide === 'b' ? -1 : 1;
        smoothCameraTo(new THREE.Vector3(0, 6.85, zSign * 3.65), new THREE.Vector3(0, 0.78, 0), 0.75);
      } else if (preset === 'side') {
        const wasSideActive = document.getElementById('btn-cam-side')?.classList.contains('active');
        if (wasSideActive) {
          sideCamSide = sideCamSide === 'east' ? 'west' : 'east';
        } else {
          sideCamSide = 'east';
        }
        setActiveCamButton('btn-cam-side');
        const xSign = sideCamSide === 'west' ? -1 : 1;
        smoothCameraTo(new THREE.Vector3(xSign * 2.85, 1.85, 0), new THREE.Vector3(0, 0.84, 0), 0.75);
      } else if (preset === 'wide') {
        const wasWideActive = document.getElementById('btn-cam-wide')?.classList.contains('active');
        if (wasWideActive) {
          cathedralWideSide = cathedralWideSide === 'north' ? 'south' : 'north';
        } else {
          cathedralWideSide = playerColor === 'b' ? 'south' : 'north';
        }
        setActiveCamButton('btn-cam-wide');
        if (cathedralWideSide === 'south') {
          // Black's wide Cathedral perspective looking South toward the Narthex Triptych (chessboard centered in frame)
          smoothCameraTo(new THREE.Vector3(0, 2.55, -6.65), new THREE.Vector3(0, 1.95, 2.50), 0.85);
        } else {
          // White's wide Cathedral perspective looking North toward the Rose Window (chessboard centered in frame)
          smoothCameraTo(new THREE.Vector3(0, 2.55, 6.65), new THREE.Vector3(0, 1.95, -2.50), 0.85);
        }
      } else if (preset === 'white_backdrop') {
        smoothCameraTo(new THREE.Vector3(0, 2.35, -3.10), new THREE.Vector3(0, 2.20, 8.50), 0.85);
      } else if (preset === 'vaults') {
        smoothCameraTo(new THREE.Vector3(-1.60, 2.65, 3.20), new THREE.Vector3(2.20, 7.60, -9.50), 0.85);
      } else if (preset === 'side_windows') {
        smoothCameraTo(new THREE.Vector3(-1.40, 2.30, 0.60), new THREE.Vector3(5.20, 4.10, -5.80), 0.85);
      } else if (preset === 'back_windows') {
        smoothCameraTo(new THREE.Vector3(0, 3.40, -7.80), new THREE.Vector3(0, 4.60, -18.10), 0.85);
      } else if (preset === 'rear_windows') {
        smoothCameraTo(new THREE.Vector3(0, 3.40, 7.80), new THREE.Vector3(0, 4.60, 18.10), 0.85);
      }
    }

    document.getElementById('btn-cam-player')?.addEventListener('click', () => setCameraPreset('player'));
    document.getElementById('btn-cam-top')?.addEventListener('click', () => setCameraPreset('top'));
    document.getElementById('btn-cam-side')?.addEventListener('click', () => setCameraPreset('side'));
    document.getElementById('btn-cam-wide')?.addEventListener('click', () => setCameraPreset('wide'));
    document.getElementById('btn-hide-ui')?.addEventListener('click', () => toggleUI());

    document.getElementById('btn-script-modal')?.addEventListener('click', () => openLobbyModal('script'));
    document.getElementById('btn-script-prev')?.addEventListener('click', () => stepScriptBackward());
    document.getElementById('btn-script-next')?.addEventListener('click', () => stepScriptForward());

    document.getElementById('btn-ai-move')?.addEventListener('click', () => {
      requestHint();
    });

    document.getElementById('btn-reset-legacy')?.addEventListener('click', async () => {
      if (gameMode === 'multi' && roomCode) {
        const stRoom = getStaticRoom(roomCode);
        if (stRoom) {
          stRoom.moves = [];
          stRoom.turn = 'w';
          stRoom.resetCount = (stRoom.resetCount || 0) + 1;
          stRoom.updatedAt = Date.now();
          saveAndBroadcastStaticRoom(stRoom);
          applyRemoteRoomState(stRoom);
        }
        await mpApiRequest(`/api/rooms/${roomCode}/reset`, { method: 'POST' });
      } else {
        resetChessBoard(true, false);
      }
    });

    // =========================================================================
    // Lobby & Director Script Modal Interactions
    // =========================================================================
    const lobbyModal = document.getElementById('lobby-modal');
    let selectedSpColor = 'w';
    let selectedMpColor = 'w';

    function openLobbyModal(tab = null) {
      lobbyModal?.classList.add('open');
      if (tab === 'multi') switchLobbyTab('multi');
      else if (tab === 'script') switchLobbyTab('script');
      else if (tab === 'single') switchLobbyTab('single');
    }

    function closeLobbyModal() {
      lobbyModal?.classList.remove('open');
    }

    function switchLobbyTab(tab) {
      const isSingle = tab === 'single';
      const isMulti = tab === 'multi';
      const isScript = tab === 'script';
      document.getElementById('tab-single').classList.toggle('active', isSingle);
      document.getElementById('tab-multi').classList.toggle('active', isMulti);
      document.getElementById('tab-script').classList.toggle('active', isScript);
      document.getElementById('panel-single').style.display = isSingle ? 'block' : 'none';
      document.getElementById('panel-multi').style.display = isMulti ? 'block' : 'none';
      document.getElementById('panel-script').style.display = isScript ? 'block' : 'none';
    }

    document.getElementById('btn-lobby')?.addEventListener('click', () => openLobbyModal());
    document.getElementById('btn-close-lobby')?.addEventListener('click', closeLobbyModal);
    document.getElementById('tab-single')?.addEventListener('click', () => switchLobbyTab('single'));
    document.getElementById('tab-multi')?.addEventListener('click', () => switchLobbyTab('multi'));
    document.getElementById('tab-script')?.addEventListener('click', () => switchLobbyTab('script'));

    document.getElementById('btn-preset-scandi')?.addEventListener('click', () => {
      document.getElementById('input-notation').value = DEFAULT_DIRECTOR_NOTATION;
    });
    document.getElementById('btn-preset-italian')?.addEventListener('click', () => {
      document.getElementById('input-notation').value =
        '1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. c3 Nf6 5. d4 exd4 6. cxd4 Bb4+';
    });
    document.getElementById('btn-preset-scholar')?.addEventListener('click', () => {
      document.getElementById('input-notation').value =
        '1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7#';
    });

    document.getElementById('btn-load-notation')?.addEventListener('click', () => {
      const val = document.getElementById('input-notation').value;
      const res = loadNotationScript(val, { orientCamera: false });
      if (res.ok) {
        closeLobbyModal();
      } else {
        document.getElementById('script-status-msg').textContent =
          'Could not parse notation. Please enter valid PGN/SAN (e.g. 1. e4 e5 2. Nf3 Nc6) or UCI.';
      }
    });

    document.getElementById('pick-sp-white')?.addEventListener('click', () => {
      selectedSpColor = 'w';
      document.getElementById('pick-sp-white').classList.add('selected');
      document.getElementById('pick-sp-black').classList.remove('selected');
    });
    document.getElementById('pick-sp-black')?.addEventListener('click', () => {
      selectedSpColor = 'b';
      document.getElementById('pick-sp-black').classList.add('selected');
      document.getElementById('pick-sp-white').classList.remove('selected');
    });

    document.getElementById('btn-start-single')?.addEventListener('click', () => {
      stopMultiplayerSync();
      scriptedGameActive = false;
      gameMode = 'single';
      roomCode = null;
      playerColor = selectedSpColor;
      window.history.replaceState({}, '', window.location.pathname);
      closeLobbyModal();
      resetChessBoard(true);
    });

    document.getElementById('pick-mp-white')?.addEventListener('click', () => {
      selectedMpColor = 'w';
      document.getElementById('pick-mp-white').classList.add('selected');
      document.getElementById('pick-mp-black').classList.remove('selected');
    });
    document.getElementById('pick-mp-black')?.addEventListener('click', () => {
      selectedMpColor = 'b';
      document.getElementById('pick-mp-black').classList.add('selected');
      document.getElementById('pick-mp-white').classList.remove('selected');
    });

    document.getElementById('btn-create-room')?.addEventListener('click', () => {
      createMultiplayerRoom(selectedMpColor);
    });

    document.getElementById('btn-enter-created-room')?.addEventListener('click', () => {
      closeLobbyModal();
    });

    document.getElementById('btn-copy-code')?.addEventListener('click', () => {
      if (!roomCode) return;
      navigator.clipboard?.writeText(roomCode);
      document.getElementById('mp-status-msg').textContent = `Copied room code ${roomCode}!`;
    });

    document.getElementById('btn-copy-link')?.addEventListener('click', () => {
      if (!roomCode) return;
      const inviteUrl = `${window.location.origin}${window.location.pathname}?room=${roomCode}`;
      navigator.clipboard?.writeText(inviteUrl);
      document.getElementById('mp-status-msg').textContent = 'Copied invite link to clipboard!';
    });

    document.getElementById('room-pill')?.addEventListener('click', () => {
      openLobbyModal('multi');
    });

    document.getElementById('btn-join-room')?.addEventListener('click', () => {
      const val = document.getElementById('input-room-code').value;
      joinMultiplayerRoom(val);
    });

    document.getElementById('input-room-code')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        joinMultiplayerRoom(e.target.value);
      }
    });

    document.getElementById('btn-checkmate-stepback')?.addEventListener('click', () => {
      stepScriptBackward();
    });
    document.getElementById('btn-checkmate-replay')?.addEventListener('click', () => {
      const defCol = checkmateState.defeatedColor || currentTurn;
      const winCol = checkmateState.winnerColor || (defCol === 'w' ? 'b' : 'w');
      triggerCheckmateSequence(defCol, winCol);
    });
    document.getElementById('btn-checkmate-newgame')?.addEventListener('click', () => {
      resetChessBoard(true, false);
    });
    document.getElementById('btn-checkmate-dismiss')?.addEventListener('click', () => {
      const overlay = document.getElementById('checkmate-overlay');
      if (overlay) overlay.classList.remove('visible');
      checkmateState.bannerVisible = false;
    });

    // =========================================================================
    // Programmatic API for Automated Verification & Camera Inspection
    // =========================================================================
    window.cathedralMate = {
      setCameraPreset,
      setCameraPose,
      setCameraLook: setCameraPose,
      setCameraKeySpeedPercent,
      setCameraRotSpeedPercent,
      setWallStoneLook,
      nextWallStoneLook,
      prevWallStoneLook,
      setFloorStoneLook,
      nextFloorStoneLook,
      prevFloorStoneLook,
      WALL_STONE_LOOKS,
      FLOOR_STONE_LOOKS,
      holdCameraKey: (code, down = true) => {
        if (down) heldCameraKeys.add(code);
        else heldCameraKeys.delete(code);
      },
      // dışarıdan hamle: izleyici ve sırası olmayan online oyuncu hamle yapamaz (uzak hamleler kuyruktan içeride oynatılır)
      executeChessMove: (fr, fc, tr, tc, opts) => {
        if (spectatorMode) return false;
        if (onlineMode && gameActive && boardState[fr] && boardState[fr][fc] && boardState[fr][fc].color !== playerColor) return false;
        return executeChessMove(fr, fc, tr, tc, opts);
      },
      triggerAIMoveNow,
      resetChessBoard,
      openLobbyModal,
      closeLobbyModal,
      toggleUI,
      loadNotation: (pgn, opts) => loadNotationScript(pgn, opts),
      stepScriptForward,
      stepScriptBackward,
      triggerCheckmateSequence,
      testColumnCollisionSlide: (startArr, endArr, steps = 20) => {
        activeCamTransition = null;
        camera.position.set(startArr[0], startArr[1], startArr[2]);
        const path = [];
        for (let i = 1; i <= steps; i++) {
          const u = i / steps;
          const prev = camera.position.clone();
          camera.position.set(
            startArr[0] + (endArr[0] - startArr[0]) * u,
            startArr[1] + (endArr[1] - startArr[1]) * u,
            startArr[2] + (endArr[2] - startArr[2]) * u
          );
          enforceCathedralBoundsAndSolidColumns(prev, camera.position, orbitControls.target);
          path.push(camera.position.toArray().map((v) => Number(v.toFixed(3))));
        }
        renderer.render(scene, camera);
        return path;
      },
      setSinglePlayerSide: (color) => {
        stopMultiplayerSync();
        scriptedGameActive = false;
        gameMode = 'single';
        playerColor = color === 'b' ? 'b' : 'w';
        resetChessBoard(true);
      },
      setupCustomScenario: (pieces, turn = 'w') => {
        stopMultiplayerSync();
        if (aiTimer) {
          clearTimeout(aiTimer);
          aiTimer = null;
        }
        activeMoveTweens.length = 0;
        isAnimatingMove = false;
        gameOver = false;
        scriptedGameActive = false;
        scriptDeviated = false;
        preMoveHighlightTask = null;
        clearCheckmateSequence();
        clearSquareHighlights();
        clearAllPieces();
        for (const p of pieces) {
          const inst = instantiatePiece(p.type, p.color, p.r, p.c);
          inst.hasMoved = Boolean(p.hasMoved);
          boardState[p.r][p.c] = inst;
        }
        currentTurn = turn;
        updateTurnUI();
        renderer.render(scene, camera);
      },
      triggerDemoCapture: () => {
        // Set up an immediate pawn capture (e4 x d5) and execute it
        resetChessBoard(true);
        // Move White e2->e4 and Black d7->d5 immediately on boardState, then animate White e4xd5
        const wp = boardState[6][4];
        boardState[6][4] = null;
        boardState[4][4] = wp;
        wp.r = 4; wp.c = 4;
        wp.mesh.position.copy(boardToWorld(4, 4));

        const bp = boardState[1][3];
        boardState[1][3] = null;
        boardState[3][3] = bp;
        bp.r = 3; bp.c = 3;
        bp.mesh.position.copy(boardToWorld(3, 3));

        currentTurn = 'w';
        return executeChessMove(4, 4, 3, 3);
      },
      getState: () => ({
        gameMode,
        scriptedGameActive,
        scriptDeviated,
        scriptMovesCount: scriptMoves.length,
        scriptCursor,
        moveHistoryCount: moveHistory.length,
        preMoveHighlightActive: Boolean(preMoveHighlightTask),
        selectedSquare,
        validMovesCount: validMoves.length,
        highlightMeshCount: squareHighlightsGroup.children.length,
        uiHidden: document.body.classList.contains('cinematic-ui-hidden'),
        playerColor,
        currentTurn,
        roomCode,
        isAnimatingMove,
        gameOver,
        checkmateState: { ...checkmateState },
        capturedByWhite,
        capturedByBlack,
        cameraPos: camera.position.toArray(),
        cameraTarget: orbitControls.target.toArray(),
        playerCamSide,
        overheadCamSide,
        sideCamSide,
        cathedralWideSide,
        cameraKeySpeedPct,
        cameraRotSpeedPct,
        wallStoneLookIndex: currentWallStoneLookIdx,
        wallStoneLookName: WALL_STONE_LOOKS[currentWallStoneLookIdx]?.name || '',
        floorStoneLookIndex: currentFloorStoneLookIdx,
        floorStoneLookName: FLOOR_STONE_LOOKS[currentFloorStoneLookIdx]?.name || '',
        floorMaterialRoughness: cathedralFloorMats[0]?.roughness ?? null,
        floorMaterialMetalness: cathedralFloorMats[0]?.metalness ?? null,
        keyMoveVelocity: keyMoveVelocity.toArray().map((v) => Number(v.toFixed(4))),
        keyRotVelocity: {
          yaw: Number(keyRotVelocity.yaw.toFixed(4)),
          pitch: Number(keyRotVelocity.pitch.toFixed(4))
        },
        cathedralBounds: CATHEDRAL_BOUNDS,
        solidColumnsCount: CATHEDRAL_SOLID_PILLARS.filter((p) => p.isColumn).length,
        brazierPillars: CATHEDRAL_SOLID_PILLARS.filter((p) => !p.isColumn),
        telemetry: cameraTelemetry
      }),
      captureScreenshot: async (filename) => {
        renderer.render(scene, camera);
        const outCanvas = document.createElement('canvas');
        outCanvas.width = renderer.domElement.width;
        outCanvas.height = renderer.domElement.height;
        const ctx = outCanvas.getContext('2d');
        ctx.drawImage(renderer.domElement, 0, 0);

        const scale = outCanvas.width / window.innerWidth;

        // Draw Gothic Cathedral Checkmate Banner if active
        if (checkmateState.bannerVisible) {
          ctx.save();
          ctx.scale(scale, scale);
          const bw = 560;
          const bh = 168;
          const bx = (window.innerWidth - bw) / 2;
          const by = 84;

          ctx.fillStyle = 'rgba(10, 12, 20, 0.94)';
          ctx.strokeStyle = 'rgba(212, 175, 55, 0.88)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.roundRect(bx, by, bw, bh, 6);
          ctx.fill();
          ctx.stroke();

          ctx.strokeStyle = 'rgba(212, 175, 55, 0.38)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.roundRect(bx + 6, by + 6, bw - 12, bh - 12, 4);
          ctx.stroke();

          ctx.textAlign = 'center';
          ctx.fillStyle = 'rgba(212, 175, 55, 0.88)';
          ctx.font = '600 12px Georgia, serif';
          ctx.fillText('✦   SANCTUM JUDGMENT   ✦', window.innerWidth / 2, by + 28);

          ctx.fillStyle = '#f5d76e';
          ctx.font = '26px serif';
          const crownChar = checkmateState.winnerColor === 'b' ? '♚' : '♔';
          ctx.fillText(crownChar, window.innerWidth / 2, by + 56);

          ctx.fillStyle = '#f7e299';
          ctx.font = 'bold 40px Georgia, serif';
          ctx.fillText('C H E C K M A T E', window.innerWidth / 2, by + 102);

          ctx.strokeStyle = 'rgba(212, 175, 55, 0.65)';
          ctx.beginPath();
          ctx.moveTo(bx + 90, by + 116);
          ctx.lineTo(bx + bw - 90, by + 116);
          ctx.stroke();

          const subTxt =
            document.getElementById('checkmate-subtitle')?.textContent ||
            'WHITE TRIUMPHS • THE BLACK KING HAS FALLEN';
          ctx.fillStyle = '#f0ece1';
          ctx.font = 'bold 14px Georgia, serif';
          ctx.fillText(subTxt.toUpperCase(), window.innerWidth / 2, by + 142);
          ctx.restore();
        }

        // Only draw HUD summary bar if UI is NOT hidden by cinematic mode
        if (!document.body.classList.contains('cinematic-ui-hidden')) {
          ctx.save();
          ctx.scale(scale, scale);
          ctx.fillStyle = 'rgba(12, 15, 22, 0.82)';
          ctx.strokeStyle = 'rgba(212, 175, 55, 0.45)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.roundRect(16, 16, 520, 42, 10);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = '#d4af37';
          ctx.font = 'bold 13px Inter, sans-serif';
          ctx.fillText('CATHEDRAL MATE', 30, 42);

          const turnStr = document.getElementById('turn-text')?.textContent || '';
          const modeStr = document.getElementById('mode-badge')?.textContent || '';
          ctx.fillStyle = '#f0ece1';
          ctx.font = '600 13px Inter, sans-serif';
          ctx.fillText(`${turnStr}   |   ${modeStr}`, 155, 42);

          if (lobbyModal?.classList.contains('open')) {
            ctx.fillStyle = 'rgba(6, 8, 14, 0.72)';
            ctx.fillRect(0, 0, window.innerWidth, window.innerHeight);
            const cw = 440;
            const ch = 290;
            const cx = (window.innerWidth - cw) / 2;
            const cy = (window.innerHeight - ch) / 2;
            ctx.fillStyle = 'rgba(14, 17, 26, 0.96)';
            ctx.strokeStyle = '#d4af37';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.roundRect(cx, cy, cw, ch, 16);
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = '#d4af37';
            ctx.font = 'bold 18px Inter, sans-serif';
            ctx.fillText('MULTIPLAYER LOBBY • ROOM CODE', cx + 28, cy + 42);

            ctx.fillStyle = '#9aa0a6';
            ctx.font = '13px Inter, sans-serif';
            ctx.fillText('Share this 4-character Room Code with Player 2:', cx + 28, cy + 82);

            ctx.fillStyle = '#f5d76e';
            ctx.font = 'bold 38px monospace';
            ctx.fillText(roomCode || '----', cx + 150, cy + 138);

            ctx.fillStyle = '#4ea8de';
            ctx.font = '600 14px Inter, sans-serif';
            ctx.fillText('Create Room  •  Join Room by Code  •  Live Move Sync', cx + 42, cy + 195);

            ctx.fillStyle = '#f0ece1';
            ctx.font = '13px Inter, sans-serif';
            ctx.fillText(`Host Assigned: ${playerColor === 'w' ? 'White' : 'Black'}  |  Status: Waiting for Opponent`, cx + 48, cy + 240);
          }
          ctx.restore();
        }

        const dataUrl = outCanvas.toDataURL('image/png');
        const res = await fetch('/api/upload-screenshot', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ image: dataUrl, filename })
        });
        return res.json();
      }
    };

    // Test ve otomasyon için: sahneyi elle ilerletir (render=false ise çizmez, yalnızca mantığı yürütür)
    window.cathedralMate.stepBy = (seconds, steps = 24, render = true) => {
      const subDt = seconds / steps;
      for (let i = 0; i < steps; i++) {
        stepScene(subDt, false);
      }
      if (render) renderer.render(scene, camera);
    };


    // =========================================================================
    // Masaüstü sürümü API'si: menü, bot maçı, teslim, geri al, skinler
    // =========================================================================
    function setMenuCamera(kind = 'menu') {
      gameActive = false;
      const pose = kind === 'shop'
        ? { pos: new THREE.Vector3(0, 1.55, 1.75), target: new THREE.Vector3(0, 0.82, 0), speed: 0.55 }
        : { pos: new THREE.Vector3(2.2, 2.35, 3.1), target: new THREE.Vector3(0, 0.9, 0), speed: 0.32 };
      smoothCameraTo(pose.pos, pose.target, 1.4);
      orbitControls.autoRotate = true;
      orbitControls.autoRotateSpeed = pose.speed;
    }

    window.cathedralMate.enterMenu = (kind = 'menu') => {
      dropFilm();
      camera.clearViewOffset();
      aiRequestSeq++;
      onlineMode = false;
      spectatorMode = false;
      stopPuzzle();
      const wasVariantBoard = variant === 'chess960';
      cancelPremove();
      variant = 'standard';
      variantCastle = null;
      gameActive = false;
      updateVariantFx();
      duelMode = false;
      duelState = freshDuelState();
      showDuelTargets(null);
      hotseatMode = false;
      remoteMoveQueue.length = 0;
      aiThinking = false;
      gameActive = false;
      if (aiTimer) {
        clearTimeout(aiTimer);
        aiTimer = null;
      }
      if (isAnimatingMove || moveHistory.length > 0 || gameOver || wasVariantBoard) {
        // devam eden animasyonları bitirip tahtayı sıfırla
        activeMoveTweens.length = 0;
        isAnimatingMove = false;
        resetChessBoard(false, false);
      }
      updateCheckMarker(null);
      setMenuCamera(kind);
    };

    window.cathedralMate.startGame = ({ color = 'w', level = 4, cinematic = true, online = false, hotseat = false, duel = false, variant: v = 'standard', variant960: n960 = null, style = null, spectator = false } = {}) => {
      dropFilm();
      camera.clearViewOffset();
      botLevel = level;
      botStyle = style && typeof style === 'object' ? style : null;
      customStart = false;
      stopPuzzle();
      onlineMode = Boolean(online);
      const allowed = ['standard', 'chess960', 'koth', 'atomic', 'fog'];
      variant = !onlineMode && allowed.includes(v) ? v : 'standard';
      if (variant === 'chess960') {
        variant960 = Number.isInteger(n960) && n960 >= 0 && n960 < 960 ? n960 : Math.floor(Math.random() * 960);
        const back = chess960BackRank(variant960);
        variantCastle = { k: back.indexOf('king'), qr: back.indexOf('rook'), kr: back.lastIndexOf('rook') };
      } else {
        variant960 = 518;
        variantCastle = null;
      }
      duelMode = Boolean(duel) && variant === 'standard';
      spectatorMode = Boolean(spectator) && onlineMode;
      hotseatMode = Boolean(hotseat) && !onlineMode;
      remoteMoveQueue.length = 0;
      // Online maçta sinematik düello süreden yemesin: taş alma her zaman hızlı oynatılır
      cinematicCaptures = Boolean(cinematic) && !onlineMode;
      playerColor = color === 'b' ? 'b' : 'w';
      gameMode = 'single';
      scriptedGameActive = false;
      orbitControls.autoRotate = false;
      activeMoveTweens.length = 0;
      isAnimatingMove = false;
      gameActive = true;
      resetChessBoard(true, false);
    };

    window.cathedralMate.setCinematicCaptures = (v) => {
      cinematicCaptures = Boolean(v) && !onlineMode;
    };

    window.cathedralMate.setAnimSpeed = (mode) => {
      const next = mode === 'fast' || mode === 'instant' ? mode : 'cinematic';
      if (puzzle && puzzleSavedAnim !== null) {
        // bulmaca sürerken: ayar saklanır, bulmaca bitince uygulanır
        puzzleSavedAnim = next;
        animSpeedMode = next === 'cinematic' ? 'fast' : next;
        cinematicCaptures = false;
        return;
      }
      animSpeedMode = next;
      cinematicCaptures = animSpeedMode === 'cinematic' && !onlineMode;
    };

    // Grafik kalitesi: 'high' | 'medium' | 'low' (zayıf bilgisayarlar için)
    let graphicsQuality = 'high';
    // Akıcı Katedral: açıkken kareler geç kalırsa 3D çözünürlük kendiliğinden iner
    let smoothMode = false;
    let smoother = null;
    let lastFrameAt = 0;
    const resetResolution = () => {
      // Yüksek: tam çözünürlük. Orta: en fazla 1x. Düşük: %75
      const full =
        graphicsQuality === 'high' ? Math.min(window.devicePixelRatio, 2) : graphicsQuality === 'medium' ? Math.min(window.devicePixelRatio, 1) : 0.75;
      smoother = smoothMode ? createSmoother(full) : null;
      renderer.setPixelRatio(full);
      renderer.setSize(window.innerWidth, window.innerHeight);
    };
    window.cathedralMate.setSmoothMode = (v) => {
      if (Boolean(v) === smoothMode) return;
      smoothMode = Boolean(v);
      resetResolution();
    };
    window.cathedralMate.setGraphicsQuality = (q) => {
      const next = q === 'medium' || q === 'low' ? q : 'high';
      if (next === graphicsQuality) return;
      graphicsQuality = next;
      if (vitrayWindows) vitrayWindows.setQuality(next);
      // Yüksek: tam çözünürlük + yumuşak gölge. Orta: en fazla 1x çözünürlük + daha ucuz (sert kenarlı) gölge
      // filtresi, böylece 1x ekranlarda da fark eder. Düşük: %75 çözünürlük, gölge yok.
      resetResolution();
      const wantShadows = next !== 'low';
      const wantType = next === 'high' ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
      if (renderer.shadowMap.enabled !== wantShadows || renderer.shadowMap.type !== wantType) {
        renderer.shadowMap.enabled = wantShadows;
        renderer.shadowMap.type = wantType;
        scene.traverse((o) => {
          const mats = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
          for (const m of mats) m.needsUpdate = true;
        });
      }
      renderer.shadowMap.needsUpdate = true;
      if (venueParticles) venueParticles.visible = next !== 'low';
    };

    window.cathedralMate.setAtmosphere = (v) => {
      atmosphereEnabled = Boolean(v);
    };

    // Zafer Vitrayları: profildeki maçları pencerelere tak, kamerayı pencereye ya da tahtaya çevir
    window.cathedralMate.setVitrays = (map) => vitrayWindows?.set(map);
    window.cathedralMate.revealVitray = (key, seconds = 3.4) => Boolean(vitrayWindows?.reveal(key, seconds));
    window.cathedralMate.finishVitray = () => vitrayWindows?.finishReveal();
    // right/bottom: ekranın arayüzle kaplı kısmı (px); pencere kalan boş alana ortalanır
    window.cathedralMate.focusVitray = (key, seconds = 1.4, right = 0, bottom = 0) => {
      const W = window.innerWidth, H = window.innerHeight;
      const pose = vitrayWindows?.pose(key, camera, 1 - right / W, 1 - bottom / H);
      if (!pose) return false;
      camera.setViewOffset(W, H, right / 2, bottom / 2, W, H);
      orbitControls.autoRotate = false;
      smoothCameraTo(pose.pos, pose.target, seconds);
      return true;
    };
    window.cathedralMate.focusBoard = () => {
      camera.clearViewOffset();
      setCameraForSide(playerColor);
    };
    // Emanetler: kazanılan Ölümsüz Maçlar'ın 3D nesneleri, tahtanın arkasında kaide üstünde
    // [x, z, dönüş]: dördü beyazın, ikisi siyahın karşısında
    const RELIC_SPOTS = {
      opera: [2.05, -2.9, -0.45],
      reti: [-2.05, -2.9, 0.45],
      kingwalk: [3.1, -1.95, -0.8],
      immortal: [-3.1, -1.95, 0.8],
      century: [-2.05, 2.9, Math.PI - 0.45],
      evergreen: [2.05, 2.9, Math.PI + 0.45]
    };
    const relics = {};
    window.cathedralMate.setRelics = (won) => {
      for (const id of RELIC_IDS) {
        if (won[id] && !relics[id]) {
          const [x, z, ry] = RELIC_SPOTS[id];
          relics[id] = buildRelic(THREE, id);
          relics[id].position.set(x, 0, z);
          relics[id].rotation.y = ry;
          scene.add(relics[id]);
        }
        if (relics[id]) relics[id].visible = Boolean(won[id]);
      }
      renderer.shadowMap.needsUpdate = true;
    };
    window.cathedralMate.focusRelic = (id, seconds = 1.8) => {
      const relic = relics[id];
      if (!relic) return false;
      const target = relic.localToWorld(new THREE.Vector3(0, 0.9, 0));
      const pos = relic.localToWorld(new THREE.Vector3(-0.3, 1.45, 1.85));
      clearCheckmateSequence();
      orbitControls.autoRotate = false;
      smoothCameraTo(pos, target, seconds);
      return true;
    };
    // Hazine Odası: yalnızca ekranı açıkken sahnede durur, maçlarda çizilmez
    let treasury = null;
    let treasurySpots = {};
    let treasuryEnv = null;
    let treasuryKey = '';
    let treasuryOpen = false;
    window.cathedralMate.closeTreasury = () => {
      treasuryOpen = false;
      if (treasury) treasury.visible = false;
      renderer.shadowMap.needsUpdate = true;
    };
    const dropTreasury = () => {
      if (!treasury) return;
      scene.remove(treasury);
      treasury.traverse((o) => {
        if (!o.isMesh) return;
        o.geometry.dispose();
        o.material.map?.dispose();
        o.material.dispose();
      });
      treasury = null;
    };
    window.cathedralMate.openTreasury = (list, won, labels, onReady) => {
      treasuryOpen = true;
      treasurySpots = treasuryLayout(list);
      const key = JSON.stringify([Object.keys(won).sort(), labels]);
      if (key === treasuryKey) {
        if (treasury?.parent) {
          treasury.visible = true;
          onReady();
        }
        renderer.shadowMap.needsUpdate = true;
        return treasuryWalk(list);
      }
      dropTreasury();
      treasuryKey = key;
      // Panel önce çizilsin, oda ardından kurulsun
      setTimeout(() => {
        if (treasuryKey !== key) return;
        // Metallerin yansıtacağı ortam; yalnızca odanın malzemeleri kullanır
        if (!treasuryEnv) {
          const pmrem = new THREE.PMREMGenerator(renderer);
          treasuryEnv = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
          pmrem.dispose();
        }
        const room = (treasury = buildTreasury(THREE, list, won, labels, treasuryEnv));
        room.visible = false;
        // Gölgelendiriciler arka planda derlenir; oda hazır olunca görünür, ekran donmaz
        renderer.compileAsync(room, camera, scene).then(() => {
          if (treasury !== room) return;
          room.visible = treasuryOpen;
          scene.add(room);
          renderer.shadowMap.needsUpdate = true;
          onReady();
        });
      }, 60);
      return treasuryWalk(list);
    };
    // id null: bütün oda. right: ekranın panelle kaplı kısmı (px)
    window.cathedralMate.focusTrophy = (id, right = 0) => {
      const W = window.innerWidth, H = window.innerHeight;
      camera.setViewOffset(W, H, right / 2, 0, W, H);
      clearCheckmateSequence();
      orbitControls.autoRotate = false;
      if (!id) return smoothCameraTo(new THREE.Vector3(0, 2.7, -5.6), new THREE.Vector3(0, 1.0, -13), 1.8);
      const [x, z, ry, h] = treasurySpots[id];
      const at = (d, y) => new THREE.Vector3(x + Math.sin(ry) * d, y, z + Math.cos(ry) * d);
      smoothCameraTo(at(1.5, h + 0.5), at(0, h + 0.14), 1.3);
    };
    // Ekrandaki noktaya en yakın kupa
    window.cathedralMate.pickTrophy = (px, py) => {
      const W = window.innerWidth, H = window.innerHeight;
      let best = null;
      let bestD = 1;
      for (const [id, [x, z, , h]] of Object.entries(treasurySpots)) {
        const mid = new THREE.Vector3(x, h + 0.2, z);
        const size = (H * 0.32) / Math.max(0.5, camera.position.distanceTo(mid));
        const p = mid.project(camera);
        if (p.z > 1) continue;
        const d = Math.hypot((p.x + 1) * W / 2 - px, (1 - p.y) * H / 2 - py) / size;
        if (d < bestD) [best, bestD] = [id, d];
      }
      return best;
    };
    window.cathedralMate.getVitrayState = () => (vitrayWindows ? vitrayWindows.state() : null);

    window.cathedralMate.resign = () => {
      if (!gameActive || gameOver) return false;
      gameOver = true;
      aiRequestSeq++;
      const loser = hotseatMode ? currentTurn : playerColor;
      emitResultOnce({ result: loser === 'w' ? 'b' : 'w', reason: 'resign' });
      return true;
    };

    window.cathedralMate.takeback = () => {
      if (!gameActive || gameOver || isAnimatingMove || aiThinking || onlineMode) return false;
      if (moveHistory.length === 0) return false;
      let steps = hotseatMode ? 1 : currentTurn === playerColor ? 2 : 1;
      steps = Math.min(steps, moveHistory.length);
      let entry = null;
      for (let i = 0; i < steps; i++) {
        entry = moveHistory.pop();
        positionKeys.pop();
        halfmoveClock = halfmoveHistory.length ? halfmoveHistory.pop() : 0;
      }
      aiRequestSeq++;
      lastCheckKey = '__undo__';
      cancelPremove();
      restoreBoardSnapshot(entry.snapshot);
      emitGameEvent('cm:undo', { ply: moveHistory.length });
      maybeScheduleAIMove();
      return true;
    };

    window.cathedralMate.requestHint = requestHint;
    window.cathedralMate.runeBurst = (r, c) => spawnRuneBurst(r, c);
    window.cathedralMate.getPremove = () => (premove ? { ...premove } : premoveSel ? { sel: { ...premoveSel } } : null);
    window.cathedralMate.cancelPremove = cancelPremove;
    window.cathedralMate.premoveClick = (r, c) => handlePremoveClick(r == null ? null : { r, c });
    window.cathedralMate.getVariantState = () => ({ variant, variant960: variant === 'chess960' ? variant960 : null, castle: variantCastle });

    // =========================================================================
    // Bulmacalar (Lichess biçimi: FEN, rakibin ilk hamlesiyle başlar, çözüm UCI)
    // =========================================================================
    function sqUci(r, c) {
      return 'abcdefgh'[c] + (8 - r);
    }
    function uciSq(s) {
      return { r: 8 - Number(s[1]), c: 'abcdefgh'.indexOf(s[0]) };
    }
    // Bulmacada taş almalar sinematik düello sahnesiyle uzamasın: sinematik ayar bulmaca boyunca "Hızlı" olur
    let puzzleSavedAnim = null;
    function stopPuzzle() {
      puzzle = null;
      if (puzzleSavedAnim !== null) {
        animSpeedMode = puzzleSavedAnim;
        cinematicCaptures = animSpeedMode === 'cinematic';
        puzzleSavedAnim = null;
      }
      if (puzzleTimer) {
        clearTimeout(puzzleTimer);
        puzzleTimer = null;
      }
    }
    function playPuzzleAuto() {
      puzzleTimer = null;
      if (!puzzle || puzzle.done || puzzleAsks()) return;
      // Hamle, süren kamera geçişini keser: yavaş cihazda önce kameranın tahtaya varması beklenir
      if (isAnimatingMove || activeCamTransition) {
        puzzleTimer = setTimeout(playPuzzleAuto, 120);
        return;
      }
      const u = puzzle.moves[puzzle.idx];
      const a = uciSq(u.slice(0, 2));
      const b = uciSq(u.slice(2, 4));
      const promo = { q: 'queen', r: 'rook', b: 'bishop', n: 'knight' }[u[4]] || 'queen';
      if (!executeChessMove(a.r, a.c, b.r, b.c, { promotion: promo, puzzleAuto: true })) {
        console.warn('Bulmaca hamlesi oynanamadı', u);
        puzzle.done = true;
        emitGameEvent('cm:puzzle-error', { uci: u });
      }
    }
    function puzzleAfterMove() {
      if (!puzzle) return;
      puzzle.idx++;
      const solved = puzzle.idx >= puzzle.moves.length;
      emitGameEvent('cm:puzzle-progress', { idx: puzzle.idx, total: puzzle.moves.length, solved });
      if (solved) {
        puzzle.done = true;
        gameOver = true;
        const tt = document.getElementById('turn-text');
        if (tt && getAllLegalMoves(currentTurn).length > 0) tt.textContent = 'Bulmaca tamamlandı';
        return;
      }
      // Ölümsüz Maçlar'da sorular arasındaki hamleler çok; daha az beklenir
      if (!puzzleAsks() && !puzzle.revealing) puzzleTimer = setTimeout(playPuzzleAuto, puzzle.ask ? 160 : 520);
    }
    /**
     * Bulmacayı başlatır. cells: 8x8 taş dizisi, turn: ilk hamleyi yapacak (rakip) taraf,
     * castling: 'KQkq' biçimi, ep: geçerken alma karesi ya da null, moves: UCI çözüm (ilk hamle rakibin),
     * alts: son hamlede kabul edilen denk hamleler. ask: verilirse yalnızca bu sıradaki hamleler oyuncudan istenir,
     * color o zaman oyuncunun rengidir.
     */
    window.cathedralMate.startPuzzle = ({ cells, turn, castling = '', ep = null, moves, alts = [], ask = null, color = null }) => {
      if (!Array.isArray(moves) || moves.length < 2) return false;
      stopPuzzle();
      duelMode = false;
      variant = 'standard';
      variantCastle = null;
      duelState = freshDuelState();
      showDuelTargets(null);
      puzzleSavedAnim = animSpeedMode;
      if (animSpeedMode === 'cinematic') animSpeedMode = 'fast';
      cinematicCaptures = false;
      aiRequestSeq++;
      onlineMode = false;
      hotseatMode = false;
      remoteMoveQueue.length = 0;
      gameMode = 'single';
      scriptedGameActive = false;
      orbitControls.autoRotate = false;
      activeMoveTweens.length = 0;
      isAnimatingMove = false;
      playerColor = color || (turn === 'w' ? 'b' : 'w');
      gameActive = true;
      camera.clearViewOffset();
      puzzle = { moves: moves.slice(), alts, idx: 0, done: false, revealing: false, ask };
      resetChessBoard(true, false);
      clearAllPieces();
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const cell = cells[r][c];
          if (!cell) continue;
          const inst = instantiatePiece(cell.type, cell.color, r, c);
          let moved = true;
          if (cell.type === 'pawn') moved = r !== (cell.color === 'w' ? 6 : 1);
          else if (cell.type === 'king') moved = !(r === (cell.color === 'w' ? 7 : 0) && c === 4 && (cell.color === 'w' ? /[KQ]/ : /[kq]/).test(castling));
          else if (cell.type === 'rook') {
            const home = cell.color === 'w' ? 7 : 0;
            const flag = c === 7 ? 'K' : c === 0 ? 'Q' : '';
            moved = !(r === home && flag && castling.includes(cell.color === 'w' ? flag : flag.toLowerCase()));
          }
          inst.hasMoved = moved;
          boardState[r][c] = inst;
        }
      }
      currentTurn = turn === 'b' ? 'b' : 'w';
      enPassantTarget = ep;
      positionKeys = [positionKey(boardCells(), currentTurn, enPassantTarget)];
      renderer.shadowMap.needsUpdate = true;
      updateTurnUI();
      puzzleTimer = setTimeout(playPuzzleAuto, 900);
      return true;
    };
    // FEN/PGN'den gelen pozisyondan bota karşı ya da 2 kişi oyun (hasMoved bilgisi hücrelerde gelir)
    window.cathedralMate.startPosition = ({ cells, turn = 'w', ep = null, color = 'w', level = 4, cinematic = true, hotseat = false, halfmove = 0, style = null } = {}) => {
      if (!Array.isArray(cells) || cells.length !== 8) return false;
      botLevel = level;
      botStyle = style && typeof style === 'object' ? style : null;
      customStart = true;
      stopPuzzle();
      onlineMode = false;
      variant = 'standard';
      variantCastle = null;
      duelMode = false;
      hotseatMode = Boolean(hotseat);
      remoteMoveQueue.length = 0;
      cinematicCaptures = Boolean(cinematic);
      playerColor = color === 'b' ? 'b' : 'w';
      gameMode = 'single';
      scriptedGameActive = false;
      orbitControls.autoRotate = false;
      activeMoveTweens.length = 0;
      isAnimatingMove = false;
      gameActive = true;
      resetChessBoard(true, false);
      if (aiTimer) {
        clearTimeout(aiTimer);
        aiTimer = null;
      }
      clearAllPieces();
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const cell = cells[r] && cells[r][c];
          if (!cell) continue;
          const inst = instantiatePiece(cell.type, cell.color, r, c);
          inst.hasMoved = Boolean(cell.hasMoved);
          boardState[r][c] = inst;
        }
      }
      currentTurn = turn === 'b' ? 'b' : 'w';
      enPassantTarget = ep && typeof ep.r === 'number' ? { r: ep.r, c: ep.c } : null;
      halfmoveClock = Math.max(0, Number(halfmove) || 0);
      positionKeys = [positionKey(boardCells(), currentTurn, enPassantTarget)];
      updateVariantFx();
      renderer.shadowMap.needsUpdate = true;
      updateTurnUI();
      emitGameEvent('cm:reset', { playerColor, variant, custom: true });
      maybeScheduleAIMove();
      return true;
    };
    // İpucu: sıradaki çözüm hamlesinin taşı ve hedefi
    window.cathedralMate.puzzleHint = (showTarget = false) => {
      if (!puzzle || puzzle.done || !puzzleAsks() || isAnimatingMove) return null;
      const u = puzzle.moves[puzzle.idx];
      const a = uciSq(u.slice(0, 2));
      const b = uciSq(u.slice(2, 4));
      selectedSquare = { r: a.r, c: a.c };
      validMoves = getLegalMovesForPiece(a.r, a.c);
      showSquareHighlights(a.r, a.c, showTarget ? validMoves.filter((m) => m.r === b.r && m.c === b.c) : []);
      return u;
    };
    // Çözümü göster: kalan hamleler sırayla oynanır
    window.cathedralMate.puzzleReveal = () => {
      if (!puzzle || puzzle.done) return false;
      puzzle.revealing = true;
      const step = () => {
        puzzleTimer = null;
        if (!puzzle || puzzle.done) return;
        if (isAnimatingMove) {
          puzzleTimer = setTimeout(step, 120);
          return;
        }
        const u = puzzle.moves[puzzle.idx];
        const a = uciSq(u.slice(0, 2));
        const b = uciSq(u.slice(2, 4));
        const promo = { q: 'queen', r: 'rook', b: 'bishop', n: 'knight' }[u[4]] || 'queen';
        if (!executeChessMove(a.r, a.c, b.r, b.c, { promotion: promo, puzzleAuto: true })) {
          puzzle.done = true;
          return;
        }
        if (puzzle && !puzzle.done) puzzleTimer = setTimeout(step, 700);
      };
      if (puzzleTimer) clearTimeout(puzzleTimer);
      step();
      return true;
    };
    // Haklar bitti: tahta olduğu gibi kalır, hamle kabul edilmez
    window.cathedralMate.puzzleStop = () => {
      if (puzzle) puzzle.done = true;
    };
    window.cathedralMate.getPuzzleState = () => (puzzle ? { idx: puzzle.idx, total: puzzle.moves.length, done: puzzle.done, next: puzzle.done ? null : puzzle.moves[puzzle.idx] } : null);
    // Büyücü Düellosu arayüzü: büyü seç (hedef kareler parlar), tahtada hedefe tıkla
    window.cathedralMate.duelSelectSpell = (spell) => {
      if (!duelMode) return false;
      if (!spell || duelState.targeting === spell) {
        duelState.targeting = null;
        showDuelTargets(null);
        emitDuelState();
        return true;
      }
      if (!hotseatMode && currentTurn !== playerColor) return false;
      if (aiThinking || !duelCanCast(spell)) return false;
      duelState.targeting = spell;
      selectedSquare = null;
      validMoves = [];
      clearSquareHighlights();
      showDuelTargets(spell);
      emitDuelState();
      return true;
    };
    window.cathedralMate.duelCast = (spell, r, c) => {
      if (!duelMode || aiThinking || spectatorMode) return false;
      if (!hotseatMode && currentTurn !== playerColor) return false;
      const ok = duelCast(spell, r, c);
      if (ok) showDuelTargets(null);
      return ok;
    };
    window.cathedralMate.getDuelState = () => duelPublicState();

    // Online: rakibin hamlesi kuyruğa alınır, eldeki animasyon bitince oynatılır
    window.cathedralMate.applyRemoteMove = (fr, fc, tr, tc, promo, spell) => {
      if (!onlineMode) return false;
      remoteMoveQueue.push([fr, fc, tr, tc, promo || 'queen', spell || null]);
      return true;
    };
    // Online geri alma: silinen hamleler henüz kuyrukta bekliyorsa (oynatılmadıysa) kuyruktan atılır.
    // target = geri almadan sonra kalacak toplam yarım hamle sayısı
    window.cathedralMate.trimRemoteQueue = (target) => {
      if (!onlineMode) return 0;
      const keep = Math.max(0, (target | 0) - moveHistory.length);
      const dropped = Math.max(0, remoteMoveQueue.length - keep);
      if (dropped) remoteMoveQueue.length = keep;
      return dropped;
    };
    // Online geri alma (iki taraf onaylayınca) ve izleyici için: son k yarım hamleyi geri al
    window.cathedralMate.undoPlies = (k = 1) => {
      if (!gameActive || !onlineMode) return false;
      remoteMoveQueue.length = 0;
      activeMoveTweens.length = 0;
      isAnimatingMove = false;
      const steps = Math.min(Math.max(1, k | 0), moveHistory.length);
      if (!steps) return false;
      let entry = null;
      for (let i = 0; i < steps; i++) {
        entry = moveHistory.pop();
        positionKeys.pop();
        halfmoveClock = halfmoveHistory.length ? halfmoveHistory.pop() : 0;
      }
      aiRequestSeq++;
      lastCheckKey = '__undo__';
      cancelPremove();
      gameOver = false;
      resultEmitted = false;
      restoreBoardSnapshot(entry.snapshot);
      emitGameEvent('cm:undo', { ply: moveHistory.length });
      return true;
    };
    // Oyuncunun terfi seçimi (arayüzdeki seçim penceresinden)
    // Maç sonu analizi için: her hamleden önceki pozisyon + hamle, ve son pozisyon
    window.cathedralMate.getHistory = () => ({
      positions: moveHistory.map((h) => ({
        cells: h.snapshot.cells,
        turn: h.snapshot.currentTurn,
        ep: h.snapshot.enPassantTarget || null,
        move: h.move
      })),
      final: { cells: boardCells(), turn: currentTurn, ep: enPassantTarget }
    });
    // =========================================================================
    // Katedral Sineması: biten maç saklanır, sahneler tahtada yeniden oynanır, sonunda maç geri konur
    // =========================================================================
    function dropFilm() {
      if (!film) return;
      ({ animSpeedMode, cinematicCaptures } = film.saved);
      film = null;
    }
    window.cathedralMate.filmBegin = () => {
      if (film || (puzzle && !puzzle.done) || isAnimatingMove) return false;
      stopPuzzle();
      film = {
        saved: {
          snap: captureBoardSnapshot(), moveHistory, positionKeys, halfmoveHistory, halfmoveClock, resultEmitted,
          gameActive, onlineMode, hotseatMode, spectatorMode, customStart, botLevel, botStyle, animSpeedMode, cinematicCaptures
        },
        shot: null,
        onFrame: null
      };
      camera.clearViewOffset();
      return true;
    };
    window.cathedralMate.filmFrame = (cb) => {
      if (film) film.onFrame = cb;
    };
    window.cathedralMate.filmPosition = ({ cells, turn, ep }) => {
      if (!film) return;
      spectatorMode = false;
      animSpeedMode = 'cinematic';
      window.cathedralMate.startPosition({ cells, turn, ep, color: playerColor, hotseat: true });
      activeCamTransition = null;
    };
    // Hamleyi en az taşın kapattığı yönden çeken, yavaşça dönüp yaklaşan kamera. Hamle verilmezse tahtanın geneli
    window.cathedralMate.filmShot = (m) => {
      if (!film) return;
      if (!m) {
        film.shot = { x: 0, z: 0, az: playerColor === 'b' ? -Math.PI / 2 : Math.PI / 2, dist: 3, push: 0.4, height: 1.5, t: 0 };
        return;
      }
      const a = boardToWorld(m.fromR, m.fromC);
      const b = boardToWorld(m.toR, m.toC);
      const x = (a.x + b.x) / 2;
      const z = (a.z + b.z) / 2;
      const dist = 1.5 + Math.hypot(b.x - a.x, b.z - a.z) * 0.35;
      const heading = Math.atan2(b.z - a.z, b.x - a.x);
      let best = null;
      for (let i = 0; i < 16; i++) {
        const az = (i / 16) * Math.PI * 2;
        const dx = Math.cos(az);
        const dz = Math.sin(az);
        // Yandan bakış ve oyuncunun tarafı yeğlenir
        let cost = Math.abs(Math.cos(az - heading)) + (playerColor === 'b' ? dz : -dz) * 0.5;
        for (let r = 0; r < 8; r++) {
          for (let c = 0; c < 8; c++) {
            if (!boardState[r][c] || (r === m.fromR && c === m.fromC) || (r === m.toR && c === m.toC)) continue;
            const p = boardToWorld(r, c);
            const along = (p.x - x) * dx + (p.z - z) * dz;
            const off = Math.abs((p.x - x) * dz - (p.z - z) * dx);
            if (along > 0.1 && along < 0.9 && off < 0.3) cost += 0.8 * (1 - along);
          }
        }
        if (!best || cost < best.cost) best = { cost, az };
      }
      film.shot = { x, z, az: best.az, dist, push: 0.3, height: 1.05, t: 0 };
    };
    function updateFilmCamera(dt) {
      if (!film || !film.shot || checkmateState.active || (isAnimatingMove && captureCam)) return;
      const s = film.shot;
      s.t += dt;
      const az = s.az - 0.12 + s.t * 0.05;
      const dist = s.dist - s.push * (1 - Math.exp(-s.t / 3));
      camera.position.set(s.x + Math.cos(az) * dist, BOARD_SURFACE_Y + s.height, s.z + Math.sin(az) * dist);
      orbitControls.target.set(s.x, BOARD_SURFACE_Y + 0.18, s.z);
      camera.lookAt(orbitControls.target);
    }
    window.cathedralMate.filmEnd = () => {
      if (!film) return;
      const { snap, ...rest } = film.saved;
      film = null;
      resetChessBoard(false, false);
      restoreBoardSnapshot(snap);
      ({
        moveHistory, positionKeys, halfmoveHistory, halfmoveClock, resultEmitted,
        gameActive, onlineMode, hotseatMode, spectatorMode, customStart, botLevel, botStyle, animSpeedMode, cinematicCaptures
      } = rest);
      setCameraForSide(playerColor);
      updateTurnUI();
    };
    window.cathedralMate.setCoordinates = (v) => {
      coordGroup.visible = Boolean(v);
    };
    window.cathedralMate.resolvePromotion = (type) => {
      const pp = pendingPromotion;
      pendingPromotion = null;
      if (!pp || type == null) {
        clearSquareHighlights();
        selectedSquare = null;
        validMoves = [];
        return false;
      }
      return executeChessMove(pp.fromR, pp.fromC, pp.toR, pp.toC, { promotion: type });
    };
    function processRemoteMoves() {
      if (!onlineMode || !gameActive || gameOver || isAnimatingMove || remoteMoveQueue.length === 0) return;
      const [fr, fc, tr, tc, promo, spell] = remoteMoveQueue.shift();
      // Online Büyücü Düellosu: rakibin büyüsü hamleden hemen önce uygulanır
      if (spell && duelMode && spell.s) duelCast(spell.s, spell.r, spell.c, currentTurn);
      if (!executeChessMove(fr, fc, tr, tc, { promotion: promo })) {
        console.warn('Online: rakip hamlesi uygulanamadı', fr, fc, tr, tc);
        emitGameEvent('cm:desync', { move: [fr, fc, tr, tc] });
      }
    }
    window.cathedralMate.endGameRemote = ({ result, reason }) => {
      // Film sırasında tahta maçın değil: biten maçın odasından gelen olaylar sahneleri durdurmasın
      if (film || !gameActive || resultEmitted) return false;
      gameOver = true;
      emitResultOnce({ result, reason });
      return true;
    };

    function hexToNum(v, fallback) {
      if (typeof v === 'number') return v;
      if (typeof v === 'string') return parseInt(v.replace('#', ''), 16);
      return fallback;
    }
    function applyMat(mat, def) {
      if (!mat || !def) return;
      mat.color.setHex(hexToNum(def.color, mat.color.getHex()));
      if (typeof def.roughness === 'number') mat.roughness = def.roughness;
      if (typeof def.metalness === 'number') mat.metalness = def.metalness;
      if (mat.emissive) {
        mat.emissive.setHex(hexToNum(def.emissive, 0x000000));
        mat.emissiveIntensity = typeof def.emissiveIntensity === 'number' ? def.emissiveIntensity : 1;
      }
      mat.needsUpdate = true;
    }
    window.cathedralMate.applySkin = ({ pieces, board } = {}) => {
      if (pieces) {
        applyMat(whitePieceMat, pieces.white);
        applyMat(blackPieceMat, pieces.black);
        setPiecePattern(whitePieceMat, pieces.white?.pattern);
        setPiecePattern(blackPieceMat, pieces.black?.pattern);
        applyMat(goldTrimMat, pieces.trim);
      }
      if (board) {
        applyMat(lightSqMat, board.light);
        applyMat(darkSqMat, board.dark);
        setBoardTheme(board.theme || null);
      }
      renderer.shadowMap.needsUpdate = true;
    };

    window.cathedralMate.getGameState = () => ({
      gameActive,
      gameOver,
      currentTurn,
      playerColor,
      ply: moveHistory.length,
      aiThinking,
      animating: isAnimatingMove,
      online: onlineMode,
      hotseat: hotseatMode,
      remoteQueue: remoteMoveQueue.length,
      resultEmitted,
      enPassantTarget,
      halfmove: halfmoveClock,
      pendingPromotion,
      annotations: annotations.size,
      cells: boardCells()
    });

    // =========================================================================
    // Tepkisel katedral: şahta meşaleler kızıla döner, oyun bitince ışık kısılır ve sis koyulaşır
    // =========================================================================
    let atmosphereEnabled = true;
    let moodCheck = 0;
    let moodEnd = 0;
    let MOOD_FOG_BASE = scene.fog ? scene.fog.density : 0.015;
    let MOOD_EXPOSURE_BASE = renderer.toneMappingExposure;
    const moodRed = new THREE.Color(0xff2a10);
    const moodTmp = new THREE.Color();
    let moodLightBase = brazierLights.map((l) => l.color.clone());
    let moodSpriteBase = brazierGlowSprites.map((sp) => sp.material.color.clone());
    // Alev shader'ları varlıklar yüklenince oluşur; temel renkleri ilk ihtiyaçta kaydedilir
    let moodFlameBase = [];
    let moodFlameSeen = 0;
    const moodFlameRed = { base: new THREE.Color(0.55, 0.03, 0.01), mid: new THREE.Color(1.0, 0.12, 0.03), tip: new THREE.Color(1.0, 0.35, 0.12) };
    let moodLastCheck = -1;
    let moodLastEnd = -1;

    function updateCathedralMood(dt) {
      const wantCheck = atmosphereEnabled && gameActive && checkMarker.visible && !gameOver ? 1 : 0;
      const wantEnd = atmosphereEnabled && gameActive && gameOver ? 1 : 0;
      const k = Math.min(1, dt * 2.2);
      moodCheck += (wantCheck - moodCheck) * k;
      moodEnd += (wantEnd - moodEnd) * Math.min(1, dt * 0.8);
      if (Math.abs(moodCheck - wantCheck) < 0.002) moodCheck = wantCheck;
      if (Math.abs(moodEnd - wantEnd) < 0.002) moodEnd = wantEnd;
      if (brazierFireUniforms.length !== moodFlameSeen) {
        // Yeni alev shader'ları: temel renkleri sakla (sadece sakin haldeyken, yoksa kızıl rengi temel sanırız)
        if (moodCheck === 0) {
          // yeni yüklenen alevler o anki mekânın rengini alır
          applyVenueFlames(brazierFireUniforms.slice(moodFlameSeen));
          moodFlameSeen = brazierFireUniforms.length;
          moodFlameBase = brazierFireUniforms
            .filter((u) => u.uBaseColor)
            .map((u) => ({ u, base: u.uBaseColor.value.clone(), mid: u.uMidColor.value.clone(), tip: u.uTipColor.value.clone() }));
          moodLastCheck = -1;
        }
      }
      // Değişmeyen karede renk hesaplarını atla
      if (moodCheck === moodLastCheck && moodEnd === moodLastEnd) return;
      moodLastCheck = moodCheck;
      moodLastEnd = moodEnd;
      const redMix = moodCheck * 0.6;
      for (let i = 0; i < brazierLights.length; i++) {
        brazierLights[i].color.copy(moodLightBase[i]).lerp(moodRed, redMix);
      }
      for (let i = 0; i < brazierGlowSprites.length; i++) {
        moodTmp.copy(moodSpriteBase[i]).lerp(moodRed, redMix);
        brazierGlowSprites[i].material.color.copy(moodTmp);
      }
      for (const f of moodFlameBase) {
        f.u.uBaseColor.value.copy(f.base).lerp(moodFlameRed.base, redMix * 0.8);
        f.u.uMidColor.value.copy(f.mid).lerp(moodFlameRed.mid, redMix * 0.8);
        f.u.uTipColor.value.copy(f.tip).lerp(moodFlameRed.tip, redMix * 0.8);
      }
      if (scene.fog) scene.fog.density = MOOD_FOG_BASE * (1 + 1.4 * moodEnd);
      renderer.toneMappingExposure = MOOD_EXPOSURE_BASE * (1 - 0.18 * moodEnd);
    }
    // =========================================================================
    // Mekânlar: Katedral (varsayılan), Buz Mabedi, Obsidyen Mahzen. Işık, sis, alev rengi ve
    // havada süzülen parçacıklarla değişir; aynı 3D yapı kullanılır, ek dosya yüklenmez.
    // =========================================================================
    const VENUES = {
      ice: {
        hemi: [0xcfe4ff, 0x16222e, 0.78], key: [0xe6f2ff, 2.3], rim: [0xbcd8ff, 0.8], fill: [0xd6e8ff, 0.5],
        windows: [0xbfe6ff, 1.2], north: 0xa8d8ff, south: 0xcfeaff, brazier: [0x5ab8ff, 1.0], sprite: 0x8fd0ff,
        flame: { base: [0.04, 0.22, 0.6], mid: [0.3, 0.72, 1.0], tip: [0.85, 0.96, 1.0] },
        bg: 0x0a1420, fog: [0x0f1c2a, 0.019], exposure: 1.3, env: 0.3,
        particles: { count: 700, color: 0xeaf6ff, size: 0.045, speed: -0.55, additive: false }
      },
      obsidian: {
        hemi: [0x6a3a4a, 0x080305, 0.42], key: [0xffb090, 1.7], rim: [0x8a4aff, 0.6], fill: [0xff8a60, 0.35],
        windows: [0x7b3cff, 0.7], north: 0x9a4cff, south: 0xff5a2a, brazier: [0xff4a12, 1.25], sprite: 0xff6a2a,
        flame: { base: [0.6, 0.05, 0.0], mid: [1.0, 0.3, 0.02], tip: [1.0, 0.75, 0.3] },
        bg: 0x070304, fog: [0x0c0506, 0.024], exposure: 1.12, env: 0.18,
        particles: { count: 420, color: 0xff7a2a, size: 0.04, speed: 0.42, additive: true }
      }
    };
    let venueId = 'cathedral';
    let venueOrig = null;
    let venueParticles = null;
    function captureVenueOrig() {
      if (venueOrig) return;
      venueOrig = {
        hemi: [hemiLight.color.clone(), hemiLight.groundColor.clone(), hemiLight.intensity],
        key: [keyLight.color.clone(), keyLight.intensity],
        rim: [rimLight.color.clone(), rimLight.intensity],
        fill: [southFillLight.color.clone(), southFillLight.intensity],
        windows: windowLights.map((l) => [l.color.clone(), l.intensity]),
        north: northWinLight.color.clone(),
        south: southWinLight.color.clone(),
        brazier: brazierLights.map((l) => [l.color.clone(), l.userData.baseIntensity]),
        sprite: brazierGlowSprites.map((sp) => sp.material.color.clone()),
        flames: new Map(),
        bg: scene.background.clone(),
        fog: scene.fog ? [scene.fog.color.clone(), scene.fog.density] : null,
        exposure: MOOD_EXPOSURE_BASE,
        env: 'environmentIntensity' in scene ? scene.environmentIntensity : null
      };
    }
    function applyVenueFlames(list) {
      if (!venueOrig) return;
      const v = VENUES[venueId];
      for (const u of list) {
        if (!u || !u.uBaseColor) continue;
        if (!venueOrig.flames.has(u)) venueOrig.flames.set(u, { base: u.uBaseColor.value.clone(), mid: u.uMidColor.value.clone(), tip: u.uTipColor.value.clone() });
        const o = venueOrig.flames.get(u);
        if (v) {
          u.uBaseColor.value.setRGB(...v.flame.base);
          u.uMidColor.value.setRGB(...v.flame.mid);
          u.uTipColor.value.setRGB(...v.flame.tip);
        } else {
          u.uBaseColor.value.copy(o.base);
          u.uMidColor.value.copy(o.mid);
          u.uTipColor.value.copy(o.tip);
        }
      }
    }
    let venueDotTex = null;
    function venueDotTexture() {
      if (venueDotTex) return venueDotTex;
      const c = document.createElement('canvas');
      c.width = c.height = 64;
      const g = c.getContext('2d');
      const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, 'rgba(255,255,255,1)');
      gr.addColorStop(0.35, 'rgba(255,255,255,0.7)');
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr;
      g.fillRect(0, 0, 64, 64);
      venueDotTex = new THREE.CanvasTexture(c);
      return venueDotTex;
    }
    function buildVenueParticles(cfg) {
      const n = cfg.count;
      const pos = new Float32Array(n * 3);
      const seed = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        pos[i * 3] = (Math.random() * 2 - 1) * 8;
        pos[i * 3 + 1] = Math.random() * 9;
        pos[i * 3 + 2] = (Math.random() * 2 - 1) * 10;
        seed[i] = Math.random() * Math.PI * 2;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const mat = new THREE.PointsMaterial({
        color: cfg.color,
        size: cfg.size,
        transparent: true,
        opacity: cfg.additive ? 0.85 : 0.75,
        depthWrite: false,
        blending: cfg.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
        map: venueDotTexture()
      });
      const pts = new THREE.Points(geo, mat);
      pts.frustumCulled = false;
      pts.userData = { seed, speed: cfg.speed };
      return pts;
    }
    function disposeVenueParticles() {
      if (!venueParticles) return;
      scene.remove(venueParticles);
      venueParticles.geometry.dispose();
      venueParticles.material.dispose();
      venueParticles = null;
    }
    function updateVenueParticles(dt) {
      if (!venueParticles || !venueParticles.visible) return;
      const pos = venueParticles.geometry.attributes.position;
      const { seed, speed } = venueParticles.userData;
      const a = pos.array;
      for (let i = 0; i < seed.length; i++) {
        const k = i * 3;
        a[k + 1] += speed * dt * (0.7 + 0.6 * ((seed[i] * 7.3) % 1));
        a[k] += Math.sin(elapsedTotal * 0.6 + seed[i]) * 0.12 * dt;
        a[k + 2] += Math.cos(elapsedTotal * 0.45 + seed[i]) * 0.1 * dt;
        if (a[k + 1] < 0) a[k + 1] += 9;
        else if (a[k + 1] > 9) a[k + 1] -= 9;
      }
      pos.needsUpdate = true;
    }
    function setVenue(id) {
      const next = VENUES[id] ? id : 'cathedral';
      captureVenueOrig();
      if (next === venueId && (next === 'cathedral' || venueParticles)) return venueId;
      venueId = next;
      const v = VENUES[next];
      const o = venueOrig;
      const col = (x) => new THREE.Color(x);
      hemiLight.color.copy(v ? col(v.hemi[0]) : o.hemi[0]);
      hemiLight.groundColor.copy(v ? col(v.hemi[1]) : o.hemi[1]);
      hemiLight.intensity = v ? v.hemi[2] : o.hemi[2];
      keyLight.color.copy(v ? col(v.key[0]) : o.key[0]);
      keyLight.intensity = v ? v.key[1] : o.key[1];
      rimLight.color.copy(v ? col(v.rim[0]) : o.rim[0]);
      rimLight.intensity = v ? v.rim[1] : o.rim[1];
      southFillLight.color.copy(v ? col(v.fill[0]) : o.fill[0]);
      southFillLight.intensity = v ? v.fill[1] : o.fill[1];
      windowLights.forEach((l, i) => {
        l.color.copy(v ? col(v.windows[0]) : o.windows[i][0]);
        l.intensity = v ? o.windows[i][1] * v.windows[1] : o.windows[i][1];
      });
      if (vitrayWindows) vitrayWindows.setTint(v ? col(v.windows[0]) : null);
      northWinLight.color.copy(v ? col(v.north) : o.north);
      southWinLight.color.copy(v ? col(v.south) : o.south);
      brazierLights.forEach((l, i) => {
        l.color.copy(v ? col(v.brazier[0]) : o.brazier[i][0]);
        l.userData.baseIntensity = v ? o.brazier[i][1] * v.brazier[1] : o.brazier[i][1];
      });
      brazierGlowSprites.forEach((sp, i) => sp.material.color.copy(v ? col(v.sprite) : o.sprite[i]));
      applyVenueFlames(brazierFireUniforms);
      scene.background.copy(v ? col(v.bg) : o.bg);
      if (scene.fog && o.fog) {
        scene.fog.color.copy(v ? col(v.fog[0]) : o.fog[0]);
        MOOD_FOG_BASE = v ? v.fog[1] : o.fog[1];
        scene.fog.density = MOOD_FOG_BASE;
      }
      MOOD_EXPOSURE_BASE = v ? v.exposure : o.exposure;
      renderer.toneMappingExposure = MOOD_EXPOSURE_BASE;
      if (o.env !== null) scene.environmentIntensity = v ? v.env : o.env;
      // tepkisel katedral yeni temel renklerden hesaplasın
      moodLightBase = brazierLights.map((l) => l.color.clone());
      moodSpriteBase = brazierGlowSprites.map((sp) => sp.material.color.clone());
      for (const f of moodFlameBase) {
        f.base.copy(f.u.uBaseColor.value);
        f.mid.copy(f.u.uMidColor.value);
        f.tip.copy(f.u.uTipColor.value);
      }
      moodLastCheck = -1;
      disposeVenueParticles();
      if (v && v.particles) {
        venueParticles = buildVenueParticles(v.particles);
        venueParticles.visible = graphicsQuality !== 'low';
        scene.add(venueParticles);
      }
      renderer.shadowMap.needsUpdate = true;
      return venueId;
    }
    window.cathedralMate.setVenue = setVenue;
    window.cathedralMate.getVenue = () => ({ id: venueId, particles: venueParticles ? venueParticles.geometry.attributes.position.count : 0, fog: scene.fog ? scene.fog.density : 0, brazier: brazierLights[0] ? brazierLights[0].color.getHex() : 0 });

    window.__cathedralMateMood = () => ({ check: moodCheck, end: moodEnd, fog: scene.fog ? scene.fog.density : 0, quality: graphicsQuality, anim: animSpeedMode });

    // =========================================================================
    // Main Animation Loop
    // =========================================================================
    let elapsedTotal = 0;
    function stepScene(dt, doRender = true) {
      elapsedTotal += dt;
      processRemoteMoves();
      updateDuelFx(dt);
      updateHintArrow(dt);
      updateRuneBursts(dt);
      updateVenueParticles(dt);
      if (vitrayWindows) vitrayWindows.update(dt);
      if (checkMarker.visible) {
        const pulse = 0.5 + 0.5 * Math.sin(elapsedTotal * 6.5);
        checkMarker.scale.setScalar(1 + pulse * 0.12);
        checkMarker.children[1].material.opacity = 0.55 + pulse * 0.45;
        checkLight.intensity = 0.6 + pulse * 1.4;
      }
      const prevCamPos = camera.position.clone();

      const moveDt = animSpeedMode === 'fast' && (isAnimatingMove || activeMoveTweens.length > 0) ? dt * FAST_ANIM_SCALE : dt;
      for (const mixer of activeMixers) {
        // Boştaki (Idle) taşlar normal hızda nefes alır; yürüyen/saldıran taş hamleyle aynı hızda oynar
        const p = mixer.__piece;
        mixer.update(moveDt !== dt && p && p.currentIsIdle === false ? moveDt : dt);
      }

      // Feature 3c: Advance pre-move piece selection & valid-squares highlight beat before executing scripted move
      if (preMoveHighlightTask && !isAnimatingMove) {
        preMoveHighlightTask.elapsedSim += dt;
        const wallElapsed = (performance.now() - preMoveHighlightTask.startWallMs) / 1000;
        if (
          preMoveHighlightTask.elapsedSim >= preMoveHighlightTask.duration ||
          wallElapsed >= preMoveHighlightTask.duration
        ) {
          const mv = preMoveHighlightTask.move;
          const fromScriptFlag = Boolean(preMoveHighlightTask.fromScript);
          preMoveHighlightTask = null;
          executeChessMove(mv.fromR, mv.fromC, mv.toR, mv.toC, { fromScript: fromScriptFlag });
        }
      }

      for (let i = activeMoveTweens.length - 1; i >= 0; i--) {
        const done = activeMoveTweens[i](moveDt);
        if (done) activeMoveTweens.splice(i, 1);
      }
      if (animSpeedMode === 'instant' && activeMoveTweens.length > 0) {
        // Anlık mod: kalan animasyonu sabit küçük adımlarla bu karede bitir (tween'ler küçük dt bekler)
        let guard = 0;
        while (activeMoveTweens.length > 0 && guard < 240) {
          guard++;
          for (let i = activeMoveTweens.length - 1; i >= 0; i--) {
            const done = activeMoveTweens[i](0.05);
            if (done) activeMoveTweens.splice(i, 1);
          }
        }
      }

      // Feature 4: Video-game style WASD + R/F camera translation AND Arrow-key camera rotation
      // with separate UI-configurable Move Speed & Rot Speed (both default 10%) and smooth ease-in / ease-out velocity damping
      if (!isAnimatingMove) {
        const moveSpeedScale = cameraKeySpeedPct / 100;
        const rotSpeedScale = cameraRotSpeedPct / 100;
        const maxMoveSpeed = 3.2 * moveSpeedScale; // 0.32 m/s at default 10%
        const maxVertSpeed = 2.6 * moveSpeedScale; // 0.26 m/s at default 10%
        const maxRotSpeed = 1.2 * rotSpeedScale;   // 0.12 rad/s at default 10%

        const forward = new THREE.Vector3().subVectors(orbitControls.target, camera.position);
        forward.y = 0;
        if (forward.lengthSq() < 1e-6) {
          camera.getWorldDirection(forward);
          forward.y = 0;
        }
        forward.normalize();
        const right = new THREE.Vector3(-forward.z, 0, forward.x).normalize();

        const horizDir = new THREE.Vector3(0, 0, 0);
        if (heldCameraKeys.has('KeyW')) horizDir.add(forward);
        if (heldCameraKeys.has('KeyS')) horizDir.sub(forward);
        if (heldCameraKeys.has('KeyD')) horizDir.add(right);
        if (heldCameraKeys.has('KeyA')) horizDir.sub(right);
        if (horizDir.lengthSq() > 1e-6) horizDir.normalize();

        const desiredMoveVel = horizDir.multiplyScalar(maxMoveSpeed);
        if (heldCameraKeys.has('KeyR')) desiredMoveVel.y += maxVertSpeed;
        if (heldCameraKeys.has('KeyF')) desiredMoveVel.y -= maxVertSpeed;

        let desiredYawVel = 0;
        let desiredPitchVel = 0;
        if (heldCameraKeys.has('ArrowLeft')) desiredYawVel += maxRotSpeed;
        if (heldCameraKeys.has('ArrowRight')) desiredYawVel -= maxRotSpeed;
        if (heldCameraKeys.has('ArrowUp')) desiredPitchVel += maxRotSpeed;
        if (heldCameraKeys.has('ArrowDown')) desiredPitchVel -= maxRotSpeed;

        // Smooth ease-in when keys are pressed and smooth ease-out when keys are released
        const easeAlpha = 1 - Math.exp(-Math.max(0.001, dt) * 7.5);
        keyMoveVelocity.lerp(desiredMoveVel, easeAlpha);
        keyRotVelocity.yaw += (desiredYawVel - keyRotVelocity.yaw) * easeAlpha;
        keyRotVelocity.pitch += (desiredPitchVel - keyRotVelocity.pitch) * easeAlpha;

        if (keyMoveVelocity.lengthSq() < 1e-8 && desiredMoveVel.lengthSq() === 0) {
          keyMoveVelocity.set(0, 0, 0);
        }
        if (Math.abs(keyRotVelocity.yaw) < 1e-5 && desiredYawVel === 0) keyRotVelocity.yaw = 0;
        if (Math.abs(keyRotVelocity.pitch) < 1e-5 && desiredPitchVel === 0) keyRotVelocity.pitch = 0;

        const hasActiveMove = keyMoveVelocity.lengthSq() > 0;
        const hasActiveRot = keyRotVelocity.yaw !== 0 || keyRotVelocity.pitch !== 0;

        if (hasActiveMove || hasActiveRot) {
          activeCamTransition = null;

          if (hasActiveMove) {
            const moveDelta = keyMoveVelocity.clone().multiplyScalar(dt);
            const beforeMovePos = camera.position.clone();
            camera.position.add(moveDelta);
            enforceCathedralBoundsAndSolidColumns(beforeMovePos, camera.position, orbitControls.target);
            const actualMoveDelta = camera.position.clone().sub(beforeMovePos);
            orbitControls.target.add(actualMoveDelta);
          }

          if (hasActiveRot) {
            const lookOffset = new THREE.Vector3().subVectors(orbitControls.target, camera.position);
            const dist = Math.max(0.5, lookOffset.length());
            const dir = lookOffset.normalize();
            let yaw = Math.atan2(dir.x, dir.z);
            let pitch = Math.asin(Math.max(-0.98, Math.min(0.98, dir.y)));

            yaw += keyRotVelocity.yaw * dt;
            pitch = Math.max(-1.35, Math.min(1.35, pitch + keyRotVelocity.pitch * dt));

            const cosP = Math.cos(pitch);
            const newOffset = new THREE.Vector3(
              Math.sin(yaw) * cosP * dist,
              Math.sin(pitch) * dist,
              Math.cos(yaw) * cosP * dist
            );
            orbitControls.target.copy(camera.position).add(newOffset);
          }

          if (heldCameraKeys.size > 0) {
            document
              .querySelectorAll('#btn-cam-player, #btn-cam-wide, #btn-cam-top, #btn-cam-side')
              .forEach((b) => b.classList.remove('active'));
          }
        }
      }

      if (activeCamTransition && !isAnimatingMove) {
        activeCamTransition.elapsed += dt;
        const u = Math.min(1, activeCamTransition.elapsed / activeCamTransition.duration);
        const ease = easeInOutCubic(u);
        camera.position.lerpVectors(activeCamTransition.startPos, activeCamTransition.endPos, ease);
        orbitControls.target.lerpVectors(activeCamTransition.startTarget, activeCamTransition.endTarget, ease);
        enforceCathedralBoundsAndSolidColumns(prevCamPos, camera.position, orbitControls.target);
        camera.lookAt(orbitControls.target);
        if (u >= 1) {
          activeCamTransition = null;
          flushOrbitControlsDamping();
        }
      } else if (orbitControls.enabled && !isAnimatingMove) {
        orbitControls.update();
        enforceCathedralBoundsAndSolidColumns(prevCamPos, camera.position, orbitControls.target);
        camera.lookAt(orbitControls.target);
      } else if (isAnimatingMove) {
        enforceCathedralBoundsAndSolidColumns(prevCamPos, camera.position, orbitControls.target);
        camera.lookAt(orbitControls.target);
      }

      if (impactFlashLight.intensity > 0) {
        impactFlashLight.intensity = Math.max(0, impactFlashLight.intensity - dt * 28);
      }

      for (let i = shatterDebris.length - 1; i >= 0; i--) {
        const d = shatterDebris[i];
        d.life -= dt;
        if (d.life <= 0) {
          scene.remove(d.mesh);
          shatterDebris.splice(i, 1);
          continue;
        }
        d.vel.y -= 9.8 * dt;
        d.mesh.position.addScaledVector(d.vel, dt);
        if (d.mesh.position.y < BOARD_SURFACE_Y + 0.03) {
          d.mesh.position.y = BOARD_SURFACE_Y + 0.03;
          d.vel.y *= -0.35;
          d.vel.x *= 0.72;
          d.vel.z *= 0.72;
        }
        // Bounce flying stone shards off intact pieces on the board so all statues feel solid
        if (d.mesh.position.y < BOARD_SURFACE_Y + 0.48) {
          for (let r = 0; r < 8; r++) {
            for (let c = 0; c < 8; c++) {
              const p = boardState[r][c];
              if (p && p.mesh) {
                const rx = d.mesh.position.x - p.mesh.position.x;
                const rz = d.mesh.position.z - p.mesh.position.z;
                const rDist = Math.hypot(rx, rz);
                if (rDist < 0.165 && rDist > 0.0001) {
                  const nx = rx / rDist;
                  const nz = rz / rDist;
                  d.mesh.position.x = p.mesh.position.x + nx * 0.165;
                  d.mesh.position.z = p.mesh.position.z + nz * 0.165;
                  const vn = d.vel.x * nx + d.vel.z * nz;
                  if (vn < 0) {
                    d.vel.x -= 1.55 * vn * nx;
                    d.vel.z -= 1.55 * vn * nz;
                  }
                }
              }
            }
          }
        }
        d.mesh.rotation.x += d.rotVel.x * dt;
        d.mesh.rotation.y += d.rotVel.y * dt;
        d.mesh.rotation.z += d.rotVel.z * dt;
        if (d.life < 0.5) {
          const s = Math.max(0.01, d.life * 2);
          d.mesh.scale.setScalar((d.baseScale || 0.036) * s);
        }
      }

      // Advance volumetric GLSL brazier flames & active warm firelight flicker
      for (let i = 0; i < brazierFireUniforms.length; i++) {
        brazierFireUniforms[i].uTime.value = elapsedTotal;
      }
      for (let i = 0; i < brazierGlowSprites.length; i++) {
        const sp = brazierGlowSprites[i];
        const baseOp = sp.userData.baseOpacity || 0.4;
        const seed = sp.userData.seed || 0;
        sp.material.opacity =
          baseOp +
          Math.sin(elapsedTotal * 5.2 + seed) * 0.045 +
          Math.cos(elapsedTotal * 8.4 + seed * 1.3) * 0.025;
      }
      updateCathedralMood(dt);
      for (let i = 0; i < brazierLights.length; i++) {
        const baseInt = brazierLights[i].userData.baseIntensity || 3.2;
        brazierLights[i].intensity =
          (baseInt +
            Math.sin(elapsedTotal * 5.6 + i * 1.7) * 0.28 +
            Math.cos(elapsedTotal * 9.1 + i) * 0.16) *
          (1 + 0.25 * moodCheck) *
          (1 - 0.3 * moodEnd);
      }

      if (isAnimatingMove || activeMoveTweens.length > 0 || shatterDebris.length > 0 || checkmateState.active) {
        renderer.shadowMap.needsUpdate = true;
      }

      updateFilmCamera(dt);
      if (doRender) {
        renderer.render(scene, camera);
        if (film && film.onFrame) film.onFrame(dt, renderer.domElement);
      }
    }

    let manualStepMode = false;
    window.cathedralMate.setManualStepMode = (v) => {
      manualStepMode = Boolean(v);
    };

    function animate() {
      if (!navigator.webdriver && !manualStepMode) {
        requestAnimationFrame(animate);
      }
      if (manualStepMode) return;
      const dt = Math.min(clock.getDelta(), 0.1);
      const now = performance.now();
      if (smoother && lastFrameAt && smoother.frame(now - lastFrameAt)) renderer.setPixelRatio(smoother.ratio);
      lastFrameAt = now;
      stepScene(dt || 0.016, true);
    }

    window.addEventListener('resize', () => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    });


    // Açılış: varlıkları yükle, tahtayı kur, menü kamerasına geç
    (async () => {
      await loadAllAssets();
      const params = new URLSearchParams(window.location.search);
      const urlSide = params.get('side');
      if (urlSide === 'b' || urlSide === 'black') {
        playerColor = 'b';
      }
      resetChessBoard(true, true);
      setMenuCamera('menu');
      if (navigator.webdriver) {
        window.cathedralMate.stepBy(0.9, 15);
      } else {
        animate();
      }
    })();
}
