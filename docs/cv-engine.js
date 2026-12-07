/**
 * KONA HookScan Pure-Client Computer Vision Engine (Mobile-Hardened v2)
 * Runs 100% in browser (zero uploads, zero external dependencies).
 * Supports ROI crop, 2D integral-image Bradley adaptive local thresholding,
 * perspective-corrected PCA coin major-axis calibration, and category filtering.
 */

export const REF_SPECS = {
  bank_card: { id: "bank_card", label: "Any Bank / ID Card (85.6 mm)", mode: "card", mm: 85.6, shortMm: 53.98 },
  kona_cr80: { id: "kona_cr80", label: "KONA CR80 Card (85.6 mm)", mode: "card", mm: 85.6, shortMm: 53.98 },
  manual: { id: "manual", label: "Manual 2-Point Caliper", mode: "manual", mm: 25.0 },
  none: { id: "none", label: "No Reference (Shape Only)", mode: "none", mm: null },
  euro: { id: "euro", label: "1 Euro Coin (23.25 mm)", mode: "coin", mm: 23.25 },
  quarter: { id: "quarter", label: "US Quarter (24.26 mm)", mode: "coin", mm: 24.26 },
  cny: { id: "cny", label: "1 CNY Coin (25.00 mm)", mode: "coin", mm: 25.0 },
  gbp: { id: "gbp", label: "UK £1 Coin (23.43 mm)", mode: "coin", mm: 23.43 },
  jpy: { id: "jpy", label: "100 Yen Coin (22.60 mm)", mode: "coin", mm: 22.6 },
  aud: { id: "aud", label: "1 AUD Coin (25.00 mm)", mode: "coin", mm: 25.0 },
};

function otsuThreshold(gray) {
  const hist = new Int32Array(256);
  const n = gray.length;
  for (let i = 0; i < n; i++) hist[gray[i]]++;
  let sumTotal = 0;
  for (let i = 0; i < 256; i++) sumTotal += i * hist[i];

  let sumB = 0;
  let wB = 0;
  let bestVar = -1;
  let thresh = 128;
  for (let i = 0; i < 256; i++) {
    wB += hist[i];
    if (wB === 0) continue;
    const wF = n - wB;
    if (wF === 0) break;
    sumB += i * hist[i];
    const mB = sumB / wB;
    const mF = (sumTotal - sumB) / wF;
    const varBetween = wB * wF * (mB - mF) * (mB - mF);
    if (varBetween > bestVar) {
      bestVar = varBetween;
      thresh = i;
    }
  }
  return thresh;
}

/**
 * 2D Integral-Image Bradley-Roth adaptive local thresholding inside ROI.
 * Handles strong directional lamp shadows and uneven phone exposure in O(w*h).
 */
function buildAdaptiveMask(gray, w, h, bias = 0) {
  const W1 = w + 1;
  const integ = new Float64Array(W1 * (h + 1));
  for (let y = 0; y < h; y++) {
    let rowSum = 0;
    const gOff = y * w;
    const iPrev = y * W1;
    const iCurr = (y + 1) * W1;
    for (let x = 0; x < w; x++) {
      rowSum += gray[gOff + x];
      integ[iCurr + x + 1] = integ[iPrev + x + 1] + rowSum;
    }
  }

  const r = Math.max(32, Math.round(0.15 * Math.max(w, h)));
  const frac = Math.max(0.08, Math.min(0.40, 0.165 - bias * 0.0045));
  const mult = 1.0 - frac;
  const minDiff = Math.max(14, Math.round(26 - bias * 0.35));
  const mask = new Uint8Array(w * h);

  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r);
    const y1 = Math.min(h - 1, y + r);
    const i0 = y0 * W1;
    const i1 = (y1 + 1) * W1;
    const rowH = y1 - y0 + 1;
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r);
      const x1 = Math.min(w - 1, x + r);
      const area = (x1 - x0 + 1) * rowH;
      const sum = integ[i1 + x1 + 1] - integ[i0 + x1 + 1] - integ[i1 + x0] + integ[i0 + x0];
      const localMean = sum / area;
      const g = gray[y * w + x];
      if (g < localMean * mult && (localMean - g) >= minDiff) {
        mask[y * w + x] = 1;
      }
    }
  }
  return mask;
}

