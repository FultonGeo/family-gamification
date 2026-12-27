"use client";

import * as maplibregl from "maplibre-gl";
import * as THREE from "three";
import {
  normalizeHomeCustomization,
  normalizeHouseBlueprint,
  type HomeCustomization,
  type RoofStyle,
  type WallMaterial,
} from "./home-customizer";
import {
  groupMembersIntoHouseholds,
  type HouseholdPlacementOverride,
} from "./households";
import type { CircleMember } from "./types";

function makeWallMaterialTexture(
  baseColorHex: string,
  material: WallMaterial
): THREE.CanvasTexture | null {
  if (typeof document === "undefined" || material === "stucco") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.fillStyle = baseColorHex;
  ctx.fillRect(0, 0, 128, 128);

  if (material === "siding") {
    ctx.strokeStyle = "rgba(0,0,0,0.18)";
    ctx.lineWidth = 2;
    for (let y = 0; y < 128; y += 16) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(128, y);
      ctx.stroke();
    }
    ctx.strokeStyle = "rgba(255,255,255,0.12)";
    ctx.lineWidth = 1;
    for (let y = 2; y < 128; y += 16) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(128, y);
      ctx.stroke();
    }
  } else if (material === "brick") {
    ctx.strokeStyle = "rgba(235,228,218,0.55)";
    ctx.lineWidth = 2;
    for (let row = 0; row < 8; row++) {
      const y = row * 16;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(128, y);
      ctx.stroke();
      const offset = row % 2 === 0 ? 0 : 16;
      for (let x = offset; x < 128; x += 32) {
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x, y + 16);
        ctx.stroke();
      }
    }
  } else if (material === "stone") {
    ctx.strokeStyle = "rgba(0,0,0,0.22)";
    ctx.lineWidth = 2;
    for (let row = 0; row < 6; row++) {
      const y = row * 22;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(128, y);
      ctx.stroke();
      const off = (row % 2) * 18;
      for (let x = off; x < 128; x += 36) {
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x, y + 22);
        ctx.stroke();
      }
    }
  } else if (material === "wood") {
    ctx.strokeStyle = "rgba(0,0,0,0.28)";
    ctx.lineWidth = 3;
    for (let y = 0; y < 128; y += 20) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(128, y);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 1.5);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildRoofMesh(
  roofStyle: RoofStyle,
  width: number,
  depth: number,
  wallHeight: number,
  roofColor: string,
  trimColor: string
): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(roofColor),
    roughness: 0.72,
    metalness: 0.08,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(trimColor),
    roughness: 0.55,
  });

  const overhang = 0.85;
  const rw = width + overhang * 2;
  const rd = depth + overhang * 2;

  if (roofStyle === "flat") {
    const slab = new THREE.Mesh(new THREE.BoxGeometry(rw * 0.96, 0.55, rd * 0.96), mat);
    slab.position.y = wallHeight + 0.28;
    g.add(slab);

    const parapet = new THREE.Mesh(new THREE.BoxGeometry(rw, 0.45, rd), trimMat);
    parapet.position.y = wallHeight + 0.65;
    g.add(parapet);

    const inner = new THREE.Mesh(new THREE.BoxGeometry(rw - 0.9, 0.5, rd - 0.9), mat);
    inner.position.y = wallHeight + 0.68;
    g.add(inner);
    return g;
  }

  if (roofStyle === "hip") {
    const rh = Math.min(4.6, depth * 0.42);
    const geo = new THREE.ConeGeometry(Math.max(rw, rd) * 0.72, rh, 4);
    geo.rotateY(Math.PI / 4);
    geo.scale(rw / Math.max(rw, rd), 1, rd / Math.max(rw, rd));
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = wallHeight + rh / 2 - 0.1;
    g.add(mesh);
    return g;
  }

  if (roofStyle === "gambrel") {
    const shape = new THREE.Shape();
    shape.moveTo(-rw / 2, 0);
    shape.lineTo(-rw * 0.34, 2.3);
    shape.lineTo(0, 3.8);
    shape.lineTo(rw * 0.34, 2.3);
    shape.lineTo(rw / 2, 0);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: rd, bevelEnabled: false });
    geo.translate(0, wallHeight, -rd / 2);
    g.add(new THREE.Mesh(geo, mat));
    return g;
  }

  // Gable & A-frame (extruded triangular prism)
  const rh = roofStyle === "aframe" ? 6.2 : 3.4;
  const shape = new THREE.Shape();
  shape.moveTo(-rw / 2, 0);
  shape.lineTo(0, rh);
  shape.lineTo(rw / 2, 0);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: rd, bevelEnabled: false });
  geo.translate(0, wallHeight - 0.1, -rd / 2);
  g.add(new THREE.Mesh(geo, mat));
  return g;
}

