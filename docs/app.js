import { REF_SPECS, analyzeHookPhoto } from "./cv-engine.js";

const SAMPLES = {
  bank_card_h14401: { src: "assets/samples/sample_bank_card_h14401.jpg", ref: "bank_card", useRoi: false },
  shadow_clutter: {
    src: "assets/samples/sample_shadow_clutter.jpg",
    ref: "bank_card",
    useRoi: true,
    defaultRoi: { x0: 0.13, y0: 0.13, x1: 0.87, y1: 0.87 },
    lighting: "adaptive",
  },
  ewg_card: { src: "assets/samples/sample_ewg_card.jpg", ref: "kona_cr80", useRoi: false },
  inline_quarter: { src: "assets/samples/sample_inline_quarter.jpg", ref: "quarter", useRoi: false },
  raw_h11201: { src: "assets/samples/raw_h11201_test.jpg", ref: "none", useRoi: false },
};

const els = {
  dbCount: document.getElementById("dbCount"),
  cameraFileInput: document.getElementById("cameraFileInput"),
  fileInput: document.getElementById("fileInput"),
  btnCamera: document.getElementById("btnCamera"),
  cameraPanel: document.getElementById("cameraPanel"),
  cameraVideo: document.getElementById("cameraVideo"),
  reticleLeft: document.getElementById("reticleLeft"),
  reticleRight: document.getElementById("reticleRight"),
  cameraGuideText: document.getElementById("cameraGuideText"),
  btnSnap: document.getElementById("btnSnap"),
  btnCloseCam: document.getElementById("btnCloseCam"),
  modeSwitcher: document.getElementById("modeSwitcher"),
  quickGrid: document.querySelector(".quick-grid"),
  refFieldWrap: document.getElementById("refFieldWrap"),
  refSelect: document.getElementById("refSelect"),
  manualMmWrap: document.getElementById("manualMmWrap"),
  manualMmInput: document.getElementById("manualMmInput"),
  lightingSelect: document.getElementById("lightingSelect"),
  threshSlider: document.getElementById("threshSlider"),
  threshVal: document.getElementById("threshVal"),
  chkRoi: document.getElementById("chkRoi"),
  btnResetRoi: document.getElementById("btnResetRoi"),
  chkOverlay: document.getElementById("chkOverlay"),
  chkMask: document.getElementById("chkMask"),
  latencyBadge: document.getElementById("latencyBadge"),
  canvasDropZone: document.getElementById("canvasDropZone"),
  dropHint: document.getElementById("dropHint"),
  canvas: document.getElementById("viewportCanvas"),
  calStatusBanner: document.getElementById("calStatusBanner"),
  calStatusText: document.getElementById("calStatusText"),
  scaleBadge: document.getElementById("scaleBadge"),
  valLength: document.getElementById("valLength"),
  valWidth: document.getElementById("valWidth"),
  valGap: document.getElementById("valGap"),
  valRatio: document.getElementById("valRatio"),
  categoryFilterBar: document.getElementById("categoryFilterBar"),
  poolBadge: document.getElementById("poolBadge"),
  matchList: document.getElementById("matchList"),
  btnCopySpec: document.getElementById("btnCopySpec"),
  copyFeedback: document.getElementById("copyFeedback"),
  desktopQrWrap: document.getElementById("desktopQrWrap"),
  desktopUrlText: document.getElementById("desktopUrlText"),
  btnCopyLink: document.getElementById("btnCopyLink"),
  copyLinkFeedback: document.getElementById("copyLinkFeedback"),
  localHostHint: document.getElementById("localHostHint"),
};

let referenceDb = null;
let currentImg = null;
let lastResult = null;
let selectedMatchIdx = 0;
let activeCategory = "all";
let lastMeasureRef = "bank_card";
let manualCal = { p1: null, p2: null, knownMm: 25.0 };
let draggingHandle = null;
let roiRect = { x0: 0.12, y0: 0.12, x1: 0.88, y1: 0.88 };
let draggingRoi = null;
let roiDragStart = null;
let camStream = null;

