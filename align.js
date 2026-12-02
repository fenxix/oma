// Математика выравнивания столов. Бокс стола: { w, h, cx, cy } в пикселях, cx/cy — центр.
// Функция меняет cx/cy и возвращает те же боксы.
export function arrange(boxes, op) {
  const L = Math.min(...boxes.map(b => b.cx - b.w / 2)), R = Math.max(...boxes.map(b => b.cx + b.w / 2));
  const T = Math.min(...boxes.map(b => b.cy - b.h / 2)), B = Math.max(...boxes.map(b => b.cy + b.h / 2));
  switch (op) {
    case 'left': boxes.forEach(b => { b.cx = L + b.w / 2; }); break;
    case 'right': boxes.forEach(b => { b.cx = R - b.w / 2; }); break;
    case 'hcenter': boxes.forEach(b => { b.cx = (L + R) / 2; }); break;
    case 'top': boxes.forEach(b => { b.cy = T + b.h / 2; }); break;
    case 'bottom': boxes.forEach(b => { b.cy = B - b.h / 2; }); break;
    case 'vcenter': boxes.forEach(b => { b.cy = (T + B) / 2; }); break;
    // Одинаковые промежутки между столами, крайние остаются на месте
    case 'hdist': {
      const s = [...boxes].sort((a, b) => a.cx - b.cx), gap = (R - L - s.reduce((a, b) => a + b.w, 0)) / (s.length - 1);
      let x = L; for (const b of s) { b.cx = x + b.w / 2; x += b.w + gap; }
      break;
    }
    case 'vdist': {
      const s = [...boxes].sort((a, b) => a.cy - b.cy), gap = (B - T - s.reduce((a, b) => a + b.h, 0)) / (s.length - 1);
      let y = T; for (const b of s) { b.cy = y + b.h / 2; y += b.h + gap; }
      break;
    }
  }
  return boxes;
}