function build3DHouseGroup(
  raw: Partial<HomeCustomization> | null | undefined,
  texturesToDispose: THREE.Texture[]
): THREE.Group {
  const c = normalizeHomeCustomization(raw);
  const bp = normalizeHouseBlueprint(c.blueprint, c.houseStyle);

  const root = new THREE.Group();
  // Rotate so Three.js Y-up stands vertically on MapLibre's Z-up mercator plane
  root.rotation.x = Math.PI / 2;

  // Inner pivot rotates the entire house around vertical Y axis to face the real street!
  // Local front door faces +Z (South when rotationDeg=180).
  const pivot = new THREE.Group();
  const bearingDeg = (((bp.rotationDeg ?? 180) % 360) + 360) % 360;
  pivot.rotation.y = ((180 - bearingDeg) * Math.PI) / 180;
  root.add(pivot);

  const isTreehouse = c.houseStyle === "treehouse";
  const hasGarage = bp.hasGarage && bp.garageSide !== "none";
  const garageOnLeft = hasGarage && bp.garageSide === "left";
  const garageOnRight = hasGarage && bp.garageSide === "right";

  // Emerald Parcel Lawn Pad + Golden Border
  const lotW = hasGarage ? 26 : 21;
  const lotD = 22;
  const lawn = new THREE.Mesh(
    new THREE.BoxGeometry(lotW, 0.35, lotD),
    new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.9 })
  );
  lawn.position.y = 0.18;
  pivot.add(lawn);

  const border = new THREE.Mesh(
    new THREE.BoxGeometry(lotW + 0.55, 0.24, lotD + 0.55),
    new THREE.MeshStandardMaterial({
      color: 0xfcd34d,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.38,
      roughness: 0.4,
    })
  );
  border.position.y = 0.12;
  pivot.add(border);

  // Main House Dimensions (in meters)
  const w = c.houseStyle === "villa" ? 13.5 : c.houseStyle === "townhouse" ? 8.6 : 11.4;
  const d = 9.2;
  const h = isTreehouse ? 4.4 : bp.stories === 3 ? 11.0 : bp.stories === 2 ? 8.0 : 5.0;
  const baseY = isTreehouse ? 3.8 : 0.35;
  const offsetX = garageOnLeft ? 3.0 : garageOnRight ? -3.0 : 0;

  if (isTreehouse) {
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(1.1, 1.5, 4.0, 8),
      new THREE.MeshStandardMaterial({ color: 0x6b3e26, roughness: 0.9 })
    );
    trunk.position.set(offsetX, 2.0, 0);
    pivot.add(trunk);
  }

  // Procedural wall material texture
  const wallTex = makeWallMaterialTexture(c.wallColor, bp.wallMaterial);
  if (wallTex) texturesToDispose.push(wallTex);
  const wallMat = new THREE.MeshStandardMaterial({
    color: wallTex ? 0xffffff : new THREE.Color(c.wallColor),
    map: wallTex || undefined,
    roughness: 0.78,
    metalness: 0.04,
  });

  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
  body.position.set(offsetX, baseY + h / 2, 0);
  pivot.add(body);

  // Roof
  const roofGroup = buildRoofMesh(bp.roofStyle, w, d, baseY + h, c.roofColor, bp.trimColor);
  roofGroup.position.x = offsetX;
  pivot.add(roofGroup);

  // Trim & Window Materials
  const trimMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(bp.trimColor || "#F8FAFC"),
    roughness: 0.5,
  });
  const winMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xfde047,
    emissiveIntensity: 0.85,
    roughness: 0.2,
  });
  const shutterMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(bp.shutterColor || "#1F2937"),
    roughness: 0.65,
  });

  // Helper to mount a framed glowing window on any wall
  const addWindow = (x: number, y: number, z: number, rotY: number) => {
    const wg = new THREE.Group();
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.85, 0.16), trimMat);
    const pane = new THREE.Mesh(new THREE.BoxGeometry(1.55, 1.5, 0.22), winMat);
    wg.add(frame, pane);
    if (bp.hasShutters) {
      const sL = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.85, 0.18), shutterMat);
      sL.position.x = -1.2;
      const sR = sL.clone();
      sR.position.x = 1.2;
      wg.add(sL, sR);
    }
    wg.position.set(x, y, z);
    wg.rotation.y = rotY;
    pivot.add(wg);
  };

  // Front Door
  const doorOffset =
    bp.doorPosition === "left" ? -w * 0.28 : bp.doorPosition === "right" ? w * 0.28 : 0;
  const doorX = offsetX + doorOffset;
  const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(2.1, 3.1, 0.18), trimMat);
  doorFrame.position.set(doorX, baseY + 1.55, d / 2 + 0.06);
  pivot.add(doorFrame);
  const doorMesh = new THREE.Mesh(
    new THREE.BoxGeometry(1.72, 2.8, 0.25),
    new THREE.MeshStandardMaterial({ color: new THREE.Color(c.doorColor), roughness: 0.5 })
  );
  doorMesh.position.set(doorX, baseY + 1.45, d / 2 + 0.08);
  pivot.add(doorMesh);

  // Sidewalk leading from front door
  const walk = new THREE.Mesh(
    new THREE.BoxGeometry(2.0, 0.08, 6.2),
    new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.85 })
  );
  walk.position.set(doorX, 0.39, d / 2 + 3.1);
  pivot.add(walk);

  // Front & Back windows per story
  const storyHeights =
    bp.stories === 3 ? [2.1, 5.4, 8.7] : bp.stories === 2 ? [2.1, 5.6] : [2.1];
  for (let s = 0; s < storyHeights.length; s++) {
    const wy = baseY + storyHeights[s];
    for (const wx of [-w * 0.32, 0, w * 0.32]) {
      // Avoid placing a ground-floor window over the front door
      if (!(s === 0 && Math.abs(wx - doorOffset) < 2.2)) {
        addWindow(offsetX + wx, wy, d / 2 + 0.06, 0);
      }
      addWindow(offsetX + wx, wy, -d / 2 - 0.06, Math.PI);
    }
    // Side windows
    addWindow(offsetX + w / 2 + 0.06, wy, 0, Math.PI / 2);
    addWindow(offsetX - w / 2 - 0.06, wy, 0, -Math.PI / 2);
  }

  // Front Porch
  if (bp.hasPorch) {
    const porchRoof = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.92, 0.32, 2.8),
      new THREE.MeshStandardMaterial({ color: new THREE.Color(c.roofColor), roughness: 0.7 })
    );
    porchRoof.position.set(offsetX, baseY + 3.5, d / 2 + 1.35);
    pivot.add(porchRoof);

    const porchDeck = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.9, 0.28, 2.6),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.85 })
    );
    porchDeck.position.set(offsetX, baseY + 0.14, d / 2 + 1.3);
    pivot.add(porchDeck);

    for (const px of [-w * 0.4, w * 0.4]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.32, 3.3, 0.32), trimMat);
      col.position.set(offsetX + px, baseY + 1.8, d / 2 + 2.4);
      pivot.add(col);
    }
  }

  // Chimney
  if (bp.hasChimney && !isTreehouse) {
    const chimney = new THREE.Mesh(
      new THREE.BoxGeometry(1.3, 3.6, 1.3),
      new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.85 })
    );
    chimney.position.set(offsetX + w * 0.34, baseY + h + 2.4, -d * 0.18);
    pivot.add(chimney);
  }

  // Attached 1- or 2-car Garage Wing
  let driveX = offsetX + w / 2 + 2.5;
  if (hasGarage) {
    const gw = bp.garageDoors === 2 ? 7.2 : 4.8;
    const gh = 4.2;
    const gd = 7.4;
    const gx = garageOnLeft ? offsetX - w / 2 - gw / 2 + 0.15 : offsetX + w / 2 + gw / 2 - 0.15;
    driveX = gx;

    const gBody = new THREE.Mesh(new THREE.BoxGeometry(gw, gh, gd), wallMat);
    gBody.position.set(gx, 0.35 + gh / 2, 0.5);
    pivot.add(gBody);

    const gRoof = buildRoofMesh("hip", gw, gd, 0.35 + gh, c.roofColor, bp.trimColor);
    gRoof.position.set(gx, 0, 0.5);
    pivot.add(gRoof);

    const doorCount = bp.garageDoors;
    const gdW = doorCount === 2 ? 2.85 : 3.2;
    const positions = doorCount === 2 ? [-1.65, 1.65] : [0];
    for (const dx of positions) {
      const gDoor = new THREE.Mesh(new THREE.BoxGeometry(gdW, 2.75, 0.2), trimMat);
      gDoor.position.set(gx + dx, 0.35 + 1.4, 0.5 + gd / 2 + 0.08);
      pivot.add(gDoor);

      const gGlass = new THREE.Mesh(new THREE.BoxGeometry(gdW - 0.35, 0.38, 0.24), winMat);
      gGlass.position.set(gx + dx, 0.35 + 2.35, 0.5 + gd / 2 + 0.1);
      pivot.add(gGlass);
    }
  }

  // Driveway slab
  const drive = new THREE.Mesh(
    new THREE.BoxGeometry(hasGarage ? (bp.garageDoors === 2 ? 7.0 : 4.6) : 3.8, 0.08, 6.4),
    new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.9 })
  );
  drive.position.set(driveX, 0.39, d / 2 + 2.6);
  pivot.add(drive);

  // Stylized 3D Vehicle in Driveway
  if (c.vehicle !== "none") {
    const carColor =
      c.vehicle === "sports"
        ? 0xec4899
        : c.vehicle === "pickup"
        ? 0x2563eb
        : c.vehicle === "convertible"
        ? 0xf59e0b
        : 0xe2e8f0;
    const car = new THREE.Group();
    const chassis = new THREE.Mesh(
      new THREE.BoxGeometry(2.1, 0.85, 4.0),
      new THREE.MeshStandardMaterial({ color: carColor, metalness: 0.45, roughness: 0.35 })
    );
    chassis.position.y = 0.65;
    const cabin = new THREE.Mesh(
      new THREE.BoxGeometry(1.85, 0.72, 2.1),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.25, metalness: 0.5 })
    );
    cabin.position.set(0, 1.32, -0.2);
    const hlMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xfde047,
      emissiveIntensity: 1.0,
    });
    const hlL = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.22, 0.14), hlMat);
    hlL.position.set(-0.65, 0.7, 2.02);
    const hlR = hlL.clone();
    hlR.position.x = 0.65;
    car.add(chassis, cabin, hlL, hlR);
    car.position.set(driveX, 0.42, d / 2 + 3.0);
    pivot.add(car);
  }

  // Stylized 3D Trees
  const addPine = (x: number, z: number) => {
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.3, 0.4, 1.8, 6),
      new THREE.MeshStandardMaterial({ color: 0x5c3a21 })
    );
    trunk.position.set(x, 1.2, z);
    const foliage = new THREE.Mesh(
      new THREE.ConeGeometry(1.8, 4.4, 7),
      new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.85 })
    );
    foliage.position.set(x, 3.6, z);
    pivot.add(trunk, foliage);
  };
  const addPalm = (x: number, z: number) => {
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.36, 4.5, 6),
      new THREE.MeshStandardMaterial({ color: 0x8d6e63 })
    );
    trunk.position.set(x, 2.5, z);
    const crown = new THREE.Mesh(
      new THREE.DodecahedronGeometry(1.5, 0),
      new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.8 })
    );
    crown.scale.set(1.2, 0.55, 1.2);
    crown.position.set(x, 4.8, z);
    pivot.add(trunk, crown);
  };

  if (c.yardItems.includes("palm")) {
    addPalm(garageOnLeft ? lotW / 2 - 2.4 : -lotW / 2 + 2.4, d / 2 + 1.8);
  }
  if (c.yardItems.includes("pine")) {
    addPine(garageOnRight ? -lotW / 2 + 2.4 : lotW / 2 - 2.4, -d / 2 + 1.2);
  }

  return root;
}

