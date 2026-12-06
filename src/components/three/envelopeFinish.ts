import * as THREE from "three";

// Small, deterministic artwork baked once per scene; no per-frame canvas work.
function texture(width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void, color = true) {
  const canvas = document.createElement("canvas");
  canvas.width = width; canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  // alphaMap reads green, not canvas alpha. Bake edge coverage onto black so
  // fine foil strokes and lettering retain antialiasing after texture upload.
  if (!color) { ctx.fillStyle = "#000"; ctx.fillRect(0, 0, width, height); }
  draw(ctx);
  const map = new THREE.CanvasTexture(canvas);
  if (color) map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

function star(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number) {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4 - Math.PI / 2;
    const r = i % 2 ? radius * 0.18 : radius;
    ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  ctx.closePath(); ctx.fill();
}

function sprig(ctx: CanvasRenderingContext2D, x: number, y: number, mirror = 1) {
  ctx.save(); ctx.translate(x, y); ctx.scale(mirror, 1);
  ctx.lineWidth = 1.3;
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.bezierCurveTo(45, -8, 92, -52, 115, -106); ctx.stroke();
  for (let i = 0; i < 10; i++) {
    const t = i / 10, px = 100 * t, py = -88 * t * t;
    for (const side of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(px, py);
      ctx.quadraticCurveTo(px + 8 + side * 10, py - 13, px + side * 21, py - 23);
      ctx.stroke();
    }
  }
  ctx.restore();
}

export function createEnvelopeFinish(dark: boolean) {
  let seed = 7391;
  const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const paper = texture(256, 256, ctx => {
    ctx.fillStyle = "#f5f3ef"; ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 10000; i++) {
      ctx.fillStyle = `rgba(60,49,34,${random() * 0.045})`;
      ctx.fillRect(random() * 256, random() * 256, 0.5 + random(), 0.5 + random());
    }
    ctx.strokeStyle = "rgba(255,255,255,.3)"; ctx.lineWidth = 0.4;
    for (let i = 0; i < 350; i++) {
      const x = random() * 256, y = random() * 256;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 2 + random() * 5, y + random() * 2); ctx.stroke();
    }
  });
  paper.wrapS = paper.wrapT = THREE.RepeatWrapping;

  const lining = texture(512, 512, ctx => {
    ctx.fillStyle = dark ? "#182d31" : "#233c43"; ctx.fillRect(0, 0, 512, 512);
    ctx.strokeStyle = "rgba(206,177,113,.18)"; ctx.lineWidth = 0.8;
    for (let row = -1; row < 6; row++) {
      for (let col = -1; col < 6; col++) {
        const x = col * 112 + (row % 2) * 56, y = row * 112;
        ctx.beginPath(); ctx.arc(x, y, 46, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = "#b99c60"; star(ctx, x, y, 6);
        ctx.fillStyle = "rgba(213,190,139,.55)"; star(ctx, x + 50, y + 53, 2.6);
      }
    }
  });

  const flapFoil = texture(1024, 400, ctx => {
    ctx.strokeStyle = ctx.fillStyle = "#ffffff"; ctx.lineWidth = 2.2;
    // The foil follows the actual rounded V of the paper lid.
    ctx.beginPath(); ctx.moveTo(54, 21); ctx.lineTo(970, 21);
    ctx.lineTo(588, 318); ctx.quadraticCurveTo(512, 378, 436, 318); ctx.closePath(); ctx.stroke();
    ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.moveTo(88, 33); ctx.lineTo(936, 33); ctx.stroke();
    ctx.save(); ctx.translate(512, 124);
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(0, 0, 42, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(0, 0, 72, 20, -0.35, 0, Math.PI * 2); ctx.stroke();
    star(ctx, 0, 0, 27); star(ctx, 68, -24, 7); star(ctx, -65, 22, 4);
    ctx.restore();
    ctx.textAlign = "center"; ctx.font = 'italic 22px Georgia, "Times New Roman", serif';
    ctx.fillText("A little light, for you", 512, 215);
    for (const [x, y, r] of [[245, 76, 5], [765, 80, 4], [330, 151, 2.5], [694, 144, 3]]) star(ctx, x, y, r);
  }, false);

  const pocketFoil = texture(1024, 440, ctx => {
    ctx.strokeStyle = ctx.fillStyle = "#ffffff";
    ctx.lineWidth = 1.8;
    // Leave the opening clear: this artwork lives only on the bottom paper fold.
    ctx.beginPath(); ctx.moveTo(34, 225); ctx.lineTo(34, 410); ctx.lineTo(990, 410); ctx.lineTo(990, 225); ctx.stroke();
    ctx.lineWidth = 0.75;
    ctx.beginPath(); ctx.moveTo(47, 333); ctx.lineTo(47, 396); ctx.lineTo(225, 396);
    ctx.moveTo(799, 396); ctx.lineTo(977, 396); ctx.lineTo(977, 333); ctx.stroke();
    sprig(ctx, 155, 365); sprig(ctx, 869, 365, -1);
    star(ctx, 280, 334, 8); star(ctx, 744, 334, 8); star(ctx, 512, 295, 7);
    ctx.textAlign = "center"; ctx.font = '25px Georgia, "Times New Roman", serif';
    ctx.fillText("Starlight Atelier", 512, 357);
    ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.moveTo(325, 349); ctx.lineTo(373, 349); ctx.moveTo(651, 349); ctx.lineTo(699, 349); ctx.stroke();
  }, false);

  const shadow = texture(128, 64, ctx => {
    ctx.scale(1, 0.5);
    const gradient = ctx.createRadialGradient(64, 64, 2, 64, 64, 60);
    gradient.addColorStop(0, "rgba(30,38,37,.26)"); gradient.addColorStop(0.5, "rgba(30,38,37,.12)"); gradient.addColorStop(1, "rgba(30,38,37,0)");
    ctx.fillStyle = gradient; ctx.fillRect(0, 0, 128, 128);
  });
  return { paper, lining, flapFoil, pocketFoil, shadow };
}