function findConnectedComponents(mask, w, h, minArea = 60) {
  const visited = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  const comps = [];

  for (let y0 = 0; y0 < h; y0++) {
    for (let x0 = 0; x0 < w; x0++) {
      const idx0 = y0 * w + x0;
      if (!mask[idx0] || visited[idx0]) continue;
      let head = 0;
      let tail = 0;
      queue[tail++] = idx0;
      visited[idx0] = 1;

      let minX = x0, maxX = x0, minY = y0, maxY = y0;
      let sumX = 0, sumY = 0;

      while (head < tail) {
        const idx = queue[head++];
        const cy = (idx / w) | 0;
        const cx = idx - cy * w;
        if (cx < minX) minX = cx;
        if (cx > maxX) maxX = cx;
        if (cy < minY) minY = cy;
        if (cy > maxY) maxY = cy;
        sumX += cx;
        sumY += cy;

        if (cy > 0 && mask[idx - w] && !visited[idx - w]) {
          visited[idx - w] = 1; queue[tail++] = idx - w;
        }
        if (cy < h - 1 && mask[idx + w] && !visited[idx + w]) {
          visited[idx + w] = 1; queue[tail++] = idx + w;
        }
        if (cx > 0 && mask[idx - 1] && !visited[idx - 1]) {
          visited[idx - 1] = 1; queue[tail++] = idx - 1;
        }
        if (cx < w - 1 && mask[idx + 1] && !visited[idx + 1]) {
          visited[idx + 1] = 1; queue[tail++] = idx + 1;
        }
      }

      if (tail >= minArea) {
        const bw = maxX - minX + 1;
        const bh = maxY - minY + 1;
        // Skip full-border frame artifacts
        if (bw > w * 0.96 && bh > h * 0.96) continue;
        const pixels = queue.slice(0, tail);
        comps.push({
          id: comps.length,
          area: tail,
          pixels,
          x0: minX,
          y0: minY,
          x1: maxX,
          y1: maxY,
          bw,
          bh,
          cx: sumX / tail,
          cy: sumY / tail,
          fillRatio: tail / (bw * bh),
          bboxAspect: Math.max(bw, bh) / Math.max(1, Math.min(bw, bh)),
        });
      }
    }
  }
  comps.sort((a, b) => b.area - a.area);
  return comps;
}

/**
 * Fill interior holes of a binary bounding box via border flood-fill,
 * so coins with bright faces or shiny rims still compute true solid circularity.
 */
function computeSolidArea(comp, w, h) {
  const pad = 2;
  const x0 = Math.max(0, comp.x0 - pad);
  const y0 = Math.max(0, comp.y0 - pad);
  const x1 = Math.min(w - 1, comp.x1 + pad);
  const y1 = Math.min(h - 1, comp.y1 + pad);
  const rw = x1 - x0 + 1;
  const rh = y1 - y0 + 1;
  const grid = new Uint8Array(rw * rh);
  for (let i = 0; i < comp.pixels.length; i++) {
    const idx = comp.pixels[i];
    const py = (idx / w) | 0;
    const px = idx - py * w;
    grid[(py - y0) * rw + (px - x0)] = 1;
  }
  const ext = new Uint8Array(rw * rh);
  const q = new Int32Array(rw * rh);
  let head = 0, tail = 0;
  q[tail++] = 0;
  ext[0] = 1;
  while (head < tail) {
    const cur = q[head++];
    const cy = (cur / rw) | 0;
    const cx = cur - cy * rw;
    const nbrs = [
      cy > 0 ? cur - rw : -1,
      cy < rh - 1 ? cur + rw : -1,
      cx > 0 ? cur - 1 : -1,
      cx < rw - 1 ? cur + 1 : -1,
    ];
    for (const nb of nbrs) {
      if (nb >= 0 && !ext[nb] && !grid[nb]) {
        ext[nb] = 1;
        q[tail++] = nb;
      }
    }
  }
  let solidArea = 0;
  for (let i = 0; i < grid.length; i++) {
    if (!ext[i]) solidArea++;
  }
  return solidArea;
}