function setSampleActive(key) {
  document.querySelectorAll(".btn-chip[data-sample]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.sample === key);
  });
}

function initManualHandles(img) {
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  manualCal.p1 = [w * 0.16, h * 0.5];
  manualCal.p2 = [w * 0.38, h * 0.5];
  manualCal.knownMm = Number(els.manualMmInput.value || 25.0);
}

function applyScanMode(mode, explicitRef = null) {
  const isShape = mode === "shape";
  if (isShape) {
    if (els.refSelect.value !== "none") lastMeasureRef = els.refSelect.value;
    els.refSelect.value = "none";
    if (els.refFieldWrap) els.refFieldWrap.classList.add("hidden");
    els.manualMmWrap.classList.add("hidden");
    if (els.quickGrid) els.quickGrid.classList.add("single-col");
    if (els.reticleLeft) els.reticleLeft.classList.add("hidden");
    if (els.reticleRight) {
      els.reticleRight.textContent = "CENTER HOOK · NO CARD NEEDED";
      els.reticleRight.classList.add("full-span");
    }
    if (els.cameraGuideText) {
      els.cameraGuideText.textContent = "Center hook on flat white paper — no card needed";
    }
  } else {
    const nextRef = explicitRef && explicitRef !== "none"
      ? explicitRef
      : (lastMeasureRef === "none" ? "bank_card" : lastMeasureRef);
    lastMeasureRef = nextRef;
    els.refSelect.value = nextRef;
    if (els.refFieldWrap) els.refFieldWrap.classList.remove("hidden");
    els.manualMmWrap.classList.toggle("hidden", els.refSelect.value !== "manual");
    if (els.quickGrid) els.quickGrid.classList.remove("single-col");
    if (els.reticleLeft) els.reticleLeft.classList.remove("hidden");
    if (els.reticleRight) {
      els.reticleRight.textContent = "HOOK · NO OVERLAP";
      els.reticleRight.classList.remove("full-span");
    }
    if (els.cameraGuideText) {
      els.cameraGuideText.textContent = "Place any card flat beside hook (any angle, no overlap) · 20–30 cm parallel";
    }
  }

  if (els.modeSwitcher) {
    els.modeSwitcher.querySelectorAll(".mode-btn").forEach((btn) => {
      const active = btn.dataset.mode === (isShape ? "shape" : "measure");
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-selected", active ? "true" : "false");
    });
  }
}

function loadImageSrc(src, presetRef = null, roiOpt = null) {
  const img = new Image();
  img.onload = () => {
    currentImg = img;
    selectedMatchIdx = 0;
    if (presetRef) {
      applyScanMode(presetRef === "none" ? "shape" : "measure", presetRef);
    } else {
      els.manualMmWrap.classList.toggle("hidden", els.refSelect.value !== "manual");
    }
    if (roiOpt !== null) {
      els.chkRoi.checked = Boolean(roiOpt.enabled);
      els.btnResetRoi.classList.toggle("hidden", !els.chkRoi.checked);
      if (roiOpt.rect) roiRect = { ...roiOpt.rect };
    }
    initManualHandles(img);
    runAnalysis();
  };
  img.src = src;
}

function loadImageFile(file) {
  if (!file) return;
  setSampleActive("");
  const reader = new FileReader();
  reader.onload = () => loadImageSrc(reader.result, null, { enabled: false });
  reader.readAsDataURL(file);
}

