import type { Sticker } from '../types';

const pngBlobCache = new Map<string, Blob>();
const pngUrlCache = new Map<string, string>();
const pendingRenderCache = new Map<string, Promise<Blob>>();

let fontsReadyPromise: Promise<void> | null = null;

async function ensureFontsLoaded(): Promise<void> {
  if (typeof document === 'undefined' || !('fonts' in document)) return;
  if (!fontsReadyPromise) {
    fontsReadyPromise = Promise.all([
      document.fonts.load('700 64px "Bricolage Grotesque"').catch(() => undefined),
      document.fonts.load('700 72px "Caveat"').catch(() => undefined),
      document.fonts.load('600 60px "Fraunces"').catch(() => undefined),
      document.fonts.load('600 44px "Plus Jakarta Sans"').catch(() => undefined),
      document.fonts.ready,
    ]).then(() => undefined);
  }
  await fontsReadyPromise;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawSparkle(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  color: string,
) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(cx, cy - size);
  ctx.quadraticCurveTo(cx + size * 0.14, cy - size * 0.14, cx + size, cy);
  ctx.quadraticCurveTo(cx + size * 0.14, cy + size * 0.14, cx, cy + size);
  ctx.quadraticCurveTo(cx - size * 0.14, cy + size * 0.14, cx - size, cy);
  ctx.quadraticCurveTo(cx - size * 0.14, cy - size * 0.14, cx, cy - size);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawHeart(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  color: string,
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, size * 0.35);
  ctx.bezierCurveTo(-size, -size * 0.35, -size * 0.55, -size * 1.15, 0, -size * 0.45);
  ctx.bezierCurveTo(size * 0.55, -size * 1.15, size, -size * 0.35, 0, size * 0.35);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawPresetArt(ctx: CanvasRenderingContext2D, presetKey: string) {
  const W = 720;
  const H = 720;
  ctx.clearRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  switch (presetKey) {
    case 'bom-dia-script': {
      ctx.save();
      ctx.translate(W / 2, H / 2);
      ctx.rotate(-0.07);
      // Soft sun rays above
      ctx.strokeStyle = '#FFD166';
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      for (let i = -2; i <= 2; i++) {
        const angle = -Math.PI / 2 + i * 0.36;
        ctx.beginPath();
        ctx.moveTo(Math.cos(angle) * 120, -48 + Math.sin(angle) * 70);
        ctx.lineTo(Math.cos(angle) * 160, -48 + Math.sin(angle) * 105);
        ctx.stroke();
      }
      ctx.shadowColor = 'rgba(0,0,0,0.28)';
      ctx.shadowBlur = 18;
      ctx.shadowOffsetY = 6;
      ctx.font = '700 132px "Caveat", cursive';
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText('Bom dia!', 0, 12);
      ctx.shadowColor = 'transparent';
      ctx.font = '600 30px "Plus Jakarta Sans", sans-serif';
      ctx.fillStyle = '#FFE4D6';
      ctx.fillText('QUE SEJA LEVE', 0, 96);
      drawSparkle(ctx, -230, -24, 24, '#FFD166');
      drawSparkle(ctx, 236, -6, 20, '#FFFFFF');
      ctx.restore();
      break;
    }

    case 'cafe-primeiro': {
      ctx.save();
      ctx.translate(W / 2, H / 2);
      // Warm cream die-cut sticker badge
      ctx.rotate(0.03);
      ctx.shadowColor = 'rgba(0,0,0,0.24)';
      ctx.shadowBlur = 20;
      ctx.shadowOffsetY = 8;
      drawRoundedRect(ctx, -255, -135, 510, 270, 56);
      ctx.fillStyle = '#FFF8F0';
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.lineWidth = 8;
      ctx.strokeStyle = '#4A0D2E';
      ctx.stroke();

      // Steam curves
      ctx.strokeStyle = '#F9412E';
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      [-26, 0, 26].forEach((ox) => {
        ctx.beginPath();
        ctx.moveTo(ox, -74);
        ctx.bezierCurveTo(ox - 10, -90, ox + 10, -104, ox, -118);
        ctx.stroke();
      });

      ctx.font = '800 68px "Bricolage Grotesque", sans-serif';
      ctx.fillStyle = '#4A0D2E';
      ctx.fillText('CAFÉ', 0, -16);
      ctx.font = '700 64px "Caveat", cursive';
      ctx.fillStyle = '#F9412E';
      ctx.fillText('primeiro, depois a vida', 0, 62);
      ctx.restore();
      break;
    }

    case 'rotina-hoje': {
      ctx.save();
      ctx.translate(W / 2, H / 2);
      ctx.rotate(-0.04);
      // Paper note card
      ctx.shadowColor = 'rgba(44,8,28,0.18)';
      ctx.shadowBlur = 22;
      ctx.shadowOffsetY = 10;
      drawRoundedRect(ctx, -220, -170, 440, 340, 24);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.strokeStyle = '#E8DFD7';
      ctx.lineWidth = 4;
      ctx.stroke();

      // Coral tape at top
      ctx.fillStyle = 'rgba(249, 65, 46, 0.85)';
      drawRoundedRect(ctx, -74, -192, 148, 42, 6);
      ctx.fill();

      ctx.textAlign = 'left';
      ctx.font = '800 42px "Bricolage Grotesque", sans-serif';
      ctx.fillStyle = '#4A0D2E';
      ctx.fillText('Rotina de hoje', -168, -94);

      const items = ['Foco no essencial', 'Água & movimento', 'Postar nos Stories'];
      items.forEach((label, idx) => {
        const y = -16 + idx * 66;
        drawRoundedRect(ctx, -168, y - 18, 34, 34, 9);
        ctx.fillStyle = idx < 2 ? '#F9412E' : '#F4EFEA';
        ctx.fill();
        if (idx < 2) {
          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = 5;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.beginPath();
          ctx.moveTo(-160, y);
          ctx.lineTo(-152, y + 8);
          ctx.lineTo(-140, y - 8);
          ctx.stroke();
        }
        ctx.font = '600 32px "Plus Jakarta Sans", sans-serif';
        ctx.fillStyle = '#2C081C';
        ctx.fillText(label, -116, y + 2);
      });
      ctx.restore();
      break;
    }

    case 'checkin-feito': {
      ctx.save();
      ctx.translate(W / 2, H / 2);
      ctx.rotate(-0.08);
      // Circular postage stamp look
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 10;
      ctx.setLineDash([18, 12]);
      ctx.beginPath();
      ctx.arc(0, 0, 196, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = 'rgba(249, 65, 46, 0.94)';
      ctx.beginPath();
      ctx.arc(0, 0, 174, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(0, 0, 152, 0, Math.PI * 2);
      ctx.stroke();

      ctx.font = '800 58px "Bricolage Grotesque", sans-serif';
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText('CHECK-IN', 0, -24);
      ctx.font = '700 66px "Caveat", cursive';
      ctx.fillStyle = '#FFE3D8';
      ctx.fillText('feito por aqui', 0, 46);
      drawSparkle(ctx, 0, -104, 18, '#FFD166');
      ctx.restore();
      break;
    }

    case 'link-aqui': {
      ctx.save();
      ctx.translate(W / 2, H / 2);
      // Bold pill banner with crisp downward hand-drawn arrow
      ctx.shadowColor = 'rgba(0,0,0,0.28)';
      ctx.shadowBlur = 18;
      ctx.shadowOffsetY = 8;
      drawRoundedRect(ctx, -230, -138, 460, 128, 64);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.shadowColor = 'transparent';

      ctx.font = '800 62px "Bricolage Grotesque", sans-serif';
      ctx.fillStyle = '#4A0D2E';
      ctx.fillText('LINK AQUI', 0, -72);

      // Curved playful arrow pointing down
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 16;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 22);
      ctx.quadraticCurveTo(22, 94, 0, 168);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(-40, 128);
      ctx.lineTo(0, 174);
      ctx.lineTo(42, 128);
      ctx.stroke();

      drawSparkle(ctx, -200, 62, 22, '#FFD166');
      drawSparkle(ctx, 198, 40, 18, '#F9412E');
      ctx.restore();
      break;
    }

    case 'me-conta': {
      ctx.save();
      ctx.translate(W / 2, H / 2);
      ctx.rotate(-0.04);
      // Speech bubble
      ctx.shadowColor = 'rgba(74,13,46,0.2)';
      ctx.shadowBlur = 20;
      ctx.shadowOffsetY = 8;
      drawRoundedRect(ctx, -245, -135, 490, 220, 48);
      ctx.fillStyle = '#4A0D2E';
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-70, 82);
      ctx.lineTo(-125, 148);
      ctx.lineTo(-10, 82);
      ctx.closePath();
      ctx.fill();
      ctx.shadowColor = 'transparent';

      ctx.font = '800 72px "Bricolage Grotesque", sans-serif';
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText('me conta!', 0, -36);
      ctx.font = '600 32px "Plus Jakarta Sans", sans-serif';
      ctx.fillStyle = '#FFB7A8';
      ctx.fillText('quero saber sua opinião', 0, 32);
      ctx.restore();
      break;
    }

    case 'vem-ver': {
      ctx.save();
      ctx.translate(W / 2, H / 2);
      ctx.rotate(-0.06);
      ctx.font = '700 132px "Caveat", cursive';
      ctx.lineWidth = 20;
      ctx.strokeStyle = '#4A0D2E';
      ctx.lineJoin = 'round';
      ctx.strokeText('vem ver!', 0, -14);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText('vem ver!', 0, -14);

      // Underline swash
      ctx.strokeStyle = '#F9412E';
      ctx.lineWidth = 14;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-185, 62);
      ctx.quadraticCurveTo(0, 34, 195, 68);
      ctx.stroke();

      drawSparkle(ctx, -225, -52, 26, '#FFD166');
      drawSparkle(ctx, 225, -46, 22, '#F9412E');
      ctx.restore();
      break;
    }

    case 'salva-esse': {
      ctx.save();
      ctx.translate(W / 2, H / 2);
      ctx.shadowColor = 'rgba(0,0,0,0.26)';
      ctx.shadowBlur = 18;
      ctx.shadowOffsetY = 8;
      drawRoundedRect(ctx, -255, -96, 510, 192, 34);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.shadowColor = 'transparent';

      // Bookmark ribbon icon left
      ctx.fillStyle = '#F9412E';
      ctx.beginPath();
      ctx.moveTo(-205, -48);
      ctx.lineTo(-145, -48);
      ctx.lineTo(-145, 52);
      ctx.lineTo(-175, 28);
      ctx.lineTo(-205, 52);
      ctx.closePath();
      ctx.fill();

      ctx.textAlign = 'left';
      ctx.font = '800 50px "Bricolage Grotesque", sans-serif';
      ctx.fillStyle = '#4A0D2E';
      ctx.fillText('Salva esse', -116, -18);
      ctx.font = '600 32px "Plus Jakarta Sans", sans-serif';
      ctx.fillStyle = '#6E5A65';
      ctx.fillText('pra consultar depois', -116, 36);
      ctx.restore();
      break;
    }

    case 'novidade-badge': {
      ctx.save();
      ctx.translate(W / 2, H / 2);
      ctx.rotate(-0.07);
      // Offset plum shadow card
      drawRoundedRect(ctx, -238, -92, 488, 196, 30);
      ctx.fillStyle = '#4A0D2E';
      ctx.fill();
      // Main coral card
      drawRoundedRect(ctx, -252, -106, 488, 196, 30);
      ctx.fillStyle = '#F9412E';
      ctx.fill();

      ctx.font = '800 76px "Bricolage Grotesque", sans-serif';
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText('NOVIDADE!', -8, -14);
      ctx.font = '600 28px "Plus Jakarta Sans", sans-serif';
      ctx.fillStyle = '#FFE4DF';
      ctx.fillText('ACABOU DE CHEGAR', -8, 48);
      drawSparkle(ctx, 212, -104, 28, '#FFD166');
      ctx.restore();
      break;
    }

    case 'agenda-aberta': {
      ctx.save();
      ctx.translate(W / 2, H / 2);
      // Minimalist white editorial calendar frame
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 8;
      drawRoundedRect(ctx, -230, -140, 460, 280, 32);
      ctx.stroke();

      // Top bar
      ctx.fillStyle = '#FFFFFF';
      drawRoundedRect(ctx, -230, -140, 460, 74, 24);
      ctx.fill();

      ctx.font = '700 30px "Plus Jakarta Sans", sans-serif';
      ctx.fillStyle = '#4A0D2E';
      ctx.fillText('HORÁRIOS DISPONÍVEIS', 0, -102);

      ctx.font = '800 66px "Bricolage Grotesque", sans-serif';
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText('Agenda', 0, 8);
      ctx.font = 'italic 600 64px "Fraunces", serif';
      ctx.fillStyle = '#FFD166';
      ctx.fillText('aberta', 0, 80);
      ctx.restore();
      break;
    }

    case 'ultimas-vagas': {
      ctx.save();
      ctx.translate(W / 2, H / 2);
      ctx.rotate(0.05);
      // Striped ticket style
      ctx.shadowColor = 'rgba(74,13,46,0.22)';
      ctx.shadowBlur = 20;
      ctx.shadowOffsetY = 8;
      drawRoundedRect(ctx, -250, -110, 500, 220, 26);
      ctx.fillStyle = '#FFF5EC';
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.lineWidth = 8;
      ctx.strokeStyle = '#F9412E';
      ctx.stroke();

      ctx.font = '700 28px "Plus Jakarta Sans", sans-serif';
      ctx.fillStyle = '#F9412E';
      ctx.fillText('CORRE QUE DÁ TEMPO', 0, -48);
      ctx.font = '800 62px "Bricolage Grotesque", sans-serif';
      ctx.fillStyle = '#4A0D2E';
      ctx.fillText('Últimas vagas', 0, 26);
      ctx.restore();
      break;
    }

    case 'oferta-dia': {
      ctx.save();
      ctx.translate(W / 2, H / 2);
      ctx.rotate(-0.05);
      // Starburst-like rounded diamond stamp
      ctx.fillStyle = '#F9412E';
      for (let i = 0; i < 12; i++) {
        ctx.save();
        ctx.rotate((Math.PI * 2 * i) / 12);
        drawRoundedRect(ctx, -155, -155, 310, 310, 44);
        ctx.fill();
        ctx.restore();
      }
      ctx.font = '700 32px "Plus Jakarta Sans", sans-serif';
      ctx.fillStyle = '#FFE4DF';
      ctx.fillText('HOJE TEM', 0, -56);
      ctx.font = '800 72px "Bricolage Grotesque", sans-serif';
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText('OFERTA', 0, 12);
      ctx.font = '700 54px "Caveat", cursive';
      ctx.fillStyle = '#FFD166';
      ctx.fillText('imperdível', 0, 76);
      ctx.restore();
      break;
    }

    case 'mood-hoje': {
      ctx.save();
      ctx.translate(W / 2, H / 2);
      ctx.shadowColor = 'rgba(0,0,0,0.28)';
      ctx.shadowBlur = 16;
      ctx.font = 'italic 600 92px "Fraunces", serif';
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText('mood de hoje', 0, -20);
      ctx.shadowColor = 'transparent';

      // Thin editorial divider lines
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-210, 56);
      ctx.lineTo(-42, 56);
      ctx.moveTo(42, 56);
      ctx.lineTo(210, 56);
      ctx.stroke();

      drawSparkle(ctx, 0, 56, 20, '#FFD166');
      ctx.restore();
      break;
    }

    case 'bastidores-fita': {
      ctx.save();
      ctx.translate(W / 2, H / 2);
      ctx.rotate(-0.05);
      // Translucent masking tape strip
      ctx.shadowColor = 'rgba(44,8,28,0.16)';
      ctx.shadowBlur = 16;
      ctx.shadowOffsetY = 6;
      ctx.fillStyle = '#F7E7CE';
      ctx.beginPath();
      ctx.moveTo(-265, -72);
      ctx.lineTo(255, -78);
      ctx.lineTo(270, -35);
      ctx.lineTo(256, 0);
      ctx.lineTo(268, 42);
      ctx.lineTo(252, 78);
      ctx.lineTo(-260, 74);
      ctx.lineTo(-272, 34);
      ctx.lineTo(-258, -6);
      ctx.lineTo(-270, -42);
      ctx.closePath();
      ctx.fill();
      ctx.shadowColor = 'transparent';

      ctx.font = '800 66px "Bricolage Grotesque", sans-serif';
      ctx.fillStyle = '#4A0D2E';
      ctx.fillText('BASTIDORES', 0, 4);
      ctx.restore();
      break;
    }

    case 'nota-dez': {
      ctx.save();
      ctx.translate(W / 2, H / 2);
      ctx.rotate(0.06);
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 10;
      drawRoundedRect(ctx, -185, -145, 370, 290, 42);
      ctx.stroke();

      ctx.font = '700 32px "Plus Jakarta Sans", sans-serif';
      ctx.fillStyle = '#FFD166';
      ctx.fillText('APROVADÍSSIMO', 0, -76);
      ctx.font = '800 116px "Bricolage Grotesque", sans-serif';
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText('10/10', 0, 28);
      ctx.restore();
      break;
    }

    case 'gratidao-serif': {
      ctx.save();
      ctx.translate(W / 2, H / 2);
      ctx.shadowColor = 'rgba(0,0,0,0.28)';
      ctx.shadowBlur = 18;
      ctx.font = 'italic 600 108px "Fraunces", serif';
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText('gratidão', 0, -8);
      ctx.shadowColor = 'transparent';
      ctx.font = '600 28px "Plus Jakarta Sans", sans-serif';
      ctx.fillStyle = '#FFE4DF';
      ctx.fillText('POR CADA DETALHE', 0, 76);
      drawSparkle(ctx, -238, -28, 22, '#FFFFFF');
      drawSparkle(ctx, 240, 8, 18, '#FFD166');
      ctx.restore();
      break;
    }

    case 'sextou-coral': {
      ctx.save();
      ctx.translate(W / 2, H / 2);
      ctx.rotate(-0.08);
      // Double layer 3D retro sticker text
      ctx.font = '800 118px "Bricolage Grotesque", sans-serif';
      ctx.lineWidth = 28;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = '#FFFFFF';
      ctx.strokeText('SEXTOU!', 0, 0);

      ctx.fillStyle = '#4A0D2E';
      ctx.fillText('SEXTOU!', 8, 10);

      ctx.fillStyle = '#F9412E';
      ctx.fillText('SEXTOU!', 0, 0);

      drawSparkle(ctx, -256, -72, 26, '#FFD166');
      drawSparkle(ctx, 252, 62, 24, '#F9412E');
      ctx.restore();
      break;
    }

    case 'modo-offline': {
      ctx.save();
      ctx.translate(W / 2, H / 2);
      // Dark pill with crisp white text
      ctx.shadowColor = 'rgba(0,0,0,0.32)';
      ctx.shadowBlur = 22;
      ctx.shadowOffsetY = 8;
      drawRoundedRect(ctx, -250, -92, 500, 184, 92);
      ctx.fillStyle = 'rgba(44, 8, 28, 0.92)';
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.lineWidth = 6;
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.stroke();

      // Moon crescent icon left
      ctx.fillStyle = '#FFD166';
      ctx.beginPath();
      ctx.arc(-165, 0, 34, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#2C081C';
      ctx.beginPath();
      ctx.arc(-150, -10, 30, 0, Math.PI * 2);
      ctx.fill();

      ctx.textAlign = 'left';
      ctx.font = '800 48px "Bricolage Grotesque", sans-serif';
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText('Modo off-line', -106, -12);
      ctx.font = '600 28px "Plus Jakarta Sans", sans-serif';
      ctx.fillStyle = '#E6D3DC';
      ctx.fillText('recarregando energias', -106, 36);
      ctx.restore();
      break;
    }

    case 'look-dia': {
      ctx.save();
      ctx.translate(W / 2, H / 2);
      // Editorial polaroid-like minimal corner frame
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 8;
      ctx.lineCap = 'round';
      // Top-left corner
      ctx.beginPath();
      ctx.moveTo(-240, -90);
      ctx.lineTo(-240, -145);
      ctx.lineTo(-185, -145);
      ctx.stroke();
      // Bottom-right corner
      ctx.beginPath();
      ctx.moveTo(240, 90);
      ctx.lineTo(240, 145);
      ctx.lineTo(185, 145);
      ctx.stroke();

      ctx.font = 'italic 600 84px "Fraunces", serif';
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText('Look do dia', 0, -12);
      ctx.font = '700 28px "Plus Jakarta Sans", sans-serif';
      ctx.fillStyle = '#FFD166';
      ctx.fillText('OUTFIT CHECK', 0, 66);
      ctx.restore();
      break;
    }

    case 'amei-demais':
    default: {
      ctx.save();
      ctx.translate(W / 2, H / 2);
      ctx.rotate(-0.04);
      ctx.shadowColor = 'rgba(74,13,46,0.22)';
      ctx.shadowBlur = 18;
      ctx.shadowOffsetY = 8;
      drawRoundedRect(ctx, -245, -104, 490, 208, 104);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.lineWidth = 8;
      ctx.strokeStyle = '#F9412E';
      ctx.stroke();

      drawHeart(ctx, -155, 8, 42, '#F9412E');
      ctx.textAlign = 'left';
      ctx.font = '800 56px "Bricolage Grotesque", sans-serif';
      ctx.fillStyle = '#4A0D2E';
      ctx.fillText('Amei', -82, -16);
      ctx.font = '700 62px "Caveat", cursive';
      ctx.fillStyle = '#F9412E';
      ctx.fillText('demais!', -82, 42);
      ctx.restore();
      break;
    }
  }
}