function fillComponentInterior(comp, w, h) {
  return computeSolidArea(comp, w, h) / (comp.bw * comp.bh);
}

/**
 * Compute rotated PCA oriented bounding box + interior-filled solidity for ISO CR80 cards.
 */
function measureOrientedRect(comp, w, h) {
  const nPix = comp.pixels.length;
  let cxx = 0, cyy = 0, cxy = 0;
  for (let i = 0; i < nPix; i++) {
    const idx = comp.pixels[i];
    const py = (idx / w) | 0;
    const px = idx - py * w;
    const dx = px - comp.cx;
    const dy = py - comp.cy;
    cxx += dx * dx; cyy += dy * dy; cxy += dx * dy;
  }
  cxx /= nPix; cyy /= nPix; cxy /= nPix;
  const theta = 0.5 * Math.atan2(2 * cxy, cxx - cyy);
  const cosT = Math.cos(theta);
  const sinT = Math.sin(theta);

  let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
  for (let i = 0; i < nPix; i++) {
    const idx = comp.pixels[i];
    const py = (idx / w) | 0;
    const px = idx - py * w;
    const dx = px - comp.cx;
    const dy = py - comp.cy;
    const u = dx * cosT + dy * sinT;
    const v = -dx * sinT + dy * cosT;
    if (u < minU) minU = u;
    if (u > maxU) maxU = u;
    if (v < minV) minV = v;
    if (v > maxV) maxV = v;
  }

  const spanU = Math.max(2, maxU - minU + 1);
  const spanV = Math.max(2, maxV - minV + 1);
  const longSide = Math.max(spanU, spanV);
  const shortSide = Math.min(spanU, spanV);
  const toImg = (u, v) => [comp.cx + u * cosT - v * sinT, comp.cy + u * sinT + v * cosT];
  const obbCorners = [
    toImg(minU, minV),
    toImg(maxU, minV),
    toImg(maxU, maxV),
    toImg(minU, maxV),
  ];
  const solidArea = computeSolidArea(comp, w, h);
  const solidObbFill = solidArea / Math.max(1, longSide * shortSide);
  const obbAspect = longSide / Math.max(1, shortSide);
  return { longSide, shortSide, obbAspect, obbCorners, solidObbFill };
}

