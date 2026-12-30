import * as THREE from 'three';

let sharedToonGradient = null;

/**
 * Sharp 3-step cel-shaded gradient map (NearestFilter) for authentic anime shadow bands.
 */
export function getToonGradient() {
  if (sharedToonGradient) return sharedToonGradient;
  const data = new Uint8Array([
    98, 98, 114, 255,   // deep crisp shadow band
    182, 182, 194, 255, // mid-tone band
    255, 255, 255, 255  // bright sunlit band
  ]);
  const tex = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  tex.userData = { shared: true };
  sharedToonGradient = tex;
  return tex;
}

/**
 * Helper returning a 3-step MeshToonMaterial using the shared anime gradient map.
 */
export function createToonMaterial(params = {}) {
  return new THREE.MeshToonMaterial({
    gradientMap: getToonGradient(),
    ...params
  });
}

/**
 * Inverted-Hull Black Ink Outline Helper.
 * Pushes vertices along smooth normals for clean uniform manga/anime linework.
 * Clamps thickness strictly <= 0.025 and ignores open/thin meshes marked noOutline.
 */
export function addAnimeOutline(mesh, thickness = 0.018, color = 0x111118) {
  if (!mesh || !mesh.geometry || mesh.userData?.isOutline || mesh.userData?.noOutline) return null;
  const clamped = Math.min(0.025, Math.max(0.004, thickness));

  const outlineMat = new THREE.MeshBasicMaterial({
    color,
    side: THREE.BackSide
  });

  if (mesh.isSkinnedMesh && mesh.skeleton) {
    const out = new THREE.SkinnedMesh(mesh.geometry, outlineMat);
    out.bind(mesh.skeleton, mesh.bindMatrix);
    out.userData = { isOutline: true };
    if (mesh.parent) {
      out.position.copy(mesh.position);
      out.quaternion.copy(mesh.quaternion);
      out.scale.copy(mesh.scale).multiplyScalar(1 + clamped);
      mesh.parent.add(out);
    }
    return out;
  }

  // Clone geometry and extrude smoothly along vertex normals
  const clonedGeo = mesh.geometry.clone();
  const posAttr = clonedGeo.attributes.position;
  let normAttr = clonedGeo.attributes.normal;
  if (!normAttr) {
    clonedGeo.computeVertexNormals();
    normAttr = clonedGeo.attributes.normal;
  }

  if (posAttr && normAttr) {
    for (let i = 0; i < posAttr.count; i++) {
      posAttr.setXYZ(
        i,
        posAttr.getX(i) + normAttr.getX(i) * clamped,
        posAttr.getY(i) + normAttr.getY(i) * clamped,
        posAttr.getZ(i) + normAttr.getZ(i) * clamped
      );
    }
    posAttr.needsUpdate = true;
  }

  const outline = new THREE.Mesh(clonedGeo, outlineMat);
  outline.castShadow = false;
  outline.receiveShadow = false;
  outline.userData = { isOutline: true };
  mesh.add(outline);
  return outline;
}