function renderViewport() {
  if (!currentImg) return;
  const ctx = els.canvas.getContext("2d");
  const w = currentImg.naturalWidth || currentImg.width;
  const h = currentImg.naturalHeight || currentImg.height;
  els.canvas.width = w;
  els.canvas.height = h;
  ctx.drawImage(currentImg, 0, 0, w, h);

  // Interactive Crop ROI Mask + Draggable Corner Handles
  if (els.chkRoi.checked) {
    const rx0 = roiRect.x0 * w;
    const ry0 = roiRect.y0 * h;
    const rx1 = roiRect.x1 * w;
    const ry1 = roiRect.y1 * h;
    const rw = rx1 - rx0;
    const rh = ry1 - ry0;

    ctx.save();
    ctx.fillStyle = "rgba(4, 10, 22, 0.56)";
    ctx.fillRect(0, 0, w, ry0);
    ctx.fillRect(0, ry1, w, h - ry1);
    ctx.fillRect(0, ry0, rx0, rh);
    ctx.fillRect(rx1, ry0, w - rx1, rh);

    ctx.strokeStyle = "#38BDF8";
    ctx.lineWidth = Math.max(2.5, w * 0.003);
    ctx.setLineDash([10, 6]);
    ctx.strokeRect(rx0, ry0, rw, rh);
    ctx.setLineDash([]);

    const hr = Math.max(10, w * 0.013);
    const corners = [
      [rx0, ry0],
      [rx1, ry0],
      [rx0, ry1],
      [rx1, ry1],
    ];
    for (const [cx, cy] of corners) {
      ctx.fillStyle = "#F8FAFC";
      ctx.strokeStyle = "#0284C7";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy, hr, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  if (!lastResult) return;
  const s = 1 / lastResult.scale; // work coords -> original pixel coords
  const rect = els.canvas.getBoundingClientRect();
  const uiScale = rect.width > 0 ? Math.min(1.9, Math.max(1, w / rect.width)) : 1;
  const hudFontPx = Math.max(14, Math.round(12 * uiScale));
  const hudBoxH = Math.round(hudFontPx * 1.65);
  const cal = lastResult.calibration;
  const hook = lastResult.hook;
  let refRect = null;

  // 1. Calibration HUD Overlay
  if (cal && cal.bbox && (cal.status === "ok" || cal.status === "warn")) {
    const [bx, by, bw, bh] = cal.bbox.map((v) => v * s);
    ctx.save();
    ctx.strokeStyle = "#F59E0B";
    ctx.lineWidth = Math.max(2.5, w * 0.003);
    if (cal.obbCorners && cal.obbCorners.length === 4) {
      ctx.beginPath();
      cal.obbCorners.forEach(([px, py], idx) => {
        if (idx === 0) ctx.moveTo(px * s, py * s);
        else ctx.lineTo(px * s, py * s);
      });
      ctx.closePath();
      ctx.stroke();
    } else if (els.refSelect.value === "bank_card" || els.refSelect.value === "kona_cr80") {
      ctx.strokeRect(bx, by, bw, bh);
    } else {
      ctx.beginPath();
      ctx.ellipse(bx + bw / 2, by + bh / 2, bw / 2, bh / 2, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    const label = cal.pxPerMm ? `REF ${cal.pxPerMm.toFixed(1)} px/mm` : "REF";
    ctx.font = `700 ${hudFontPx}px monospace`;
    const padX = Math.round(hudFontPx * 0.55);
    const tw = ctx.measureText(label).width + padX * 2;
    const lx = Math.min(w - tw - 8, Math.max(8, bx));
    const ly = by - hudBoxH - 6 >= 8 ? by - hudBoxH - 6 : Math.min(h - hudBoxH - 8, by + bh + 6);
    ctx.fillStyle = "rgba(8, 20, 38, 0.92)";
    ctx.fillRect(lx, ly, tw, hudBoxH);
    ctx.fillStyle = "#F59E0B";
    ctx.textBaseline = "middle";
    ctx.fillText(label, lx + padX, ly + hudBoxH / 2);
    refRect = { x0: lx, y0: ly, x1: lx + tw, y1: ly + hudBoxH };
    ctx.restore();
  }

  // Manual 2-point handles
  if (els.refSelect.value === "manual" && manualCal.p1 && manualCal.p2) {
    const [x1, y1] = manualCal.p1;
    const [x2, y2] = manualCal.p2;
    ctx.save();
    ctx.strokeStyle = "#38BDF8";
    ctx.lineWidth = Math.max(3, w * 0.0035);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    for (const [hx, hy] of [manualCal.p1, manualCal.p2]) {
      ctx.fillStyle = "#081426";
      ctx.beginPath();
      ctx.arc(hx, hy, Math.max(9, w * 0.011), 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#38BDF8";
      ctx.stroke();
    }
    const label = `${manualCal.knownMm} mm`;
    ctx.font = `700 ${Math.max(14, Math.round(w * 0.017))}px monospace`;
    ctx.fillStyle = "rgba(8, 20, 38, 0.9)";
    ctx.fillRect((x1 + x2) / 2 - 38, (y1 + y2) / 2 - 28, 76, 24);
    ctx.fillStyle = "#38BDF8";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(label, (x1 + x2) / 2, (y1 + y2) / 2 - 16);
    ctx.restore();
  }

  // 2. Hook contour points + PCA Oriented Box + Matched Silhouette Overlay
  if (hook) {
    if (els.chkMask.checked && hook.contourSample) {
      ctx.save();
      ctx.fillStyle = "rgba(16, 185, 129, 0.45)";
      const r = Math.max(1.8, s * 1.4);
      for (const [px, py] of hook.contourSample) {
        ctx.fillRect(px * s - r / 2, py * s - r / 2, r, r);
      }
      ctx.restore();
    }

    if (hook.obbCorners) {
      ctx.save();
      ctx.strokeStyle = "#10B981";
      ctx.lineWidth = Math.max(2.2, w * 0.0026);
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      hook.obbCorners.forEach(([cx, cy], idx) => {
        if (idx === 0) ctx.moveTo(cx * s, cy * s);
        else ctx.lineTo(cx * s, cy * s);
      });
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
    }

    const activeMatch = lastResult.matches[selectedMatchIdx];
    if (els.chkOverlay.checked && activeMatch) {
      const G = referenceDb.gridSize || 48;
      const tmpl = document.createElement("canvas");
      tmpl.width = G;
      tmpl.height = G;
      const tctx = tmpl.getContext("2d");
      const imgD = tctx.createImageData(G, G);
      const flip = activeMatch.bestFlip || 0;
      const flipX = flip === 1 || flip === 3;
      const flipY = flip === 2 || flip === 3;

      for (let gy = 0; gy < G; gy++) {
        for (let gx = 0; gx < G; gx++) {
          const sx = flipX ? G - 1 - gx : gx;
          const sy = flipY ? G - 1 - gy : gy;
          const v = activeMatch.desc48[sy * G + sx];
          if (v > 32) {
            const p = (gy * G + gx) * 4;
            imgD.data[p] = 56;
            imgD.data[p + 1] = 189;
            imgD.data[p + 2] = 248;
            imgD.data[p + 3] = Math.min(185, Math.round(v * 1.8));
          }
        }
      }
      tctx.putImageData(imgD, 0, 0);

      const drawScale = (Math.max(hook.widthPx, hook.lengthPx) * s) / (G - 8);
      const drawSize = G * drawScale;
      const [ocx, ocy] = hook.obbCenter;

      ctx.save();
      ctx.translate(ocx * s, ocy * s);
      ctx.rotate(-hook.rotRad);
      ctx.drawImage(tmpl, -drawSize / 2, -drawSize / 2, drawSize, drawSize);
      ctx.restore();
    }

    const [hx, hy, hw, hh] = hook.bbox.map((v) => v * s);
    const tagText = hook.lengthMm && hook.widthMm
      ? `${hook.lengthMm.toFixed(1)} × ${hook.widthMm.toFixed(1)} mm`
      : `${Math.round(hook.lengthPx * s)} × ${Math.round(hook.widthPx * s)} px`;
    ctx.save();
    ctx.font = `700 ${hudFontPx}px monospace`;
    const padX = Math.round(hudFontPx * 0.55);
    const tw = ctx.measureText(tagText).width + padX * 2;
    const tx = Math.min(w - tw - 8, Math.max(8, hx));
    let ty = hy - hudBoxH - 6 >= 8 ? hy - hudBoxH - 6 : Math.min(h - hudBoxH - 8, hy + hh + 6);
    if (refRect && tx < refRect.x1 + 6 && refRect.x0 < tx + tw + 6 && ty < refRect.y1 + 6 && refRect.y0 < ty + hudBoxH + 6) {
      ty = Math.min(h - hudBoxH - 8, hy + hh + 6);
    }
    ctx.fillStyle = "rgba(6, 78, 59, 0.94)";
    ctx.strokeStyle = "#10B981";
    ctx.lineWidth = 2;
    ctx.fillRect(tx, ty, tw, hudBoxH);
    ctx.strokeRect(tx, ty, tw, hudBoxH);
    ctx.fillStyle = "#ECFDF5";
    ctx.textBaseline = "middle";
    ctx.fillText(tagText, tx + padX, ty + hudBoxH / 2);
    ctx.restore();
  }
}

function updateUI() {
  if (!lastResult) return;
  const cal = lastResult.calibration;
  const hook = lastResult.hook;

  els.latencyBadge.textContent = `CV: ${lastResult.latencyMs} ms`;
  els.calStatusText.textContent = cal.note;
  const statusCls = cal.status === "ok" ? "status-ok" : (cal.status === "none" ? "status-info" : "status-warn");
  els.calStatusBanner.className = `status-banner ${statusCls}`;

  els.scaleBadge.textContent = cal.pxPerMm
    ? `SCALE: ${cal.pxPerMm.toFixed(2)} px/mm`
    : "SCALE: UNCALIBRATED";

  if (hook) {
    els.valLength.textContent = hook.lengthMm ? `${hook.lengthMm.toFixed(1)} mm` : `${Math.round(hook.lengthPx / lastResult.scale)} px`;
    els.valWidth.textContent = hook.widthMm ? `${hook.widthMm.toFixed(1)} mm` : `${Math.round(hook.widthPx / lastResult.scale)} px`;
    els.valGap.textContent = hook.estGapMm ? `${hook.estGapMm.toFixed(1)} mm` : "-- mm";
    els.valRatio.textContent = `${hook.ratioLW.toFixed(2)}:1 · ${hook.wireClass}`;
  } else {
    els.valLength.textContent = "-- mm";
    els.valWidth.textContent = "-- mm";
    els.valGap.textContent = "-- mm";
    els.valRatio.textContent = "--";
  }

  const totalPool = activeCategory === "all"
    ? referenceDb.models.length
    : referenceDb.models.filter((m) => m.category === activeCategory).length;
  els.poolBadge.textContent = activeCategory === "all"
    ? `${totalPool} SKUs · Click to overlay`
    : `${activeCategory} · ${totalPool} SKUs`;

  if (selectedMatchIdx >= lastResult.matches.length) selectedMatchIdx = 0;

  els.matchList.innerHTML = "";
  lastResult.matches.slice(0, 4).forEach((m, idx) => {
    const div = document.createElement("div");
    div.className = `match-item ${idx === selectedMatchIdx ? "selected" : ""}`;
    div.dataset.code = m.code;
    div.innerHTML = `
      <img class="match-thumb" src="${m.thumb}" alt="${m.code}" />
      <div>
        <div class="match-top">
          <span class="match-code">#${idx + 1} · ${m.code}</span>
          <span class="match-score">${m.scorePct.toFixed(1)}% Match</span>
        </div>
        <div class="match-name" title="${m.name}">${m.name}</div>
        <div class="match-bar-bg"><div class="match-bar-fill" style="width:${m.scorePct.toFixed(1)}%"></div></div>
        <div class="match-meta">
          <span>${m.category} · ${m.point}</span>
          <a class="match-link" href="${m.url}" target="_blank" rel="noopener">View SKU ↗</a>
        </div>
      </div>
    `;
    div.addEventListener("click", (ev) => {
      if (ev.target.closest("a")) return;
      selectedMatchIdx = idx;
      updateUI();
      renderViewport();
    });
    els.matchList.appendChild(div);
  });
}

function runAnalysis() {
  if (!currentImg || !referenceDb) return;
  lastResult = analyzeHookPhoto(
    currentImg,
    {
      refType: els.refSelect.value,
      lightingMode: els.lightingSelect.value,
      thresholdBias: Number(els.threshSlider.value || 0),
      roi: els.chkRoi.checked ? roiRect : null,
      categoryFilter: activeCategory,
      manualCal,
    },
    referenceDb
  );
  updateUI();
  renderViewport();
}

// Event Wiring
document.querySelectorAll(".btn-chip[data-sample]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const key = btn.dataset.sample;
    const cfg = SAMPLES[key];
    if (!cfg) return;
    setSampleActive(key);
    els.threshSlider.value = "0";
    els.threshVal.textContent = "0";
    if (cfg.lighting) els.lightingSelect.value = cfg.lighting;
    loadImageSrc(cfg.src, cfg.ref, {
      enabled: Boolean(cfg.useRoi),
      rect: cfg.defaultRoi || { x0: 0.12, y0: 0.12, x1: 0.88, y1: 0.88 },
    });
  });
});

els.cameraFileInput.addEventListener("change", (ev) => loadImageFile(ev.target.files?.[0]));
els.fileInput.addEventListener("change", (ev) => loadImageFile(ev.target.files?.[0]));

els.canvasDropZone.addEventListener("dragover", (ev) => {
  ev.preventDefault();
  els.dropHint.classList.remove("hidden");
});
els.canvasDropZone.addEventListener("dragleave", () => els.dropHint.classList.add("hidden"));
els.canvasDropZone.addEventListener("drop", (ev) => {
  ev.preventDefault();
  els.dropHint.classList.add("hidden");
  loadImageFile(ev.dataTransfer?.files?.[0]);
});

if (els.modeSwitcher) {
  els.modeSwitcher.querySelectorAll(".mode-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      applyScanMode(btn.dataset.mode || "measure");
      runAnalysis();
    });
  });
}