function detectCalibration(comps, refSpec, imgData, w, h) {
  if (!refSpec || refSpec.mode === "none") {
    return { status: "none", pxPerMm: null, note: "Quick Match Mode (No Card Needed) — matching KONA silhouette & gauge" };
  }
  if (refSpec.mode === "manual") {
    return { status: "manual", pxPerMm: null, note: "Drag 2 cyan caliper points over known reference" };
  }

  if (refSpec.mode === "coin") {
    let bestCoin = null;
    let bestScore = -1;
    for (const c of comps) {
      if (c.area < 400) continue;
      if (c.bboxAspect > 1.24) continue;
      const solidFill = fillComponentInterior(c, w, h);
      // Circle fill ratio = pi/4 ≈ 0.785
      if (solidFill < 0.65 || solidFill > 0.89) continue;
      const circleErr = Math.abs(solidFill - 0.7854);
      const aspErr = Math.abs(c.bboxAspect - 1.0);
      const score = (1.0 - circleErr * 4.0) + (1.0 - aspErr * 2.5) + Math.min(0.4, c.area / (w * h) * 3);
      if (score > bestScore) {
        bestScore = score;
        bestCoin = { c, solidFill };
      }
    }
    if (!bestCoin) {
      return { status: "warn", pxPerMm: null, note: "Coin not auto-detected — drag Crop ROI onto paper/coin or adjust Threshold" };
    }
    const { c } = bestCoin;
    // Perspective-aware diameter: major axis along rotated ellipse stays unforeshortened under oblique tilt
    const nPix = c.pixels.length;
    let cxx = 0, cyy = 0, cxy = 0;
    for (let i = 0; i < nPix; i++) {
      const idx = c.pixels[i];
      const py = (idx / w) | 0;
      const px = idx - py * w;
      const dx = px - c.cx;
      const dy = py - c.cy;
      cxx += dx * dx; cyy += dy * dy; cxy += dx * dy;
    }
    cxx /= nPix; cyy /= nPix; cxy /= nPix;
    const theta = 0.5 * Math.atan2(2 * cxy, cxx - cyy);
    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);
    let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
    for (let i = 0; i < nPix; i++) {
      const idx = c.pixels[i];
      const py = (idx / w) | 0;
      const px = idx - py * w;
      const dx = px - c.cx;
      const dy = py - c.cy;
      const u = dx * cosT + dy * sinT;
      const v = -dx * sinT + dy * cosT;
      if (u < minU) minU = u;
      if (u > maxU) maxU = u;
      if (v < minV) minV = v;
      if (v > maxV) maxV = v;
    }
    const majorPx = Math.max(c.bw, c.bh, maxU - minU + 1);
    const minorPx = Math.min(c.bw, c.bh, maxV - minV + 1);
    const diamPx = majorPx;
    const pxPerMm = diamPx / refSpec.mm;
    const tiltPct = ((majorPx - minorPx) / Math.max(1, majorPx)) * 100;
    return {
      status: tiltPct > 14 ? "warn" : "ok",
      pxPerMm,
      diamPx,
      tiltPct,
      usedCompId: c.id,
      bbox: [c.x0, c.y0, c.bw, c.bh],
      center: [c.x0 + c.bw / 2, c.y0 + c.bh / 2],
      method: `Auto Coin (${refSpec.label})`,
      note: tiltPct > 14
        ? `Oblique angle (${tiltPct.toFixed(0)}% tilt) — major-axis compensated (${pxPerMm.toFixed(2)} px/mm)`
        : `Calibrated via ${refSpec.label} (${pxPerMm.toFixed(2)} px/mm)`,
    };
  }

  if (refSpec.mode === "card") {
    // Strategy 1: Solid or hollow-rimmed dark/colored ISO CR80 card (flat or tilted)
    let bestCard = null;
    for (const c of comps) {
      if (c.bw * c.bh < w * h * 0.06) continue;
      const obb = measureOrientedRect(c, w, h);
      if (obb.solidObbFill >= 0.72 && obb.obbAspect >= 1.38 && obb.obbAspect <= 1.80) {
        if (!bestCard || obb.longSide > bestCard.obb.longSide) {
          bestCard = { c, obb };
        }
      }
    }
    if (bestCard) {
      const { c, obb } = bestCard;
      const pxPerMm = obb.longSide / refSpec.mm;
      const expectedShort = pxPerMm * (refSpec.shortMm || 53.98);
      const tiltPct = (Math.abs(obb.shortSide - expectedShort) / Math.max(1, expectedShort)) * 100;
      return {
        status: tiltPct > 14 ? "warn" : "ok",
        pxPerMm,
        usedCompId: c.id,
        excludeRect: [c.x0 - 4, c.y0 - 4, c.x1 + 4, c.y1 + 4],
        bbox: [c.x0, c.y0, c.bw, c.bh],
        obbCorners: obb.obbCorners,
        center: [c.x0 + c.bw / 2, c.y0 + c.bh / 2],
        method: "Auto Bank/CR80 Card (85.6 × 54.0 mm)",
        note: tiltPct > 14
          ? `Card tilted (${tiltPct.toFixed(0)}% skew) — hold camera flatter (${pxPerMm.toFixed(2)} px/mm)`
          : `Calibrated via ISO CR80 Card (${pxPerMm.toFixed(2)} px/mm)`,
      };
    }

    // Strategy 2: Printed white-body KONA CR80 Calibration Card (top/bottom rulers + purple KONA block + drop shadow)
    const { data } = imgData;
    let bgR = 0, bgG = 0, bgB = 0, bgN = 0;
    for (let x = 0; x < w; x += 4) {
      for (const y of [2, h - 3]) {
        const p = (y * w + x) * 4;
        bgR += data[p]; bgG += data[p + 1]; bgB += data[p + 2]; bgN++;
      }
    }
    bgR /= bgN; bgG /= bgN; bgB /= bgN;

    const cardMask = new Uint8Array(w * h);
    for (let i = 0, p = 0; i < w * h; i++, p += 4) {
      const dr = Math.abs(data[p] - bgR);
      const dg = Math.abs(data[p + 1] - bgG);
      const db = Math.abs(data[p + 2] - bgB);
      if (dr > 11 || dg > 11 || db > 11) cardMask[i] = 1;
    }
    const bridged = new Uint8Array(w * h);
    for (let y = 2; y < h - 2; y++) {
      for (let x = 2; x < w - 2; x++) {
        const idx = y * w + x;
        if (
          cardMask[idx] || cardMask[idx - 1] || cardMask[idx + 1] ||
          cardMask[idx - 2] || cardMask[idx + 2] ||
          cardMask[idx - w] || cardMask[idx + w] ||
          cardMask[idx - 2 * w] || cardMask[idx + 2 * w]
        ) {
          bridged[idx] = 1;
        }
      }
    }
    const cardComps = findConnectedComponents(bridged, w, h, w * h * 0.03);
    for (const cc of cardComps) {
      const obb = measureOrientedRect(cc, w, h);
      if (obb.obbAspect >= 1.38 && obb.obbAspect <= 1.82 && obb.longSide > w * 0.30) {
        const pxPerMm = obb.longSide / refSpec.mm;
        return {
          status: "ok",
          pxPerMm,
          usedCompId: -1,
          excludeRect: [cc.x0 - 4, cc.y0 - 4, cc.x1 + 4, cc.y1 + 4],
          bbox: [cc.x0, cc.y0, cc.bw, cc.bh],
          obbCorners: obb.obbCorners,
          center: [cc.x0 + cc.bw / 2, cc.y0 + cc.bh / 2],
          method: "Auto KONA CR80 Card (85.6 × 54.0 mm)",
          note: `Calibrated via KONA CR80 card (${pxPerMm.toFixed(2)} px/mm)`,
        };
      }
    }

    return { status: "warn", pxPerMm: null, note: "Bank/CR80 Card not detected — flip dark/printed side up or use Crop ROI" };
  }

  return { status: "none", pxPerMm: null, note: "Unknown reference" };
}