export async function renderPresetToPngBlob(presetKey: string): Promise<Blob> {
  const cached = pngBlobCache.get(presetKey);
  if (cached) return cached;

  const inflight = pendingRenderCache.get(presetKey);
  if (inflight) return inflight;

  const task = (async () => {
    await ensureFontsLoaded();
    const canvas = document.createElement('canvas');
    canvas.width = 720;
    canvas.height = 720;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas indisponível');
    drawPresetArt(ctx, presetKey);

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((result) => {
        if (result) resolve(result);
        else reject(new Error('Falha ao gerar PNG'));
      }, 'image/png');
    });
    pngBlobCache.set(presetKey, blob);
    return blob;
  })();

  pendingRenderCache.set(presetKey, task);
  try {
    return await task;
  } finally {
    pendingRenderCache.delete(presetKey);
  }
}

// Share the conversion in progress with the clipboard, retaining only the last preview.
let prepared: {url: string; promise: Promise<Blob>} | undefined;

async function prepareUpload(url: string): Promise<Blob> {
  const response = await fetch(url, {cache: 'force-cache'});
  if (!response.ok) throw new Error('Falha ao carregar figurinha');
  const original = await response.blob();
  if (original.type === 'image/png') return original;

  const image = new Image();
  image.src = URL.createObjectURL(original);
  const canvas = document.createElement('canvas');
  try {
    await image.decode();
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas indisponível');
    ctx.drawImage(image, 0, 0);
    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Falha ao converter para PNG')), 'image/png');
    });
  } finally {
    URL.revokeObjectURL(image.src);
    canvas.width = canvas.height = 0;
  }
}

