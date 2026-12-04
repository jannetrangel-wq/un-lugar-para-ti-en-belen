/**
 * Distribución orgánica de 1 a 30 esferas entre las ramas del árbol definitivo
 * (assets/images/belen-navidad.png, proporción exacta 3:4).
 *
 * Respeta los adornos existentes y mantiene completamente despejados:
 * - La estrella superior (y < 14%)
 * - El nacimiento iluminado en la base (y >= 67% en la zona central x = 28%..72%)
 * Incluye también las coordenadas exactas de los destellos luminosos sobre las
 * luces existentes del árbol y la escena.
 */
(function () {
  'use strict';

  // Coordenadas orgánicas en los claros de follaje para 12 participantes
  // Evita la estrella superior, las estrellas doradas colgantes y el techo del nacimiento
  const PRESET_12 = [
    { x: 50, y: 19.5 },
    { x: 35, y: 29.5 },
    { x: 64, y: 29.5 },
    { x: 25, y: 40.5 },
    { x: 50, y: 39.5 },
    { x: 75, y: 40.5 },
    { x: 19, y: 51.5 },
    { x: 42, y: 50.5 },
    { x: 69, y: 51.0 },
    { x: 16.5, y: 63.5 },
    { x: 52, y: 60.0 },
    { x: 83.5, y: 63.5 }
  ];

  // Destellos luminosos sutiles ubicados sobre las luces reales de belen-navidad.png
  const TREE_LIGHT_GLINTS = [
    { x: 50.5, y: 7.6, size: 'lg', dur: 4.8, delay: 0.2 },  // Estrella superior
    { x: 83.0, y: 8.2, size: 'md', dur: 5.2, delay: 1.4 },  // Lucero nocturno
    { x: 12.5, y: 16.5, size: 'sm', dur: 4.4, delay: 0.9 }, // Farol del arco
    { x: 40.5, y: 21.5, size: 'sm', dur: 3.8, delay: 0.4 },
    { x: 57.5, y: 22.0, size: 'sm', dur: 4.3, delay: 1.8 },
    { x: 34.0, y: 32.5, size: 'md', dur: 4.0, delay: 2.3 },
    { x: 51.5, y: 34.0, size: 'sm', dur: 3.6, delay: 0.7 },
    { x: 66.5, y: 31.0, size: 'sm', dur: 4.6, delay: 1.2 },
    { x: 27.5, y: 45.0, size: 'md', dur: 4.2, delay: 2.8 },
    { x: 43.5, y: 40.5, size: 'sm', dur: 3.9, delay: 1.5 },
    { x: 56.5, y: 45.5, size: 'sm', dur: 4.5, delay: 0.3 },
    { x: 72.0, y: 44.5, size: 'md', dur: 4.1, delay: 2.1 },
    { x: 21.0, y: 56.5, size: 'sm', dur: 3.7, delay: 1.0 },
    { x: 38.0, y: 55.5, size: 'md', dur: 4.7, delay: 2.6 },
    { x: 53.0, y: 56.5, size: 'sm', dur: 3.9, delay: 0.6 },
    { x: 70.5, y: 57.5, size: 'sm', dur: 4.4, delay: 1.9 },
    { x: 82.5, y: 61.5, size: 'sm', dur: 4.0, delay: 0.8 },
    { x: 18.5, y: 68.0, size: 'sm', dur: 4.5, delay: 2.4 },
    { x: 50.5, y: 81.5, size: 'md', dur: 5.0, delay: 1.1 }, // Luz del pesebre
    { x: 23.5, y: 84.5, size: 'sm', dur: 4.6, delay: 0.5 }, // Farol izquierdo
    { x: 78.5, y: 84.5, size: 'sm', dur: 4.8, delay: 1.7 }  // Farol derecho
  ];

  // Filas triangulares naturales para cualquier número de participantes entre 1 y 30
  function buildRows(count) {
    if (count <= 1) return [1];
    if (count === 2) return [1, 1];
    if (count === 3) return [1, 2];
    if (count === 4) return [1, 1, 2];
    if (count === 5) return [1, 2, 2];
    if (count === 6) return [1, 2, 3];
    if (count === 7) return [1, 2, 2, 2];
    if (count === 8) return [1, 2, 2, 3];
    if (count === 9) return [1, 2, 3, 3];
    if (count === 10) return [1, 2, 3, 4];
    if (count === 11) return [1, 2, 3, 2, 3];
    if (count === 12) return [1, 2, 3, 3, 3];

    const maxPerRow = count <= 18 ? 4 : 5;
    const rows = [];
    let remaining = count;
    let target = 1;

    while (remaining > 0) {
      const take = Math.min(remaining, target);
      rows.push(take);
      remaining -= take;
      if (target < maxPerRow) {
        target += 1;
      }
    }

    if (rows.length >= 2 && rows[rows.length - 1] === 1 && rows[rows.length - 2] >= 3) {
      rows[rows.length - 2] -= 1;
      rows[rows.length - 1] += 1;
    }

    return rows;
  }

  function computePositions(count) {
    if (count === 12) {
      return PRESET_12;
    }

    const rows = buildRows(count);
    const numRows = rows.length;
    const topY = count <= 6 ? 24 : 19;
    // Mantener la fila inferior despejada por encima del techo del nacimiento (67%)
    const bottomY = count <= 6 ? 58 : 61.5;
    const yStep = numRows > 1 ? (bottomY - topY) / (numRows - 1) : 0;

    const coords = [];
    rows.forEach((itemsInRow, rowIdx) => {
      const y = numRows === 1 ? 42 : topY + rowIdx * yStep;
      const progress = numRows > 1 ? rowIdx / (numRows - 1) : 0.5;
      const halfSpan = itemsInRow === 1 ? 0 : Math.min(34, 14 + progress * 21);

      for (let i = 0; i < itemsInRow; i++) {
        let x = 50;
        if (itemsInRow > 1) {
          const frac = i / (itemsInRow - 1);
          x = 50 - halfSpan + frac * (halfSpan * 2);
        }

        // En la última fila, las esferas laterales pueden bajar suavemente flanqueando el nacimiento
        // mientras las centrales permanecen arriba de y=61% para dejar despejado el techo del pesebre
        let adjustedY = y;
        const isLastRow = rowIdx === numRows - 1;
        if (isLastRow && (x < 26 || x > 74)) {
          adjustedY = Math.min(64, y + 2.2);
        } else if (x >= 28 && x <= 72) {
          adjustedY = Math.min(61, adjustedY);
        }

        coords.push({
          x: Number(x.toFixed(1)),
          y: Number(adjustedY.toFixed(1))
        });
      }
    });

    return coords;
  }

  window.BelenTreeLayout = {
    computePositions,
    TREE_LIGHT_GLINTS
  };
})();