function insideRect(cx, cy, rect) {
  return rect && cx >= rect[0] && cx <= rect[2] && cy >= rect[1] && cy <= rect[3];
}

function selectHookComponent(comps, cal, w, h) {
  let best = null;
  let bestScore = -1;
  for (const c of comps) {
    if (cal.usedCompId === c.id) continue;
    if (cal.excludeRect && insideRect(c.cx, c.cy, cal.excludeRect)) continue;
    if (c.area < 120) continue;
    // Hooks are slender (low fillRatio < 0.52), not solid coins/cards
    const slenderBonus = c.fillRatio < 0.45 ? 1.8 : (c.fillRatio < 0.65 ? 1.0 : 0.25);
    const score = c.area * slenderBonus;
    if (score > bestScore) {
      bestScore = score;
      best = c;
    }
  }
  return best;
}

function computeHookFeatures(comp, mask, w, h, pxPerMm) {
  const n = comp.pixels.length;
  const xs = new Float32Array(n);
  const ys = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const idx = comp.pixels[i];
    const py = (idx / w) | 0;
    const px = idx - py * w;
    xs[i] = px;
    ys[i] = py;
  }

  const mx = comp.cx;
  const my = comp.cy;
  let cxx = 0, cyy = 0, cxy = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - mx;
    const dy = ys[i] - my;
    cxx += dx * dx;
    cyy += dy * dy;
    cxy += dx * dy;
  }
  cxx /= n; cyy /= n; cxy /= n;

  const theta = 0.5 * Math.atan2(2 * cxy, cxx - cyy);
  const rot = Math.PI / 2 - theta;
  const cosR = Math.cos(rot);
  const sinR = Math.sin(rot);

  let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
  const us = new Float32Array(n);
  const vs = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - mx;
    const dy = ys[i] - my;
    const u = dx * cosR - dy * sinR;
    const v = dx * sinR + dy * cosR;
    us[i] = u;
    vs[i] = v;
    if (u < minU) minU = u;
    if (u > maxU) maxU = u;
    if (v < minV) minV = v;
    if (v > maxV) maxV = v;
  }

  const bw = Math.max(2, maxU - minU + 1);
  const bh = Math.max(2, maxV - minV + 1);
  const cu = 0.5 * (minU + maxU);
  const cv = 0.5 * (minV + maxV);

  // Build component lookup set for clean inverse mapping
  const compSet = new Uint8Array(w * h);
  for (let i = 0; i < n; i++) compSet[comp.pixels[i]] = 1;

  const G = 48;
  const pad = 4.0;
  const s = (G - 2 * pad) / Math.max(bw, bh);
  const grid = new Float32Array(G * G);
  const cosInv = cosR;
  const sinInv = -sinR;

  for (let gy = 0; gy < G; gy++) {
    const vv = (gy - G / 2 + 0.5) / s + cv;
    for (let gx = 0; gx < G; gx++) {
      const uu = (gx - G / 2 + 0.5) / s + cu;
      const ox = Math.round(mx + uu * cosInv - vv * sinInv);
      const oy = Math.round(my + uu * sinInv + vv * cosInv);
      if (ox >= 0 && ox < w && oy >= 0 && oy < h && compSet[oy * w + ox]) {
        grid[gy * G + gx] = 1.0;
      }
    }
  }

  const blurred = new Float32Array(G * G);
  for (let gy = 0; gy < G; gy++) {
    for (let gx = 0; gx < G; gx++) {
      let acc = 0, wsum = 0;
      for (let ky = -1; ky <= 1; ky++) {
        for (let kx = -1; kx <= 1; kx++) {
          const ny = gy + ky, nx = gx + kx;
          if (ny >= 0 && ny < G && nx >= 0 && nx < G) {
            const wt = (kx === 0 && ky === 0) ? 4 : (kx === 0 || ky === 0 ? 2 : 1);
            acc += grid[ny * G + nx] * wt;
            wsum += wt;
          }
        }
      }
      blurred[gy * G + gx] = acc / wsum;
    }
  }

  // Oriented bounding box 4 corners in working image coords
  const toImg = (u, v) => [
    mx + u * cosInv - v * sinInv,
    my + u * sinInv + v * cosInv,
  ];
  const obbCorners = [
    toImg(minU, minV),
    toImg(maxU, minV),
    toImg(maxU, maxV),
    toImg(minU, maxV),
  ];

  // Lower-half span proxy for Gap
  let lowMinU = Infinity, lowMaxU = -Infinity, lowCount = 0;
  for (let i = 0; i < n; i++) {
    if (vs[i] > minV + bh * 0.45) {
      if (us[i] < lowMinU) lowMinU = us[i];
      if (us[i] > lowMaxU) lowMaxU = us[i];
      lowCount++;
    }
  }
  const estGapPx = lowCount > 5 ? Math.max(2, (lowMaxU - lowMinU) * 0.84) : bw * 0.84;

  const aspect = bh / bw;
  const solidity = n / (bw * bh);
  const wireRatio = n / (bh * bh);
  const wireClass = wireRatio > 0.042 ? "Heavy-Wire (3X–4X)" : (wireRatio > 0.024 ? "Standard Forged" : "Fine / Light Wire");

  // Sample foreground pixels for lightweight contour HUD overlay (up to ~650 pts)
  const stride = Math.max(1, Math.floor(n / 650));
  const contourSample = [];
  for (let i = 0; i < n; i += stride) {
    contourSample.push([xs[i], ys[i]]);
  }

  return {
    bbox: [comp.x0, comp.y0, comp.bw, comp.bh],
    obbCorners,
    obbCenter: toImg(cu, cv),
    rotRad: rot,
    lengthPx: bh,
    widthPx: bw,
    estGapPx,
    lengthMm: pxPerMm ? bh / pxPerMm : null,
    widthMm: pxPerMm ? bw / pxPerMm : null,
    estGapMm: pxPerMm ? estGapPx / pxPerMm : null,
    ratioLW: aspect,
    aspect,
    solidity,
    wireRatio,
    wireClass,
    contourSample,
    blurred48: blurred,
  };
}

