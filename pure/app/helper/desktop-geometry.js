'use strict';
function scaleSeamsOf(displays) {
  const seams = new Set();
  for (let i = 0; i < displays.length; i++) {
    for (let j = 0; j < displays.length; j++) {
      if (i === j) continue;
      const a = displays[i];
      const b = displays[j];
      if (!a || !b || !a.bounds || !b.bounds) continue;
      const sa = Number(a.scaleFactor) || 1;
      const sb = Number(b.scaleFactor) || 1;
      if (sa === sb) continue; // 同缩放：窗口跨过去不会翻转，不用收余量
      // a 在左、b 在右且贴边：a 的右缘就是缝
      const abuts = Math.abs(a.bounds.x + a.bounds.width - b.bounds.x) <= 1;
      const vOverlap = a.bounds.y < b.bounds.y + b.bounds.height && b.bounds.y < a.bounds.y + a.bounds.height;
      if (abuts && vOverlap) seams.add(b.bounds.x);
    }
  }
  return [...seams].sort((p, q) => p - q);
}

/**
 * 由显示器列表算出桌面几何（屏幕坐标）。
 *
 * @param displays - 显示器列表（含 bounds/workArea/id/scaleFactor）。
 * @param primaryId - 主屏 id。
 */
function buildDeskGeometry(displays, primaryId) {
  const areas = displays.map(d=>({...d.workArea}));
  const panels = displays.map(d=>({...d.bounds}));
  const x = Math.min(...areas.map((a) => a.x));
  const y = Math.min(...areas.map((a) => a.y));
  return {
    hull: {
      x,
      y,
      width: Math.max(...areas.map((a) => a.x + a.width)) - x,
      height: Math.max(...areas.map((a) => a.y + a.height)) - y,
    },
    areas,
    panels,
    primaryIndex: Math.max(
      0,
      displays.findIndex((d) => d.id === primaryId),
    ),
    scaleSeams: scaleSeamsOf(displays),
  };
}

module.exports = { buildDeskGeometry, scaleSeamsOf };