export type HousePlacementOverride = HouseholdPlacementOverride;

export function createHouses3DLayer(
  members: CircleMember[],
  placementOverride?: HousePlacementOverride | null
): maplibregl.CustomLayerInterface {
  const households = groupMembersIntoHouseholds(members, placementOverride);

  let mapInstance: maplibregl.Map | null = null;
  let renderer: THREE.WebGLRenderer | null = null;
  const camera = new THREE.Camera();
  const textures: THREE.Texture[] = [];

  const entries = households.map((h) => {
    const m = h.host;
    const mc = maplibregl.MercatorCoordinate.fromLngLat([h.lng, h.lat], 0);
    const meterScale = mc.meterInMercatorCoordinateUnits();
    const scene = new THREE.Scene();

    // Rich sunset-meets-Vice lighting so every roof slope & wall face reads cleanly in 3D
    const hemi = new THREE.HemisphereLight(0xfef3c7, 0x3b2d63, 1.15);
    const dir = new THREE.DirectionalLight(0xffedd5, 1.35);
    dir.position.set(35, 55, 45);
    const rim = new THREE.DirectionalLight(0xf472b6, 0.65);
    rim.position.set(-40, 25, -35);
    scene.add(hemi, dir, rim);

    const houseGroup = build3DHouseGroup(m.homeCustomization, textures);
    // Ensure Three.js never frustum-culls custom-projected meshes or backface-culls Y-flipped geometry
    houseGroup.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.frustumCulled = false;
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const mat of mats) {
          if (mat) mat.side = THREE.DoubleSide;
        }
      }
    });
    scene.add(houseGroup);

    const visualScale = meterScale * 1.35;
    const modelMatrix = new THREE.Matrix4()
      .makeTranslation(mc.x, mc.y, mc.z ?? 0)
      .scale(new THREE.Vector3(visualScale, -visualScale, visualScale));

    return { scene, modelMatrix };
  });

  const layer: maplibregl.CustomLayerInterface = {
    id: "custom-3d-houses",
    type: "custom",
    renderingMode: "3d",
    onAdd(map, gl) {
      mapInstance = map;
      renderer = new THREE.WebGLRenderer({
        canvas: map.getCanvas(),
        context: gl,
        antialias: true,
      });
      renderer.autoClear = false;
      renderer.outputColorSpace = THREE.SRGBColorSpace;
    },
    render(_gl, options) {
      if (!renderer || !mapInstance || entries.length === 0) return;
      if (mapInstance.getZoom() < 13.5) return;

      const rawMat =
        options.defaultProjectionData?.mainMatrix ?? options.modelViewProjectionMatrix;
      const mvp = new THREE.Matrix4().fromArray(
        Array.from(rawMat as ArrayLike<number>)
      );

      renderer.resetState();
      for (const entry of entries) {
        camera.projectionMatrix = mvp.clone().multiply(entry.modelMatrix);
        renderer.render(entry.scene, camera);
      }
    },
    onRemove() {
      for (const t of textures) t.dispose();
      textures.length = 0;
      for (const entry of entries) {
        entry.scene.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.geometry?.dispose();
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            for (const mat of mats) mat?.dispose();
          }
        });
      }
      renderer?.dispose();
      renderer = null;
      mapInstance = null;
    },
  };

  return layer;
}