els.refSelect.addEventListener("change", () => {
  if (els.refSelect.value === "none") {
    applyScanMode("shape");
  } else {
    lastMeasureRef = els.refSelect.value;
    applyScanMode("measure", lastMeasureRef);
  }
  runAnalysis();
});
els.manualMmInput.addEventListener("input", () => {
  manualCal.knownMm = Number(els.manualMmInput.value || 25);
  runAnalysis();
});
els.lightingSelect.addEventListener("change", runAnalysis);
els.threshSlider.addEventListener("input", () => {
  els.threshVal.textContent = els.threshSlider.value;
  runAnalysis();
});
els.chkRoi.addEventListener("change", () => {
  els.btnResetRoi.classList.toggle("hidden", !els.chkRoi.checked);
  runAnalysis();
});
els.btnResetRoi.addEventListener("click", () => {
  roiRect = { x0: 0.12, y0: 0.12, x1: 0.88, y1: 0.88 };
  runAnalysis();
});
els.chkOverlay.addEventListener("change", renderViewport);
els.chkMask.addEventListener("change", renderViewport);

els.categoryFilterBar.querySelectorAll(".cat-pill").forEach((pill) => {
  pill.addEventListener("click", () => {
    els.categoryFilterBar.querySelectorAll(".cat-pill").forEach((b) => b.classList.remove("active"));
    pill.classList.add("active");
    activeCategory = pill.dataset.cat || "all";
    selectedMatchIdx = 0;
    runAnalysis();
  });
});