function matchCatalog(hookFeat, referenceDb, categoryFilter = "all") {
  const G = referenceDb.gridSize || 48;
  const q = hookFeat.blurred48;

  const pool = (!categoryFilter || categoryFilter === "all")
    ? referenceDb.models
    : referenceDb.models.filter((m) => m.category === categoryFilter);

  // Build 4 canonical flip variants of query desc48: 0=orig, 1=flipX, 2=flipY, 3=flipXY
  const qVars = [new Float32Array(G * G), new Float32Array(G * G), new Float32Array(G * G), new Float32Array(G * G)];
  const qNorms = new Float32Array(4);
  for (let y = 0; y < G; y++) {
    for (let x = 0; x < G; x++) {
      const val = q[y * G + x];
      const idx0 = y * G + x;
      const idx1 = y * G + (G - 1 - x);
      const idx2 = (G - 1 - y) * G + x;
      const idx3 = (G - 1 - y) * G + (G - 1 - x);
      qVars[0][idx0] = val;
      qVars[1][idx1] = val;
      qVars[2][idx2] = val;
      qVars[3][idx3] = val;
    }
  }
  for (let k = 0; k < 4; k++) {
    let s2 = 0;
    for (let i = 0; i < G * G; i++) s2 += qVars[k][i] * qVars[k][i];
    qNorms[k] = Math.sqrt(s2) || 1;
  }

  const results = [];
  for (const m of pool) {
    let mNorm2 = 0;
    for (let i = 0; i < m.desc48.length; i++) mNorm2 += m.desc48[i] * m.desc48[i];
    const mNorm = Math.sqrt(mNorm2) || 1;

    let bestCos = -1;
    let bestFlip = 0;
    for (let k = 0; k < 4; k++) {
      let dot = 0;
      const qv = qVars[k];
      for (let i = 0; i < G * G; i++) {
        dot += qv[i] * m.desc48[i];
      }
      const cos = dot / (qNorms[k] * mNorm);
      if (cos > bestCos) {
        bestCos = cos;
        bestFlip = k;
      }
    }

    const aspectSim = Math.exp(-Math.pow(Math.log(Math.max(0.2, hookFeat.aspect) / Math.max(0.2, m.aspect)), 2) / 0.14);
    const solidSim = Math.exp(-Math.pow((hookFeat.solidity - m.solidity) / 0.055, 2));
    const wireSim = Math.exp(-Math.pow(Math.log(Math.max(0.005, hookFeat.wireRatio) / Math.max(0.005, m.wireRatio)), 2) / 0.28);

    const combined = bestCos * 0.62 + aspectSim * 0.18 + solidSim * 0.10 + wireSim * 0.10;
    results.push({
      ...m,
      score: combined,
      scorePct: Math.min(99.5, Math.max(12, combined * 100)),
      cosine: bestCos,
      bestFlip,
    });
  }

  results.sort((a, b) => b.score - a.score);
  return results.slice(0, 5);
}

