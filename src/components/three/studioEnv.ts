import * as THREE from "three";

/**
 * 程序化生成 Studio 柔光环境贴图，使烫金材质与珠光纸在转动时呈现真实金属高光反射，
 * 无需加载外部大型 HDR 文件。
 */
export function createStudioEnvironment(renderer: THREE.WebGLRenderer): THREE.WebGLRenderTarget {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x231f1c);

  const keyLight = new THREE.Mesh(
    new THREE.PlaneGeometry(10, 10),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 2.4, 2.1), side: THREE.DoubleSide })
  );
  keyLight.position.set(4, 5, 6);
  keyLight.lookAt(0, 0, 0);
  envScene.add(keyLight);

  const fillLight = new THREE.Mesh(
    new THREE.PlaneGeometry(8, 8),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(1.4, 1.5, 1.8), side: THREE.DoubleSide })
  );
  fillLight.position.set(-5, 2, 4);
  fillLight.lookAt(0, 0, 0);
  envScene.add(fillLight);

  const warmAccent = new THREE.Mesh(
    new THREE.PlaneGeometry(6, 6),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(2.8, 1.9, 0.9), side: THREE.DoubleSide })
  );
  warmAccent.position.set(2, -3, 5);
  warmAccent.lookAt(0, 0, 0);
  envScene.add(warmAccent);

  const rt = pmrem.fromScene(envScene, 0.04);
  pmrem.dispose();
  disposeObject3D(envScene);
  return rt;
}

export function loadTexture(
  loader: THREE.TextureLoader,
  url: string,
  colorSpace: THREE.ColorSpace = THREE.SRGBColorSpace
): Promise<THREE.Texture> {
  return new Promise((resolve, reject) => {
    loader.load(
      url,
      (tex) => {
        tex.colorSpace = colorSpace;
        tex.anisotropy = 4;
        tex.needsUpdate = true;
        resolve(tex);
      },
      undefined,
      (err) => reject(err)
    );
  });
}

/**
 * 彻底释放 Three.js Scene/Object3D 下的所有 Geometry、Material 与 Texture，
 * 防止手机端（尤其是 iOS 微信 WKWebView）切换模板时 WebGL 显存泄漏。
 */
export function disposeObject3D(root: THREE.Object3D) {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    const mat = mesh.material;
    if (mat) {
      const mats = Array.isArray(mat) ? mat : [mat];
      for (const m of mats) {
        for (const value of Object.values(m)) {
          if (value && typeof value === "object" && (value as THREE.Texture).isTexture) {
            (value as THREE.Texture).dispose();
          }
        }
        m.dispose();
      }
    }
  });
}

/** Own even pending/unattached textures when a user quickly switches templates. */
export function createTextureScope(loader: THREE.TextureLoader) {
  const textures = new Set<THREE.Texture>();
  let disposed = false;
  return {
    load(url: string, colorSpace: THREE.ColorSpace = THREE.SRGBColorSpace) {
      return loadTexture(loader, url, colorSpace).then((texture) => {
        if (disposed) texture.dispose();
        else textures.add(texture);
        return texture;
      });
    },
    dispose() {
      disposed = true;
      for (const texture of textures) texture.dispose();
      textures.clear();
    },
  };
}
