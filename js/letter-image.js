/**
 * Generador nativo en Canvas de alta resolución para guardar la carta personalizada
 * en formato PNG con cálculo exacto de altura (cero recortes en cartas largas).
 */
(function () {
  'use strict';

  const LAYOUT = {
    width: 1080,
    marginX: 132,
    frameOuter: 56,
    frameInner: 72,
    topStartY: 152,
    boxPadX: 38,
    boxPadTop: 38,
    boxPadBottom: 38,
    salutationLineH: 56,
    titleLineH: 64,
    bodyLineH: 46,
    bodyParaGap: 24,
    purposeLeadLineH: 46,
    purposeBodyLineH: 44,
    purposeParaGap: 22,
    minHeight: 1480,
    bottomMargin: 136
  };

  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('No se pudo cargar el fondo de papel marfil.'));
      img.src = src;
    });
  }

  function splitParagraphs(text) {
    return String(text || '')
      .split(/\n+/)
      .map((p) => p.trim())
      .filter(Boolean);
  }

  function wrapParagraph(ctx, text, maxWidth) {
    const words = String(text || '').trim().split(/\s+/).filter(Boolean);
    const lines = [];
    let current = '';

    for (const word of words) {
      const test = current ? `${current} ${word}` : word;
      if (ctx.measureText(test).width > maxWidth && current) {
        lines.push(current);
        current = word;
      } else {
        current = test;
      }
    }
    if (current) lines.push(current);
    return lines;
  }

  /**
   * Calcula con exactitud cada bloque y la altura total del lienzo
   * para garantizar que el mensaje completo quepa sin ningún recorte.
   */
  function computeLetterLayout(ctx, letterData) {
    const contentWidth = LAYOUT.width - LAYOUT.marginX * 2;
    const purposeInnerWidth = contentWidth - LAYOUT.boxPadX * 2;

    const salutationText = `Querida ${letterData.participant_name}:`;
    ctx.font = 'italic 600 46px "Cormorant Garamond", Georgia, serif';
    const salutationLines = wrapParagraph(ctx, salutationText, contentWidth);

    ctx.font = '700 54px "Cormorant Garamond", Georgia, serif';
    const titleLines = wrapParagraph(ctx, letterData.letter.title, contentWidth);

    ctx.font = '400 31px "Plus Jakarta Sans", -apple-system, sans-serif';
    const bodyParagraphs = splitParagraphs(letterData.letter.body).map((p) =>
      wrapParagraph(ctx, p, contentWidth)
    );

    const rawPurposeParagraphs = splitParagraphs(letterData.letter.purpose_2027);
    const purposeBlocks = rawPurposeParagraphs.map((p, idx) => {
      const isLead = idx === 0;
      ctx.font = isLead
        ? '600 36px "Cormorant Garamond", Georgia, serif'
        : '400 30px "Plus Jakarta Sans", -apple-system, sans-serif';
      return {
        isLead,
        lines: wrapParagraph(ctx, p, purposeInnerWidth)
      };
    });

    // Avanzar cursor Y con las mismas medidas que se usarán al dibujar
    let y = LAYOUT.topStartY;
    y += 42; // Encabezado superior

    if (letterData.sphere_label) {
      y += 46;
    }
    if (letterData.letter.is_special) {
      y += 48;
    }

    // Divisor dorado + respiro
    y += 68;

    // Saludo
    y += salutationLines.length * LAYOUT.salutationLineH + 14;

    // Título
    y += titleLines.length * LAYOUT.titleLineH + 26;

    // Cuerpo del mensaje
    bodyParagraphs.forEach((lines, idx) => {
      y += lines.length * LAYOUT.bodyLineH;
      if (idx < bodyParagraphs.length - 1) {
        y += LAYOUT.bodyParaGap;
      }
    });

    y += 42; // Espacio antes de la caja de regalo

    // Altura exacta de la caja «Mi regalo para ti en 2027»
    let boxInnerH = 44; // Encabezado «Mi regalo para ti en 2027» + separación
    purposeBlocks.forEach((blk, idx) => {
      const lh = blk.isLead ? LAYOUT.purposeLeadLineH : LAYOUT.purposeBodyLineH;
      boxInnerH += blk.lines.length * lh;
      if (idx < purposeBlocks.length - 1) {
        boxInnerH += LAYOUT.purposeParaGap;
      }
    });
    const boxHeight = LAYOUT.boxPadTop + boxInnerH + LAYOUT.boxPadBottom;
    const boxY = y;
    y += boxHeight;

    // Firma «Con todo mi amor, Jesús»
    y += 66;
    const signatureY = y;

    // Pie sutil del encuentro
    y += 74;
    const footerQuoteY = y;
    y += 38;
    const footerDateY = y;

    const totalHeight = Math.max(LAYOUT.minHeight, Math.ceil(footerDateY + LAYOUT.bottomMargin));

    return {
      contentWidth,
      salutationLines,
      titleLines,
      bodyParagraphs,
      purposeBlocks,
      boxY,
      boxHeight,
      signatureY,
      footerQuoteY,
      footerDateY,
      totalHeight
    };
  }

  async function renderLetterToBlob(letterData) {
    if (document.fonts && document.fonts.ready) {
      await document.fonts.ready;
    }

    const measureCanvas = document.createElement('canvas');
    const measureCtx = measureCanvas.getContext('2d');
    const plan = computeLetterLayout(measureCtx, letterData);

    const width = LAYOUT.width;
    const height = plan.totalHeight;

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');

    // Fondo marfil base cálido
    ctx.fillStyle = '#f8f2e4';
    ctx.fillRect(0, 0, width, height);

    // Aplicar textura de papel marfil sin deformarla verticalmente en cartas largas
    try {
      const bg = await loadImage('./assets/images/papel-marfil.jpg');
      ctx.save();
      ctx.globalAlpha = 0.45;
      const tileH = Math.round((bg.height / bg.width) * width);
      for (let ty = 0; ty < height; ty += tileH) {
        ctx.drawImage(bg, 0, ty, width, tileH);
      }
      ctx.restore();

      ctx.fillStyle = 'rgba(252, 249, 242, 0.56)';
      ctx.fillRect(0, 0, width, height);
    } catch (_) {
      // Fallback limpio en marfil sólido
    }

    // Resplandor dorado delicado para la carta especial «Me quedo contigo»
    if (letterData.letter.is_special) {
      const glow = ctx.createRadialGradient(
        width / 2,
        height * 0.32,
        90,
        width / 2,
        height * 0.45,
        Math.max(width, height) * 0.6
      );
      glow.addColorStop(0, 'rgba(247, 221, 152, 0.3)');
      glow.addColorStop(0.6, 'rgba(219, 181, 104, 0.12)');
      glow.addColorStop(1, 'rgba(219, 181, 104, 0.02)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, width, height);
    }

    // Doble marco fino dorado adaptado a la altura exacta de la carta
    ctx.strokeStyle = letterData.letter.is_special ? '#c8983d' : 'rgba(180, 141, 74, 0.74)';
    ctx.lineWidth = letterData.letter.is_special ? 3 : 2;
    ctx.strokeRect(
      LAYOUT.frameOuter,
      LAYOUT.frameOuter,
      width - LAYOUT.frameOuter * 2,
      height - LAYOUT.frameOuter * 2
    );

    ctx.strokeStyle = 'rgba(180, 141, 74, 0.36)';
    ctx.lineWidth = 1;
    ctx.strokeRect(
      LAYOUT.frameInner,
      LAYOUT.frameInner,
      width - LAYOUT.frameInner * 2,
      height - LAYOUT.frameInner * 2
    );

    let y = LAYOUT.topStartY;

    // Encabezado editorial
    ctx.textAlign = 'center';
    ctx.fillStyle = '#8b6424';
    ctx.font = '600 22px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('UN LUGAR PARA TI EN BELÉN  ·  JUNTOS RECORDAMOS', width / 2, y);
    y += 42;

    if (letterData.sphere_label) {
      ctx.fillStyle = '#75531f';
      ctx.font = 'italic 30px "Cormorant Garamond", Georgia, serif';
      ctx.fillText(`Esfera: ${letterData.sphere_label}`, width / 2, y);
      y += 46;
    }

    if (letterData.letter.is_special) {
      ctx.fillStyle = '#8a5d14';
      ctx.font = '600 23px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('✦  REGALO ESPECIAL DE BELÉN  ✦', width / 2, y);
      y += 48;
    }

    // Línea divisoria dorada
    ctx.strokeStyle = 'rgba(180, 141, 74, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(width / 2 - 140, y);
    ctx.lineTo(width / 2 + 140, y);
    ctx.stroke();
    y += 68;

    // Saludo exacto: «Querida [nombre]:»
    ctx.textAlign = 'left';
    ctx.fillStyle = '#734f17';
    ctx.font = 'italic 600 46px "Cormorant Garamond", Georgia, serif';
    for (const line of plan.salutationLines) {
      ctx.fillText(line, LAYOUT.marginX, y);
      y += LAYOUT.salutationLineH;
    }
    y += 14;

    // Título de la carta
    ctx.fillStyle = '#221a13';
    ctx.font = '700 54px "Cormorant Garamond", Georgia, serif';
    for (const line of plan.titleLines) {
      ctx.fillText(line, LAYOUT.marginX, y);
      y += LAYOUT.titleLineH;
    }
    y += 26;

    // Cuerpo completo del mensaje (todos los párrafos)
    ctx.fillStyle = '#2e241b';
    ctx.font = '400 31px "Plus Jakarta Sans", -apple-system, sans-serif';
    plan.bodyParagraphs.forEach((lines, idx) => {
      for (const line of lines) {
        ctx.fillText(line, LAYOUT.marginX, y);
        y += LAYOUT.bodyLineH;
      }
      if (idx < plan.bodyParagraphs.length - 1) {
        y += LAYOUT.bodyParaGap;
      }
    });

    // Caja «Mi regalo para ti en 2027»
    ctx.fillStyle = 'rgba(255, 253, 248, 0.88)';
    ctx.strokeStyle = 'rgba(180, 141, 74, 0.58)';
    ctx.lineWidth = 1.5;
    ctx.fillRect(LAYOUT.marginX, plan.boxY, plan.contentWidth, plan.boxHeight);
    ctx.strokeRect(LAYOUT.marginX, plan.boxY, plan.contentWidth, plan.boxHeight);

    let py = plan.boxY + LAYOUT.boxPadTop + 26;
    ctx.fillStyle = '#7c5616';
    ctx.font = '700 34px "Cormorant Garamond", Georgia, serif';
    ctx.fillText('Mi regalo para ti en 2027', LAYOUT.marginX + LAYOUT.boxPadX, py);
    py += 44;

    plan.purposeBlocks.forEach((blk, idx) => {
      if (blk.isLead) {
        ctx.fillStyle = '#231b14';
        ctx.font = '600 36px "Cormorant Garamond", Georgia, serif';
      } else {
        ctx.fillStyle = '#2e241b';
        ctx.font = '400 30px "Plus Jakarta Sans", -apple-system, sans-serif';
      }
      const lh = blk.isLead ? LAYOUT.purposeLeadLineH : LAYOUT.purposeBodyLineH;
      for (const line of blk.lines) {
        ctx.fillText(line, LAYOUT.marginX + LAYOUT.boxPadX, py);
        py += lh;
      }
      if (idx < plan.purposeBlocks.length - 1) {
        py += LAYOUT.purposeParaGap;
      }
    });

    // Despedida exacta: «Con todo mi amor, Jesús»
    ctx.textAlign = 'right';
    ctx.fillStyle = '#6b4a16';
    ctx.font = 'italic 600 42px "Cormorant Garamond", Georgia, serif';
    ctx.fillText('Con todo mi amor, Jesús', width - LAYOUT.marginX, plan.signatureY);

    // Pie editorial del encuentro
    ctx.textAlign = 'center';
    ctx.fillStyle = '#6b5947';
    ctx.font = 'italic 28px "Cormorant Garamond", Georgia, serif';
    ctx.fillText(
      '«Después de una vida de dar tanto... esta Navidad, permítete recibir».',
      width / 2,
      plan.footerQuoteY
    );

    ctx.font = '500 21px "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = '#876d4f';
    ctx.fillText('Juntos Recordamos · 4 de diciembre de 2026', width / 2, plan.footerDateY);

    return new Promise((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (!blob) reject(new Error('No se pudo generar la imagen.'));
        else resolve(blob);
      }, 'image/png');
    });
  }

  function sanitizeFilename(name) {
    return (
      String(name || 'carta')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-zA-Z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .toLowerCase() || 'carta'
    );
  }

  async function saveLetterAsImage(letterData) {
    const blob = await renderLetterToBlob(letterData);
    const filename = `mi-carta-belen-${sanitizeFilename(letterData.participant_name)}.png`;

    if (navigator.canShare && typeof File !== 'undefined') {
      try {
        const file = new File([blob], filename, { type: 'image/png' });
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({
            title: 'Mi carta — Un lugar para ti en Belén',
            files: [file]
          });
          return 'shared';
        }
      } catch (err) {
        if (err && err.name === 'AbortError') return 'cancelled';
      }
    }

    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    return 'downloaded';
  }

  window.BelenLetterImage = {
    computeLetterLayout,
    saveLetterAsImage
  };
})();