export function getStickerPngBlob(sticker: Sticker): Promise<Blob> {
  if (sticker.kind === 'preset' && sticker.presetKey) return renderPresetToPngBlob(sticker.presetKey);
  const url = sticker.imageUrl;
  if (!url) return Promise.reject(new Error('URL da figurinha ausente'));
  if (prepared?.url === url) return prepared.promise;
  const promise = prepareUpload(url);
  prepared = {url, promise};
  promise.catch(() => {
    if (prepared?.promise === promise) prepared = undefined;
  });
  return promise;
}

export async function getStickerObjectUrl(sticker: Sticker): Promise<string> {
  if (sticker.kind === 'upload' && sticker.imageUrl) {
    return sticker.imageUrl;
  }
  const key = sticker.presetKey || sticker.id;
  const existingUrl = pngUrlCache.get(key);
  if (existingUrl) return existingUrl;

  const blob = await getStickerPngBlob(sticker);
  const url = URL.createObjectURL(blob);
  pngUrlCache.set(key, url);
  return url;
}

export interface CopyStickerResult {
  status: 'copied' | 'fallback';
  blob: Blob;
  objectUrl: string;
}

/**
 * Copies a transparent PNG sticker directly to the system clipboard so it pastes
 * cleanly into Instagram Stories. Uses Safari-compatible Promise<Blob> inside ClipboardItem
 * so the user gesture token is never lost on iOS.
 */
export async function copyStickerAsPng(sticker: Sticker): Promise<CopyStickerResult> {
  const blobPromise = getStickerPngBlob(sticker);

  const canUseClipboard =
    typeof navigator !== 'undefined' &&
    Boolean(navigator.clipboard) &&
    typeof navigator.clipboard.write === 'function' &&
    typeof ClipboardItem !== 'undefined';

  if (canUseClipboard) {
    try {
      const item = new ClipboardItem({ 'image/png': blobPromise });
      await navigator.clipboard.write([item]);
      const blob = await blobPromise;
      const objectUrl =
        sticker.kind === 'upload' && sticker.imageUrl
          ? sticker.imageUrl
          : pngUrlCache.get(sticker.presetKey || sticker.id) || URL.createObjectURL(blob);
      return { status: 'copied', blob, objectUrl };
    } catch {
      // Fall through to fallback sheet (e.g., iframe clipboard policy restriction)
    }
  }

  const blob = await blobPromise;
  const objectUrl =
    sticker.kind === 'upload' && sticker.imageUrl
      ? sticker.imageUrl
      : pngUrlCache.get(sticker.presetKey || sticker.id) || URL.createObjectURL(blob);
  return { status: 'fallback', blob, objectUrl };
}