// Interactive Manual Caliper + Crop ROI dragging on canvas
function canvasCoords(ev) {
  const r = els.canvas.getBoundingClientRect();
  return [
    ((ev.clientX - r.left) / r.width) * els.canvas.width,
    ((ev.clientY - r.top) / r.height) * els.canvas.height,
  ];
}
els.canvas.addEventListener("pointerdown", (ev) => {
  if (!currentImg) return;
  const [cx, cy] = canvasCoords(ev);
  const w = els.canvas.width;
  const h = els.canvas.height;

  // Priority 1: Manual 2-point handles if in manual mode
  if (els.refSelect.value === "manual" && manualCal.p1) {
    const d1 = Math.hypot(cx - manualCal.p1[0], cy - manualCal.p1[1]);
    const d2 = Math.hypot(cx - manualCal.p2[0], cy - manualCal.p2[1]);
    const hitR = Math.max(24, w * 0.035);
    if (d1 < hitR || d2 < hitR) {
      draggingHandle = d1 <= d2 ? "p1" : "p2";
      els.canvas.setPointerCapture(ev.pointerId);
      return;
    }
  }

  // Priority 2: Crop ROI corner handles or box move
  if (els.chkRoi.checked) {
    const rx0 = roiRect.x0 * w;
    const ry0 = roiRect.y0 * h;
    const rx1 = roiRect.x1 * w;
    const ry1 = roiRect.y1 * h;
    const hitR = Math.max(26, w * 0.042);
    const corners = [
      ["nw", rx0, ry0],
      ["ne", rx1, ry0],
      ["sw", rx0, ry1],
      ["se", rx1, ry1],
    ];
    for (const [key, hx, hy] of corners) {
      if (Math.hypot(cx - hx, cy - hy) <= hitR) {
        draggingRoi = key;
        els.canvas.setPointerCapture(ev.pointerId);
        return;
      }
    }
    if (cx >= rx0 && cx <= rx1 && cy >= ry0 && cy <= ry1) {
      draggingRoi = "move";
      roiDragStart = { nx: cx / w, ny: cy / h, orig: { ...roiRect } };
      els.canvas.setPointerCapture(ev.pointerId);
    }
  }
});

