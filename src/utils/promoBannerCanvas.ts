import type { PromoPaletteKey } from '../../server/generatePromoHandler';

export interface PromoPaletteTheme {
  id: PromoPaletteKey;
  label: string;
  bgStart: string;
  bgMid: string;
  bgEnd: string;
  accent: string;
  accentSoft: string;
  badgeBg: string;
  badgeText: string;
  textPrimary: string;
  textSecondary: string;
  ringColor: string;
}

export const PROMO_PALETTES: Record<PromoPaletteKey, PromoPaletteTheme> = {
  saffron_fire: {
    id: 'saffron_fire',
    label: 'Saffron Ember',
    bgStart: '#2A1107',
    bgMid: '#6C220B',
    bgEnd: '#C2410C',
    accent: '#FDBA74',
    accentSoft: 'rgba(253, 186, 116, 0.16)',
    badgeBg: '#EA580C',
    badgeText: '#FFFFFF',
    textPrimary: '#FFFBF5',
    textSecondary: '#FED7AA',
    ringColor: 'rgba(251, 146, 60, 0.42)',
  },
  emerald_spice: {
    id: 'emerald_spice',
    label: 'Emerald Kitchen',
    bgStart: '#062216',
    bgMid: '#0F4429',
    bgEnd: '#166534',
    accent: '#FDE68A',
    accentSoft: 'rgba(253, 230, 138, 0.14)',
    badgeBg: '#F59E0B',
    badgeText: '#141413',
    textPrimary: '#FAFAF8',
    textSecondary: '#D1FAE5',
    ringColor: 'rgba(134, 239, 172, 0.34)',
  },
  midnight_gold: {
    id: 'midnight_gold',
    label: 'Midnight Gold',
    bgStart: '#12110F',
    bgMid: '#26211B',
    bgEnd: '#3B2F1D',
    accent: '#FBBF24',
    accentSoft: 'rgba(251, 191, 36, 0.15)',
    badgeBg: '#FBBF24',
    badgeText: '#141413',
    textPrimary: '#FFFDF7',
    textSecondary: '#E7E2D8',
    ringColor: 'rgba(251, 191, 36, 0.45)',
  },
  terracotta_warm: {
    id: 'terracotta_warm',
    label: 'Clay & Chai',
    bgStart: '#3D170E',
    bgMid: '#7F2E1A',
    bgEnd: '#B45309',
    accent: '#FEF3C7',
    accentSoft: 'rgba(254, 243, 199, 0.16)',
    badgeBg: '#FFFBEB',
    badgeText: '#9A3412',
    textPrimary: '#FFFDF9',
    textSecondary: '#FDE68A',
    ringColor: 'rgba(254, 215, 170, 0.42)',
  },
  royal_plum: {
    id: 'royal_plum',
    label: 'Royal Feast',
    bgStart: '#1F1028',
    bgMid: '#4A1942',
    bgEnd: '#7C2D53',
    accent: '#FDE68A',
    accentSoft: 'rgba(253, 230, 138, 0.16)',
    badgeBg: '#F59E0B',
    badgeText: '#1C1018',
    textPrimary: '#FFFDFB',
    textSecondary: '#F5D0FE',
    ringColor: 'rgba(245, 208, 254, 0.35)',
  },
};

export interface RenderPromoBannerOptions {
  restaurantName: string;
  badge: string;
  title: string;
  subtitle: string;
  tagline?: string;
  accentNote?: string;
  price?: number;
  originalPrice?: number;
  currencySymbol?: string;
  palette: PromoPaletteKey;
  dishImageUrl?: string;
}

export interface RenderStoryCoverOptions {
  category: string;
  title: string;
  tagline?: string;
  authorName?: string;
  palette: PromoPaletteKey;
}

function loadCanvasImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!src) {
      resolve(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timeout = window.setTimeout(() => resolve(null), 5000);
    img.onload = () => {
      window.clearTimeout(timeout);
      resolve(img);
    };
    img.onerror = () => {
      window.clearTimeout(timeout);
      resolve(null);
    };
    img.src = src;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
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

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  if (lines.length === maxLines) {
    let last = lines[maxLines - 1];
    while (last.length > 4 && ctx.measureText(`${last}…`).width > maxWidth) {
      last = last.slice(0, -1).trimEnd();
    }
    if (words.join(' ').length > lines.join(' ').length + 1) {
      lines[maxLines - 1] = `${last}…`;
    }
  }
  return lines;
}

export async function renderPromoBannerDataUrl(
  options: RenderPromoBannerOptions
): Promise<string> {
  const width = 1200;
  const height = 675;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context is not available in this browser.');

  const theme = PROMO_PALETTES[options.palette] ?? PROMO_PALETTES.saffron_fire;
  const currency = options.currencySymbol || '₹';

  // Rich diagonal gradient background
  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, theme.bgStart);
  grad.addColorStop(0.55, theme.bgMid);
  grad.addColorStop(1, theme.bgEnd);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Subtle decorative warm radial glow
  const glow = ctx.createRadialGradient(width * 0.82, height * 0.35, 30, width * 0.82, height * 0.35, 420);
  glow.addColorStop(0, theme.accentSoft);
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  // Architectural geometric framing lines
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 2;
  drawRoundedRect(ctx, 28, 28, width - 56, height - 56, 26);
  ctx.stroke();

  // Subtle dot grid accent bottom-left
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 7; col++) {
      ctx.beginPath();
      ctx.arc(68 + col * 20, height - 105 + row * 18, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Right visual focal showcase (dish photo or stylized culinary emblem)
  const dishImg = options.dishImageUrl ? await loadCanvasImage(options.dishImageUrl) : null;
  const rightCenterX = width - 255;
  const rightCenterY = height * 0.5;
  const plateRadius = 188;

  // Outer decorative rings
  ctx.strokeStyle = theme.ringColor;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(rightCenterX, rightCenterY, plateRadius + 24, 0, Math.PI * 2);
  ctx.stroke();

  ctx.setLineDash([8, 10]);
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(rightCenterX, rightCenterY, plateRadius + 42, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  if (dishImg) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(rightCenterX, rightCenterY, plateRadius, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();

    const scale = Math.max(
      (plateRadius * 2) / dishImg.width,
      (plateRadius * 2) / dishImg.height
    );
    const drawW = dishImg.width * scale;
    const drawH = dishImg.height * scale;
    ctx.drawImage(
      dishImg,
      rightCenterX - drawW / 2,
      rightCenterY - drawH / 2,
      drawW,
      drawH
    );
    ctx.restore();

    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(rightCenterX, rightCenterY, plateRadius, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    // Stylized culinary cloche emblem when no dish photo is provided
    const emblemGrad = ctx.createRadialGradient(
      rightCenterX - 30,
      rightCenterY - 40,
      20,
      rightCenterX,
      rightCenterY,
      plateRadius
    );
    emblemGrad.addColorStop(0, 'rgba(255,255,255,0.22)');
    emblemGrad.addColorStop(1, 'rgba(0,0,0,0.34)');
    ctx.fillStyle = emblemGrad;
    ctx.beginPath();
    ctx.arc(rightCenterX, rightCenterY, plateRadius, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(rightCenterX, rightCenterY + 26, 92, Math.PI, 0, false);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(rightCenterX - 110, rightCenterY + 38);
    ctx.lineTo(rightCenterX + 110, rightCenterY + 38);
    ctx.stroke();

    ctx.fillStyle = theme.accent;
    ctx.beginPath();
    ctx.arc(rightCenterX, rightCenterY - 72, 12, 0, Math.PI * 2);
    ctx.fill();

    ctx.font = '600 18px Poppins, system-ui, sans-serif';
    ctx.fillStyle = theme.textSecondary;
    ctx.textAlign = 'center';
    ctx.fillText('FRESH FROM KITCHEN', rightCenterX, rightCenterY + 86);
    ctx.textAlign = 'left';
  }

  // Price badge floating over the bottom-left of the showcase circle
  if (typeof options.price === 'number' && options.price > 0) {
    const priceBoxW = 196;
    const priceBoxH = 88;
    const priceX = rightCenterX - plateRadius - 24;
    const priceY = rightCenterY + plateRadius - 72;

    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.38)';
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 8;
    ctx.fillStyle = '#FFFFFF';
    drawRoundedRect(ctx, priceX, priceY, priceBoxW, priceBoxH, 20);
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = '#6B6B65';
    ctx.font = '600 14px Poppins, system-ui, sans-serif';
    ctx.fillText('SPECIAL OFFER', priceX + 20, priceY + 28);

    ctx.fillStyle = '#141413';
    ctx.font = '700 34px Poppins, system-ui, sans-serif';
    const priceStr = `${currency}${Math.round(options.price)}`;
    ctx.fillText(priceStr, priceX + 20, priceY + 68);

    if (typeof options.originalPrice === 'number' && options.originalPrice > options.price) {
      const priceWidth = ctx.measureText(priceStr).width;
      const origStr = `${currency}${Math.round(options.originalPrice)}`;
      ctx.fillStyle = '#9CA3AF';
      ctx.font = '600 20px Poppins, system-ui, sans-serif';
      const origX = priceX + 28 + priceWidth;
      ctx.fillText(origStr, origX, priceY + 66);
      const origW = ctx.measureText(origStr).width;
      ctx.strokeStyle = '#DC2626';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(origX - 2, priceY + 59);
      ctx.lineTo(origX + origW + 2, priceY + 59);
      ctx.stroke();
    }
  }

  // Left Editorial Copy Column
  const leftX = 72;
  const maxCopyWidth = 620;

  // Restaurant Name Kicker
  ctx.fillStyle = theme.accent;
  ctx.font = '600 20px Poppins, system-ui, sans-serif';
  ctx.fillText(options.restaurantName.toUpperCase().slice(0, 40), leftX, 96);

  // Badge Pill
  const badgeText = (options.badge || "CHEF'S SPECIAL").toUpperCase();
  ctx.font = '700 17px Poppins, system-ui, sans-serif';
  const badgeMetrics = ctx.measureText(badgeText);
  const badgeW = Math.min(340, badgeMetrics.width + 40);
  ctx.fillStyle = theme.badgeBg;
  drawRoundedRect(ctx, leftX, 122, badgeW, 44, 10);
  ctx.fill();

  ctx.fillStyle = theme.badgeText;
  ctx.fillText(badgeText, leftX + 20, 150);

  // Accent Note beside badge
  if (options.accentNote) {
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.font = '600 16px Poppins, system-ui, sans-serif';
    const noteText = options.accentNote.trim();
    const noteW = Math.min(260, ctx.measureText(noteText).width + 32);
    drawRoundedRect(ctx, leftX + badgeW + 14, 122, noteW, 44, 10);
    ctx.fill();
    ctx.fillStyle = theme.textPrimary;
    ctx.fillText(noteText, leftX + badgeW + 30, 150);
  }

  // Main Display Title
  ctx.fillStyle = theme.textPrimary;
  ctx.font = '700 58px Fraunces, Georgia, serif';
  const titleLines = wrapTextLines(ctx, options.title || "Today's Special", maxCopyWidth, 3);
  let cursorY = 248;
  for (const line of titleLines) {
    ctx.fillText(line, leftX, cursorY);
    cursorY += 68;
  }

  // Subtitle
  ctx.fillStyle = theme.textSecondary;
  ctx.font = '400 24px Poppins, system-ui, sans-serif';
  const subLines = wrapTextLines(
    ctx,
    options.subtitle || 'Prepared fresh to order in our kitchen.',
    maxCopyWidth,
    2
  );
  cursorY += 10;
  for (const line of subLines) {
    ctx.fillText(line, leftX, cursorY);
    cursorY += 36;
  }

  // Footer Tagline Bar
  const footerY = height - 78;
  ctx.fillStyle = theme.accent;
  ctx.fillRect(leftX, footerY - 22, 46, 3);
  ctx.fillStyle = theme.textPrimary;
  ctx.font = '600 19px Poppins, system-ui, sans-serif';
  ctx.fillText(
    (options.tagline || 'Order directly from your table QR menu').slice(0, 56),
    leftX + 60,
    footerY - 14
  );

  return canvas.toDataURL('image/jpeg', 0.86);
}

export async function renderStoryCoverDataUrl(
  options: RenderStoryCoverOptions
): Promise<string> {
  const width = 1200;
  const height = 630;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context is not available.');

  const theme = PROMO_PALETTES[options.palette] ?? PROMO_PALETTES.emerald_spice;

  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, theme.bgStart);
  grad.addColorStop(0.6, theme.bgMid);
  grad.addColorStop(1, theme.bgEnd);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Subtle decorative circles right side
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 2;
  for (let i = 1; i <= 4; i++) {
    ctx.beginPath();
    ctx.arc(width - 130, height * 0.5, 110 * i, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 2;
  drawRoundedRect(ctx, 32, 32, width - 64, height - 64, 24);
  ctx.stroke();

  const leftX = 82;
  ctx.fillStyle = theme.badgeBg;
  const catText = (options.category || 'KASAQR STORIES').toUpperCase();
  ctx.font = '700 18px Poppins, system-ui, sans-serif';
  const catW = Math.min(380, ctx.measureText(catText).width + 44);
  drawRoundedRect(ctx, leftX, 86, catW, 44, 10);
  ctx.fill();

  ctx.fillStyle = theme.badgeText;
  ctx.fillText(catText, leftX + 22, 114);

  ctx.fillStyle = theme.textPrimary;
  ctx.font = '700 58px Fraunces, Georgia, serif';
  const titleLines = wrapTextLines(ctx, options.title, 960, 3);
  let y = 220;
  for (const line of titleLines) {
    ctx.fillText(line, leftX, y);
    y += 72;
  }

  if (options.tagline) {
    ctx.fillStyle = theme.textSecondary;
    ctx.font = '400 24px Poppins, system-ui, sans-serif';
    ctx.fillText(options.tagline.slice(0, 74), leftX, y + 18);
  }

  ctx.fillStyle = theme.accent;
  ctx.font = '700 22px Poppins, system-ui, sans-serif';
  ctx.fillText('KasaQR Stories · kasaqr.in/stories', leftX, height - 76);

  if (options.authorName) {
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = '500 18px Poppins, system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`By ${options.authorName}`, width - 82, height - 76);
    ctx.textAlign = 'left';
  }

  return canvas.toDataURL('image/jpeg', 0.86);
}

export async function dataUrlToFile(dataUrl: string, filename: string): Promise<File> {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) {
    throw new Error('Invalid image data URL.');
  }
  const header = dataUrl.slice(0, commaIdx);
  const body = dataUrl.slice(commaIdx + 1);
  const mimeMatch = header.match(/^data:([^;]+)/i);
  const mime = mimeMatch ? mimeMatch[1] : 'image/jpeg';
  const isBase64 = /;base64$/i.test(header);

  let bytes: Uint8Array<ArrayBuffer>;
  if (isBase64) {
    const binary = atob(body);
    bytes = new Uint8Array(new ArrayBuffer(binary.length));
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
  } else {
    const decoded = decodeURIComponent(body);
    bytes = new Uint8Array(new ArrayBuffer(decoded.length));
    for (let i = 0; i < decoded.length; i += 1) {
      bytes[i] = decoded.charCodeAt(i);
    }
  }

  const blob = new Blob([bytes], { type: mime });
  return new File([blob], filename, { type: mime });
}

export async function compressImageFileToLimit(
  file: File,
  maxBytes = 460 * 1024,
  maxDimension = 1280
): Promise<File> {
  if (file.size <= maxBytes && /^image\/(jpeg|jpg|png|webp|gif)$/i.test(file.type)) {
    return file;
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadCanvasImage(objectUrl);
    if (!img) {
      throw new Error('Could not decode selected image. Try a JPG, PNG, or WebP file.');
    }

    const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
    const targetW = Math.max(1, Math.round(img.width * scale));
    const targetH = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas context unavailable.');
    ctx.drawImage(img, 0, 0, targetW, targetH);

    for (const quality of [0.85, 0.72, 0.6, 0.48]) {
      const dataUrl = canvas.toDataURL('image/jpeg', quality);
      const compressed = await dataUrlToFile(
        dataUrl,
        file.name.replace(/\.[^.]+$/, '') + '.jpg'
      );
      if (compressed.size <= maxBytes) {
        return compressed;
      }
    }

    // Final downscale fallback for very dense graphics
    canvas.width = Math.round(targetW * 0.75);
    canvas.height = Math.round(targetH * 0.75);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const fallbackUrl = canvas.toDataURL('image/jpeg', 0.65);
    return await dataUrlToFile(
      fallbackUrl,
      file.name.replace(/\.[^.]+$/, '') + '.jpg'
    );
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