/**
 * Main CV entry point.
 */
export function analyzeHookPhoto(sourceEl, options, referenceDb) {
  const t0 = performance.now();
  const origW = sourceEl.naturalWidth || sourceEl.videoWidth || sourceEl.width;
  const origH = sourceEl.naturalHeight || sourceEl.videoHeight || sourceEl.height;

  // Optional ROI crop in normalized [0..1] original image coordinates
  const roi = options.roi;
  const hasRoi = roi && (roi.x1 - roi.x0 > 0.08) && (roi.y1 - roi.y0 > 0.08);
  const sx = hasRoi ? Math.max(0, Math.round(roi.x0 * origW)) : 0;
  const sy = hasRoi ? Math.max(0, Math.round(roi.y0 * origH)) : 0;
  const sw = hasRoi ? Math.max(16, Math.min(origW - sx, Math.round((roi.x1 - roi.x0) * origW))) : origW;
  const sh = hasRoi ? Math.max(16, Math.min(origH - sy, Math.round((roi.y1 - roi.y0) * origH))) : origH;

  const maxDim = 820;
  const scale = Math.min(1.0, maxDim / Math.max(sw, sh));
  const w = Math.max(1, Math.round(sw * scale));
  const h = Math.max(1, Math.round(sh * scale));

  const off = document.createElement("canvas");
  off.width = w;
  off.height = h;
  const ctx = off.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(sourceEl, sx, sy, sw, sh, 0, 0, w, h);
  const imgData = ctx.getImageData(0, 0, w, h);
  const data = imgData.data;

  const gray = new Uint8Array(w * h);
  let borderSum = 0, borderCnt = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const p = i * 4;
      const lum = Math.round(0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2]);
      gray[i] = lum;
      if (y === 0 || y === h - 1 || x === 0 || x === w - 1) {
        borderSum += lum;
        borderCnt++;
      }
    }
  }

  const inverted = borderSum / Math.max(1, borderCnt) < 115;
  if (inverted) {
    for (let i = 0; i < gray.length; i++) gray[i] = 255 - gray[i];
  }

  const otsu = otsuThreshold(gray);
  const bias = Number(options.thresholdBias || 0);
  const thresh = Math.max(15, Math.min(242, Math.min(228, otsu) + bias));
  const lightingMode = options.lightingMode === "global" ? "global" : "adaptive";

  let mask;
  if (lightingMode === "adaptive") {
    mask = buildAdaptiveMask(gray, w, h, bias);
  } else {
    mask = new Uint8Array(w * h);
    for (let i = 0; i < gray.length; i++) {
      if (gray[i] <= thresh) mask[i] = 1;
    }
  }

  const comps = findConnectedComponents(mask, w, h, 80);
  const refSpec = REF_SPECS[options.refType] || REF_SPECS.euro;

  let cal;
  if (options.refType === "manual" && options.manualCal && options.manualCal.p1 && options.manualCal.p2) {
    const dx = (options.manualCal.p2[0] - options.manualCal.p1[0]) * scale;
    const dy = (options.manualCal.p2[1] - options.manualCal.p1[1]) * scale;
    const distPx = Math.hypot(dx, dy);
    const knownMm = Math.max(1, Number(options.manualCal.knownMm || 25));
    const pxPerMm = distPx / knownMm;
    cal = {
      status: distPx > 10 ? "ok" : "manual",
      pxPerMm: distPx > 10 ? pxPerMm : null,
      method: `Manual 2-Pt (${knownMm} mm)`,
      note: distPx > 10 ? `Manual Caliper: ${pxPerMm.toFixed(2)} px/mm` : "Drag caliper handles onto reference",
    };
  } else {
    cal = detectCalibration(comps, refSpec, imgData, w, h);
  }

  const hookComp = selectHookComponent(comps, cal, w, h);
  let hook = null;
  let matches = [];
  if (hookComp) {
    hook = computeHookFeatures(hookComp, mask, w, h, cal.pxPerMm);
    matches = matchCatalog(hook, referenceDb, options.categoryFilter || "all");
  }

  // Offset coordinates back into full-image working space so viewport canvas aligns cleanly with ROI
  const offX = sx * scale;
  const offY = sy * scale;
  if (offX !== 0 || offY !== 0) {
    if (cal && cal.bbox) {
      cal.bbox[0] += offX;
      cal.bbox[1] += offY;
    }
    if (cal && cal.center) {
      cal.center[0] += offX;
      cal.center[1] += offY;
    }
    if (cal && cal.obbCorners) {
      for (const pt of cal.obbCorners) {
        pt[0] += offX;
        pt[1] += offY;
      }
    }
    if (hook) {
      hook.bbox[0] += offX;
      hook.bbox[1] += offY;
      hook.obbCenter[0] += offX;
      hook.obbCenter[1] += offY;
      for (const c of hook.obbCorners) {
        c[0] += offX;
        c[1] += offY;
      }
      for (const p of hook.contourSample) {
        p[0] += offX;
        p[1] += offY;
      }
    }
  }

  return {
    origW,
    origH,
    workW: w,
    workH: h,
    scale,
    lightingMode,
    roiOrigRect: [sx, sy, sw, sh],
    threshold: thresh,
    otsu,
    inverted,
    calibration: cal,
    hook,
    matches,
    latencyMs: Math.round(performance.now() - t0),
  };
}