els.canvas.addEventListener("pointermove", (ev) => {
  if (draggingHandle) {
    manualCal[draggingHandle] = canvasCoords(ev);
    runAnalysis();
    return;
  }
  if (!draggingRoi) return;
  const [cx, cy] = canvasCoords(ev);
  const nx = Math.max(0, Math.min(1, cx / els.canvas.width));
  const ny = Math.max(0, Math.min(1, cy / els.canvas.height));
  const minSpan = 0.14;

  if (draggingRoi === "nw") {
    roiRect.x0 = Math.min(roiRect.x1 - minSpan, nx);
    roiRect.y0 = Math.min(roiRect.y1 - minSpan, ny);
  } else if (draggingRoi === "ne") {
    roiRect.x1 = Math.max(roiRect.x0 + minSpan, nx);
    roiRect.y0 = Math.min(roiRect.y1 - minSpan, ny);
  } else if (draggingRoi === "sw") {
    roiRect.x0 = Math.min(roiRect.x1 - minSpan, nx);
    roiRect.y1 = Math.max(roiRect.y0 + minSpan, ny);
  } else if (draggingRoi === "se") {
    roiRect.x1 = Math.max(roiRect.x0 + minSpan, nx);
    roiRect.y1 = Math.max(roiRect.y0 + minSpan, ny);
  } else if (draggingRoi === "move" && roiDragStart) {
    const rw = roiDragStart.orig.x1 - roiDragStart.orig.x0;
    const rh = roiDragStart.orig.y1 - roiDragStart.orig.y0;
    const dx = nx - roiDragStart.nx;
    const dy = ny - roiDragStart.ny;
    const nx0 = Math.max(0, Math.min(1 - rw, roiDragStart.orig.x0 + dx));
    const ny0 = Math.max(0, Math.min(1 - rh, roiDragStart.orig.y0 + dy));
    roiRect = { x0: nx0, y0: ny0, x1: nx0 + rw, y1: ny0 + rh };
  }
  runAnalysis();
});

els.canvas.addEventListener("pointerup", () => {
  draggingHandle = null;
  draggingRoi = null;
  roiDragStart = null;
});

// Live Camera support
els.btnCamera.addEventListener("click", async () => {
  try {
    camStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
    els.cameraVideo.srcObject = camStream;
    els.cameraPanel.classList.remove("hidden");
  } catch (err) {
    els.calStatusBanner.className = "status-banner status-warn";
    els.calStatusText.textContent = "Live camera unavailable in this browser — use 'Take Photo (Phone)' or 'Upload Photo'.";
  }
});
function stopCamera() {
  if (camStream) {
    camStream.getTracks().forEach((t) => t.stop());
    camStream = null;
  }
  els.cameraPanel.classList.add("hidden");
}
els.btnCloseCam.addEventListener("click", stopCamera);
els.btnSnap.addEventListener("click", () => {
  const v = els.cameraVideo;
  if (!v.videoWidth) return;
  const c = document.createElement("canvas");
  c.width = v.videoWidth;
  c.height = v.videoHeight;
  c.getContext("2d").drawImage(v, 0, 0);
  stopCamera();
  setSampleActive("");
  loadImageSrc(c.toDataURL("image/jpeg", 0.92), null, { enabled: false });
});

// Copy OEM Spec
els.btnCopySpec.addEventListener("click", async () => {
  const top = lastResult?.matches?.[selectedMatchIdx];
  const hook = lastResult?.hook;
  const cal = lastResult?.calibration;
  const snippet = [
    "KONA OEM/ODM Fishing Hook Sample Match Inquiry",
    `- Closest KONA Model: ${top ? `${top.code} (${top.name}) [${top.scorePct.toFixed(1)}% visual match]` : "TBD"}`,
    `- Optical Dimensions (${cal?.method || "Shape Only"}): Length ${hook?.lengthMm ? hook.lengthMm.toFixed(1) + " mm" : "N/A"}, Width ${hook?.widthMm ? hook.widthMm.toFixed(1) + " mm" : "N/A"}, Est. Gap ${hook?.estGapMm ? hook.estGapMm.toFixed(1) + " mm" : "N/A"}`,
    `- Profile & Gauge Class: ${hook?.wireClass || "TBD"} | L/W Ratio ${hook?.ratioLW?.toFixed(2) || "--"}:1`,
    `- Catalog Ref URL: ${top?.url || "https://www.konacn.com/oem-odm/"}`,
    "- Target Qty / Finish / Hook Size: [Please fill in, e.g. 100,000 pcs · Black Nickel · #1/0]",
    "- Contact: JiangXi KONA Industrial Co., Ltd. | sales@kona-hooks.com",
  ].join("\n");

  window.__LAST_COPIED_SPEC = snippet;
  els.copyFeedback.textContent = "OEM Matching Spec copied — ready to paste into WhatsApp / Email.";
  els.copyFeedback.classList.remove("hidden");
  try {
    await navigator.clipboard.writeText(snippet);
  } catch {
    // Fallback ignored in headless contexts without clipboard permission
  }
});

// Desktop QR Companion Renderer (100% local via vendored MIT qrcode-generator)
function renderDesktopQr() {
  if (!els.desktopQrWrap) return;
  const pageUrl = window.location.href;
  if (els.desktopUrlText) els.desktopUrlText.textContent = pageUrl;
  const host = window.location.hostname;
  if (els.localHostHint && (host === "localhost" || host === "127.0.0.1")) {
    els.localHostHint.classList.remove("hidden");
  }
  if (typeof window.qrcode === "function") {
    const qr = window.qrcode(0, "M");
    qr.addData(pageUrl);
    qr.make();
    els.desktopQrWrap.innerHTML = qr.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
    window.__DESKTOP_QR_READY = true;
  }
}

if (els.btnCopyLink) {
  els.btnCopyLink.addEventListener("click", async () => {
    const url = window.location.href;
    window.__LAST_COPIED_LINK = url;
    if (els.copyLinkFeedback) {
      els.copyLinkFeedback.classList.remove("hidden");
      setTimeout(() => els.copyLinkFeedback.classList.add("hidden"), 2500);
    }
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // Ignore in headless contexts without clipboard permission
    }
  });
}

// Bootstrap
async function boot() {
  renderDesktopQr();
  const resp = await fetch("data/reference_db.json");
  referenceDb = await resp.json();
  els.dbCount.textContent = String(referenceDb.count || referenceDb.models.length);
  loadImageSrc(SAMPLES.bank_card_h14401.src, SAMPLES.bank_card_h14401.ref, { enabled: false });
  window.__HOOKSCAN_READY = true;
}
boot();
