import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Routes, Route, Link, useLocation, useNavigate } from 'react-router-dom';
import Lenis from 'lenis';
import {
  GlassButton,
  GlassHighlight,
  GlassScene,
  GlassSegmented,
  GlassSegmentedItem,
  GlassSurface,
} from '@moerat/liquid-glass/react';
import {
  aboutProfile,
  awards,
  projects,
  contactLinks,
  devices,
  navigationLinks,
  repositoryActions,
  skills,
} from './data';
import { useLanyard } from 'react-use-lanyard';

const HOME_TEXT = "Hello, I'm qilskcter";
const SAMPLE_GRID = 40;
const DEFAULT_SPEC_RAD = (-3 * Math.PI) / 4;
const SPEC_PROXIMITY_PX = 260;

function measureElementDocBox(el) {
  let docLeft = 0;
  let docTop = 0;
  let cur = el;
  while (cur) {
    docLeft += cur.offsetLeft || 0;
    docTop += cur.offsetTop || 0;
    cur = cur.offsetParent;
  }
  return {
    docLeft,
    docTop,
    width: el.offsetWidth || 1,
    height: el.offsetHeight || 1,
  };
}

/**
 * Mirrors @moerat/liquid-glass specular pointer physics (atan2 light axis +
 * 0.09s exponential smoothing + proximity rim/surface hotspot) on native
 * compositor-scrolled .lg-frosted-card elements with zero layout thrashing.
 */
function useFrostedCardsSpecular(routeKey) {
  const pointerRef = useRef({ x: 0, y: 0, active: false });

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const finePointer = window.matchMedia?.('(hover: hover) and (pointer: fine)').matches;
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (!finePointer || reducedMotion) return undefined;

    const cardEls = Array.from(document.querySelectorAll('.lg-frosted-card'));
    if (cardEls.length === 0) return undefined;

    const items = cardEls.map((el) => {
      const box = measureElementDocBox(el);
      return {
        el,
        ...box,
        angle: DEFAULT_SPEC_RAD,
        prox: 0,
        mx: box.width * 0.5,
        my: 0,
        hasPos: false,
        lastAngleStr: '',
        lastProxStr: '',
        lastMxStr: '',
        lastMyStr: '',
      };
    });

    const remeasureAll = () => {
      for (let i = 0; i < items.length; i += 1) {
        const box = measureElementDocBox(items[i].el);
        items[i].docLeft = box.docLeft;
        items[i].docTop = box.docTop;
        items[i].width = box.width;
        items[i].height = box.height;
      }
    };

    let rafId = 0;
    let lastTime = 0;

    const tick = (now) => {
      rafId = 0;
      const dt = lastTime ? Math.min(0.064, Math.max(0.001, (now - lastTime) / 1000)) : 1 / 60;
      lastTime = now;

      const alpha = 1 - Math.exp(-dt / 0.09);
      const posAlpha = 1 - Math.exp(-dt / 0.055);
      const scrollX = window.scrollX || window.pageXOffset || 0;
      const scrollY = window.scrollY || window.pageYOffset || 0;
      const vh = window.innerHeight || 0;
      const ptr = pointerRef.current;

      let stillMoving = false;

      for (let i = 0; i < items.length; i += 1) {
        const item = items[i];
        const left = item.docLeft - scrollX;
        const top = item.docTop - scrollY;

        if (top > vh + SPEC_PROXIMITY_PX + 40 || top + item.height < -(SPEC_PROXIMITY_PX + 40)) {
          continue;
        }

        const cx = left + item.width * 0.5;
        const cy = top + item.height * 0.5;

        let targetAngle = DEFAULT_SPEC_RAD;
        let targetProx = 0;
        let targetMx = item.mx;
        let targetMy = item.my;

        if (ptr.active) {
          const dx = ptr.x - cx;
          const dy = ptr.y - cy;
          if (Math.hypot(dx, dy) > 1) {
            targetAngle = Math.atan2(dy, dx);
          }

          targetMx = ptr.x - left;
          targetMy = ptr.y - top;

          const outX = Math.max(left - ptr.x, 0, ptr.x - (left + item.width));
          const outY = Math.max(top - ptr.y, 0, ptr.y - (top + item.height));
          const dist = Math.hypot(outX, outY);
          if (dist < SPEC_PROXIMITY_PX) {
            const t = 1 - dist / SPEC_PROXIMITY_PX;
            targetProx = t * t * (3 - 2 * t);
          }
        }

        let diff = (targetAngle - item.angle) % (Math.PI * 2);
        if (diff > Math.PI) diff -= Math.PI * 2;
        if (diff < -Math.PI) diff += Math.PI * 2;

        if (Math.abs(diff) > 0.002) {
          item.angle += diff * alpha;
          stillMoving = true;
        } else {
          item.angle = targetAngle;
        }

        if (Math.abs(targetProx - item.prox) > 0.002) {
          item.prox += (targetProx - item.prox) * alpha;
          stillMoving = true;
        } else {
          item.prox = targetProx;
        }

        if (ptr.active) {
          if (!item.hasPos) {
            item.mx = targetMx;
            item.my = targetMy;
            item.hasPos = true;
          } else if (Math.abs(targetMx - item.mx) > 0.35 || Math.abs(targetMy - item.my) > 0.35) {
            item.mx += (targetMx - item.mx) * posAlpha;
            item.my += (targetMy - item.my) * posAlpha;
            stillMoving = true;
          } else {
            item.mx = targetMx;
            item.my = targetMy;
          }
        }

        const cssDeg = ((item.angle * 180) / Math.PI + 270).toFixed(1);
        const proxStr = item.prox.toFixed(3);
        const mxStr = `${item.mx.toFixed(1)}px`;
        const myStr = `${item.my.toFixed(1)}px`;

        if (cssDeg !== item.lastAngleStr) {
          item.lastAngleStr = cssDeg;
          item.el.style.setProperty('--lg-spec-angle', `${cssDeg}deg`);
        }
        if (proxStr !== item.lastProxStr) {
          item.lastProxStr = proxStr;
          item.el.style.setProperty('--lg-prox', proxStr);
        }
        if (item.prox > 0.001 || ptr.active) {
          if (mxStr !== item.lastMxStr) {
            item.lastMxStr = mxStr;
            item.el.style.setProperty('--lg-mx', mxStr);
          }
          if (myStr !== item.lastMyStr) {
            item.lastMyStr = myStr;
            item.el.style.setProperty('--lg-my', myStr);
          }
        }
      }

      if (stillMoving) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        lastTime = 0;
      }
    };

    const wake = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const onPointerMove = (event) => {
      pointerRef.current.x = event.clientX;
      pointerRef.current.y = event.clientY;
      pointerRef.current.active = true;
      wake();
    };

    const onPointerLeaveWindow = (event) => {
      if (!event.relatedTarget) {
        pointerRef.current.active = false;
        wake();
      }
    };

    const onWindowBlur = () => {
      pointerRef.current.active = false;
      wake();
    };

    const onScroll = () => {
      if (pointerRef.current.active) wake();
    };

    const onResize = () => {
      remeasureAll();
      if (pointerRef.current.active) wake();
    };

    let ro = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => {
        remeasureAll();
        if (pointerRef.current.active) wake();
      });
      cardEls.forEach((el) => ro.observe(el));
    }

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    document.addEventListener('mouseout', onPointerLeaveWindow, { passive: true });
    window.addEventListener('blur', onWindowBlur);
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize, { passive: true });

    if (pointerRef.current.active) {
      wake();
    }

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      ro?.disconnect();
      window.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('mouseout', onPointerLeaveWindow);
      window.removeEventListener('blur', onWindowBlur);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onResize);
    };
  }, [routeKey]);
}

function normalizeRoutePath(rawHref) {
  const clean = rawHref.replace(/\.html$/i, '').replace(/\/+$/, '');
  return clean === '' ? '/' : clean;
}

/**
 * Samples the backdrop image once into a tiny 40x40 luminance grid so both
 * <GlassScene> and compositor-synced frosted scroll cards automatically adapt
 * if the user changes the wallpaper between dark/sunset and bright/daylight.
 */
function buildBackdropLuminanceGrid(imgEl) {
  if (!imgEl || !imgEl.naturalWidth || !imgEl.naturalHeight) return null;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = SAMPLE_GRID;
    canvas.height = SAMPLE_GRID;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(imgEl, 0, 0, SAMPLE_GRID, SAMPLE_GRID);
    const { data } = ctx.getImageData(0, 0, SAMPLE_GRID, SAMPLE_GRID);
    const luma = new Float32Array(SAMPLE_GRID * SAMPLE_GRID);
    let sum = 0;
    const total = SAMPLE_GRID * SAMPLE_GRID;
    for (let i = 0; i < total; i += 1) {
      const r = data[i * 4] / 255;
      const g = data[i * 4 + 1] / 255;
      const b = data[i * 4 + 2] / 255;
      const l = (0.2126 * r + 0.7152 * g + 0.0722 * b) * 0.88;
      luma[i] = l;
      sum += l;
    }
    return {
      grid: luma,
      naturalWidth: imgEl.naturalWidth,
      naturalHeight: imgEl.naturalHeight,
      meanLuma: sum / total,
    };
  } catch {
    return null;
  }
}

function measureRectBackdrop(sampler, rect, vw, vh) {
  if (!sampler || vw <= 0 || vh <= 0) return { mean: 0.28, contrast: 0.22 };
  const { grid, naturalWidth, naturalHeight } = sampler;

  const imgAspect = naturalWidth / naturalHeight;
  const viewAspect = vw / vh;
  let renderW;
  let renderH;
  let offsetX;
  let offsetY;
  if (viewAspect > imgAspect) {
    renderW = vw;
    renderH = vw / imgAspect;
    offsetX = 0;
    offsetY = (vh - renderH) * 0.5;
  } else {
    renderH = vh;
    renderW = vh * imgAspect;
    offsetX = (vw - renderW) * 0.5;
    offsetY = 0;
  }

  const x0 = Math.max(0, Math.min(vw, rect.left));
  const y0 = Math.max(0, Math.min(vh, rect.top));
  const x1 = Math.max(x0 + 1, Math.min(vw, rect.right));
  const y1 = Math.max(y0 + 1, Math.min(vh, rect.bottom));

  const u0 = Math.max(0, Math.min(SAMPLE_GRID - 1, Math.floor(((x0 - offsetX) / renderW) * SAMPLE_GRID)));
  const u1 = Math.max(u0, Math.min(SAMPLE_GRID - 1, Math.ceil(((x1 - offsetX) / renderW) * SAMPLE_GRID) - 1));
  const v0 = Math.max(0, Math.min(SAMPLE_GRID - 1, Math.floor(((y0 - offsetY) / renderH) * SAMPLE_GRID)));
  const v1 = Math.max(v0, Math.min(SAMPLE_GRID - 1, Math.ceil(((y1 - offsetY) / renderH) * SAMPLE_GRID) - 1));

  let sum = 0;
  let sumSq = 0;
  let count = 0;
  for (let v = v0; v <= v1; v += 1) {
    const rowOffset = v * SAMPLE_GRID;
    for (let u = u0; u <= u1; u += 1) {
      const val = grid[rowOffset + u];
      sum += val;
      sumSq += val * val;
      count += 1;
    }
  }
  if (count === 0) return { mean: sampler.meanLuma, contrast: 0.2 };
  const mean = sum / count;
  const variance = Math.max(0, sumSq / count - mean * mean);
  return { mean, contrast: Math.sqrt(variance) };
}

function resolveAdaptiveTone(prevTone, mean, contrast) {
  if (prevTone === 'light') {
    return mean < 0.56 || contrast > 0.30 ? 'dark' : 'light';
  }
  return mean > 0.66 && contrast < 0.24 ? 'light' : 'dark';
}

function HomeIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="currentColor" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M8.707 1.5a1 1 0 0 0-1.414 0L.646 8.146a.5.5 0 0 0 .708.708L8 2.207l6.646 6.647a.5.5 0 0 0 .708-.708L13 5.793V2.5a.5.5 0 0 0-.5-.5h-1a.5.5 0 0 0-.5.5v1.293z" />
      <path d="M8 3.293 14 9.293V13.5a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 2 13.5V9.293z" />
    </svg>
  );
}

function MenuToggleIcon({ open }) {
  return open ? (
    <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <path d="M4.5 4.5L13.5 13.5M13.5 4.5L4.5 13.5" />
    </svg>
  ) : (
    <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <path d="M3 5.25H15M3 9H15M3 12.75H15" />
    </svg>
  );
}

function PersonIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" fill="currentColor" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M6 6.207v9.043a.75.75 0 0 0 1.5 0V10.5a.5.5 0 0 1 1 0v4.75a.75.75 0 0 0 1.5 0v-8.5a.25.25 0 1 1 .5 0v2.5a.75.75 0 0 0 1.5 0V6.5a3 3 0 0 0-3-3H6.236a1 1 0 0 1-.447-.106l-.33-.165A.83.83 0 0 1 5 2.488V.75a.75.75 0 0 0-1.5 0v2.083c0 .715.404 1.37 1.044 1.689L5.5 5c.32.32.5.754.5 1.207" />
      <path d="M8 3a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3" />
    </svg>
  );
}

function TrophyIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="30" height="30" fill="currentColor" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M2.5.5A.5.5 0 0 1 3 0h10a.5.5 0 0 1 .5.5q0 .807-.034 1.536a3 3 0 1 1-1.133 5.89c-.79 1.865-1.878 2.777-2.833 3.011v2.173l1.425.356c.194.048.377.135.537.255L13.3 15.1a.5.5 0 0 1-.3.9H3a.5.5 0 0 1-.3-.9l1.838-1.379c.16-.12.343-.207.537-.255L6.5 13.11v-2.173c-.955-.234-2.043-1.146-2.833-3.012a3 3 0 1 1-1.132-5.89A33 33 0 0 1 2.5.5m.099 2.54a2 2 0 0 0 .72 3.935c-.333-1.05-.588-2.346-.72-3.935m10.083 3.935a2 2 0 0 0 .72-3.935c-.133 1.59-.388 2.885-.72 3.935M3.504 1q.01.775.056 1.469c.13 2.028.457 3.546.87 4.667C5.294 9.48 6.484 10 7 10a.5.5 0 0 1 .5.5v2.61a1 1 0 0 1-.757.97l-1.426.356a.5.5 0 0 0-.179.085L4.5 15h7l-.638-.479a.5.5 0 0 0-.18-.085l-1.425-.356a1 1 0 0 1-.757-.97V10.5A.5.5 0 0 1 9 10c.516 0 1.706-.52 2.57-2.864.413-1.12.74-2.64.87-4.667q.045-.694.056-1.469z" />
    </svg>
  );
}

function PhoneIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="30" height="30" fill="currentColor" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M4 1a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V3a2 2 0 0 0-2-2H4zm0 1h8a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1z" />
      <path d="M6 2h4v1a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V2z" />
      <rect x="6.5" y="13.5" width="3" height="0.5" rx="0.25" />
    </svg>
  );
}

function LaptopIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="30" height="30" fill="currentColor" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M13.5 3a.5.5 0 0 1 .5.5V11H2V3.5a.5.5 0 0 1 .5-.5zm-11-1A1.5 1.5 0 0 0 1 3.5V12h14V3.5A1.5 1.5 0 0 0 13.5 2zM0 12.5h16a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 0 12.5" />
    </svg>
  );
}

function CodeIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="30" height="30" fill="currentColor" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M10.478 1.647a.5.5 0 1 0-.956-.294l-4 13a.5.5 0 0 0 .956.294zM4.854 4.146a.5.5 0 0 1 0 .708L1.707 8l3.147 3.146a.5.5 0 0 1-.708.708l-3.5-3.5a.5.5 0 0 1 0-.708l3.5-3.5a.5.5 0 0 1 .708 0m6.292 0a.5.5 0 0 0 0 .708L14.293 8l-3.147 3.146a.5.5 0 0 0 .708.708l3.5-3.5a.5.5 0 0 0 0-.708l-3.5-3.5a.5.5 0 0 0-.708 0" />
    </svg>
  );
}

function AppleIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" fill="currentColor" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M11.182.008C11.148-.03 9.923.023 8.857 1.18c-1.066 1.156-.902 2.482-.878 2.516s1.52.087 2.475-1.258.762-2.391.728-2.43m3.314 11.733c-.048-.096-2.325-1.234-2.113-3.422s1.675-2.789 1.698-2.854-.597-.79-1.254-1.157a3.7 3.7 0 0 0-1.563-.434c-.108-.003-.483-.095-1.254.116-.508.139-1.653.589-1.968.607-.316.018-1.256-.522-2.267-.665-.647-.125-1.333.131-1.824.328-.49.196-1.422.754-2.074 2.237-.652 1.482-.311 3.83-.067 4.56s.625 1.924 1.273 2.796c.576.984 1.34 1.667 1.659 1.899s1.219.386 1.843.067c.502-.308 1.408-.485 1.766-.472.357.013 1.061.154 1.782.539.571.197 1.111.115 1.652-.105.541-.221 1.324-1.059 2.238-2.758q.52-1.185.473-1.282" />
    </svg>
  );
}

function ContactIcon({ type }) {
  if (type === 'github') {
    return (
      <svg xmlns="http://www.w3.org/2000/svg" width="19" height="19" fill="currentColor" viewBox="0 0 16 16" aria-hidden="true">
        <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8" />
      </svg>
    );
  }
  if (type === 'facebook') {
    return (
      <svg xmlns="http://www.w3.org/2000/svg" width="19" height="19" fill="currentColor" viewBox="0 0 16 16" aria-hidden="true">
        <path d="M16 8.049c0-4.446-3.582-8.05-8-8.05C3.58 0-.002 3.603-.002 8.05c0 4.017 2.926 7.347 6.75 7.951v-5.625h-2.03V8.05H6.75V6.275c0-2.017 1.195-3.131 3.022-3.131.876 0 1.791.157 1.791.157v1.98h-1.009c-.993 0-1.303.621-1.303 1.258v1.51h2.218l-.354 2.326H9.25V16c3.824-.604 6.75-3.934 6.75-7.951" />
      </svg>
    );
  }
  if (type === 'discord') {
    return (
      <svg xmlns="http://www.w3.org/2000/svg" width="19" height="19" fill="currentColor" viewBox="0 0 16 16" aria-hidden="true">
        <path d="M13.545 2.907a13.2 13.2 0 0 0-3.257-1.011.05.05 0 0 0-.052.025c-.141.25-.297.577-.406.833a12.2 12.2 0 0 0-3.658 0 8 8 0 0 0-.412-.833.05.05 0 0 0-.052-.025c-1.125.194-2.22.534-3.257 1.011a.04.04 0 0 0-.021.018C.356 6.024-.213 9.047.066 12.032q.003.022.021.037a13.3 13.3 0 0 0 3.995 2.02.05.05 0 0 0 .056-.019q.463-.63.818-1.329a.05.05 0 0 0-.01-.059l-.018-.011a9 9 0 0 1-1.248-.595.05.05 0 0 1-.02-.066l.015-.019q.127-.095.248-.195a.05.05 0 0 1 .051-.007c2.619 1.196 5.454 1.196 8.041 0a.05.05 0 0 1 .053.007q.121.1.248.195a.05.05 0 0 1-.004.085 8 8 0 0 1-1.249.594.05.05 0 0 0-.03.03.05.05 0 0 0 .003.041c.24.465.515.909.817 1.329a.05.05 0 0 0 .056.019 13.2 13.2 0 0 0 4.001-2.02.05.05 0 0 0 .021-.037c.334-3.451-.559-6.449-2.366-9.106a.03.03 0 0 0-.02-.019m-8.198 7.307c-.789 0-1.438-.724-1.438-1.612s.637-1.613 1.438-1.613c.807 0 1.45.73 1.438 1.613 0 .888-.637 1.612-1.438 1.612m5.316 0c-.788 0-1.438-.724-1.438-1.612s.637-1.613 1.438-1.613c.807 0 1.451.73 1.438 1.613 0 .888-.631 1.612-1.438 1.612" />
      </svg>
    );
  }
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="19" height="19" fill="currentColor" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M0 4a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H2a2 2 0 0 1-2-2zm2-1a1 1 0 0 0-1 1v.217l7 4.2 7-4.2V4a1 1 0 0 0-1-1zm13 2.383-4.708 2.825L15 11.105zm-.034 6.876-5.64-3.471L8 9.583l-1.326-.795-5.64 3.47A1 1 0 0 0 2 13h12a1 1 0 0 0 .966-.741M1 11.105l4.708-2.897L1 5.383z" />
    </svg>
  );
}

function detectBrowser() {
  const userAgent = navigator.userAgent;
  if (userAgent.includes('Edg')) return 'Microsoft Edge';
  if (userAgent.includes('Chrome')) return 'Google Chrome';
  if (userAgent.includes('Safari') && !userAgent.includes('Chrome')) return 'Safari';
  if (userAgent.includes('Firefox')) return 'Mozilla Firefox';
  return 'Unknown Browser';
}

async function detectOS() {
  const userAgent = navigator.userAgent;
  const platform = navigator.platform || '';
  let osName = 'Unknown OS';
  let osVersion = '';

  if (platform === 'MacIntel' && navigator.maxTouchPoints > 1) {
    return 'iPadOS';
  }

  if (navigator.userAgentData) {
    try {
      const uaData = await navigator.userAgentData.getHighEntropyValues(['platformVersion', 'platform']);
      const majorVersion = Number.parseInt(uaData.platformVersion.split('.')[0], 10);

      if (uaData.platform === 'macOS') {
        osName = 'macOS';
        if (majorVersion === 26) osVersion = 'Tahoe';
        else if (majorVersion === 15) osVersion = 'Sequoia';
        else if (majorVersion === 14) osVersion = 'Sonoma';
        else if (majorVersion === 13) osVersion = 'Ventura';
        else if (majorVersion === 12) osVersion = 'Monterey';
        else if (majorVersion === 11) osVersion = 'Big Sur';
        else osVersion = `Version ${majorVersion}`;
      } else if (uaData.platform === 'Windows') {
        osName = 'Windows';
        osVersion = majorVersion >= 13 ? '11' : '10';
      } else if (uaData.platform === 'Android') {
        osName = 'Android';
        osVersion = uaData.platformVersion;
      }

      if (osName !== 'Unknown OS') return `${osName} ${osVersion}`.trim();
    } catch {}
  }

  if (/iPhone|iPad|iPod/.test(userAgent) && !window.MSStream) {
    osName = 'iOS';
    const match = userAgent.match(/OS (\d+)_(\d+)/);
    if (match) osVersion = `${match[1]}.${match[2]}`;
  } else if (/Android/.test(userAgent)) {
    osName = 'Android';
    const match = userAgent.match(/Android\s([0-9.]+)/);
    if (match) osVersion = match[1];
  } else if (/Mac OS X/.test(userAgent)) {
    osName = 'macOS';
    const match = userAgent.match(/Mac OS X (\d+)[_.](\d+)/);
    if (match) osVersion = `${match[1]}.${match[2]}`;
  } else if (/Windows NT/.test(userAgent)) {
    osName = 'Windows';
    if (/Windows NT 10.0/.test(userAgent)) osVersion = '10/11';
  }

  return `${osName} ${osVersion}`.trim();
}

function useBodyLifecycle() {
  useEffect(() => {
    const applyReadyState = () => {
      document.body.style.opacity = '1';
      document.body.style.transition = 'opacity 0.35s ease-out';
      document.body.classList.remove('preload');
    };
    if (document.readyState === 'complete') {
      applyReadyState();
      return undefined;
    }
    window.addEventListener('load', applyReadyState);
    return () => window.removeEventListener('load', applyReadyState);
  }, []);
}

function useWindowGuards() {
  useEffect(() => {
    const preventContextMenu = (event) => event.preventDefault();
    const preventDevtools = (event) => {
      if (
        event.key === 'F12' ||
        (event.altKey && event.metaKey && event.key.toLowerCase() === 'i') ||
        (event.ctrlKey && event.shiftKey && event.key.toLowerCase() === 'i')
      ) {
        event.preventDefault();
        window.alert('Bỏ đi mà làm người :))))');
        return;
      }
      if (event.ctrlKey && event.key.toLowerCase() === 'u') {
        event.preventDefault();
        window.alert('Lói rồi, bỏ đi');
      }
    };
    document.addEventListener('contextmenu', preventContextMenu);
    document.addEventListener('keydown', preventDevtools);
    return () => {
      document.removeEventListener('contextmenu', preventContextMenu);
      document.removeEventListener('keydown', preventDevtools);
    };
  }, []);
}

function useSystemInfo() {
  const [browser, setBrowser] = useState('Detecting Browser...');
  const [os, setOs] = useState('Detecting OS...');
  useEffect(() => {
    setBrowser(`Browser: ${detectBrowser()}`);
    let isMounted = true;
    detectOS().then((osString) => {
      if (isMounted) setOs(`Operating System: ${osString}`);
    });
    return () => {
      isMounted = false;
    };
  }, []);
  return { browser, os };
}

function useTypingText(text) {
  const [typed, setTyped] = useState('');
  useEffect(() => {
    let index = 0;
    let cancelled = false;
    const typeNext = () => {
      if (cancelled) return;
      setTyped(text.slice(0, index));
      index += 1;
      if (index <= text.length) {
        window.setTimeout(typeNext, 130);
      }
    };
    typeNext();
    return () => {
      cancelled = true;
    };
  }, [text]);
  return typed;
}

function SpotifyProgressBar({ timestamps }) {
  const [currentMs, setCurrentMs] = useState(0);

  const totalMs = useMemo(() => {
    if (!timestamps?.start || !timestamps?.end) return 0;
    return timestamps.end - timestamps.start;
  }, [timestamps]);

  useEffect(() => {
    if (!timestamps?.start) return undefined;

    const calculateProgress = () => {
      const now = Date.now();
      const elapsed = now - timestamps.start;
      setCurrentMs(Math.min(elapsed, totalMs));
    };

    calculateProgress();
    const interval = setInterval(calculateProgress, 1000);

    return () => clearInterval(interval);
  }, [timestamps, totalMs]);

  const formatTime = (ms) => {
    if (ms < 0) return '0:00';
    const totalSeconds = Math.floor(ms / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes}:${seconds < 10 ? '0' : ''}${seconds}`;
  };

  const progressPercent = totalMs > 0 ? (currentMs / totalMs) * 100 : 0;

  return (
    <div className="spotify-progress-wrapper">
      <span className="time-label current-time">
        {formatTime(currentMs)}
      </span>
      <div className="spotify-progress-bg">
        <div className="spotify-progress-fill" style={{ width: `${progressPercent}%` }} />
      </div>
      <span className="time-label total-time">
        {formatTime(totalMs)}
      </span>
    </div>
  );
}

function Navbar({ menuOpen, setMenuOpen, activePath, sceneAppearance }) {
  const navigate = useNavigate();
  const [hoveredMobileEl, setHoveredMobileEl] = useState(null);

  const navItems = useMemo(
    () =>
      navigationLinks.map((link) => ({
        ...link,
        path: normalizeRoutePath(link.href),
      })),
    []
  );

  const activeNavValue = useMemo(() => {
    const matched = navItems.find((item) => item.path === activePath);
    return matched ? matched.path : null;
  }, [navItems, activePath]);

  return (
    <nav className="navbar">
      <div className="desktop-nav-wrap">
        <GlassSegmented
          className="nav-segmented-glass"
          value={activeNavValue}
          onValueChange={(nextPath) => {
            setMenuOpen(false);
            if (nextPath && nextPath !== activePath) {
              navigate(nextPath);
            }
          }}
          material="regular"
          appearance={sceneAppearance === 'light' ? 'light' : 'dark'}
          radius="capsule"
          specular
          aria-label="Primary navigation"
        >
          {navItems.map((item) => (
            <GlassSegmentedItem
              key={item.path}
              value={item.path}
              className="nav-segment-btn"
              aria-label={item.label}
            >
              {item.icon === 'home' ? <HomeIcon /> : item.label}
            </GlassSegmentedItem>
          ))}
        </GlassSegmented>
      </div>

      <GlassButton
        className="menu-toggle"
        material="regular"
        appearance={sceneAppearance === 'light' ? 'light' : 'dark'}
        radius="capsule"
        bleed={14}
        specular
        onClick={() => setMenuOpen((current) => !current)}
        aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
        aria-expanded={menuOpen}
      >
        <MenuToggleIcon open={menuOpen} />
      </GlassButton>

      {menuOpen && (
        <div className="mobile-nav-overlay" data-lenis-prevent onClick={() => setMenuOpen(false)}>
          <GlassSurface
            className="mobile-nav-sheet"
            material="regular"
            appearance={sceneAppearance === 'light' ? 'light' : 'dark'}
            radius={28}
            floating
            specular
            enter
            onClick={(event) => event.stopPropagation()}
          >
            <GlassHighlight
              target={hoveredMobileEl}
              radius="capsule"
              tint="rgba(92, 242, 255, 0.14)"
            />
            <ul
              className="mobile-nav-list"
              onPointerLeave={() => setHoveredMobileEl(null)}
            >
              {navItems.map((item) => {
                const isCurrent = item.path === activePath;
                return (
                  <li key={item.path}>
                    <Link
                      to={item.path}
                      className={isCurrent ? 'is-active' : ''}
                      onPointerEnter={(event) => setHoveredMobileEl(event.currentTarget)}
                      onFocus={(event) => setHoveredMobileEl(event.currentTarget)}
                      onClick={() => setMenuOpen(false)}
                    >
                      {item.icon === 'home' ? (
                        <span className="mobile-home-label">
                          <HomeIcon />
                          <span>Home</span>
                        </span>
                      ) : (
                        item.label
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </GlassSurface>
        </div>
      )}
    </nav>
  );
}

function Footer({ sceneAppearance }) {
  return (
    <div className="site-footer-dock">
      <GlassSurface
        as="footer"
        className="site-footer"
        material="regular"
        appearance={sceneAppearance === 'light' ? 'light' : 'dark'}
        radius="capsule"
        bleed={16}
        specular
      >
        <p>© 2021–{new Date().getFullYear()} qilskcter | Built with ❤️</p>
      </GlassSurface>
    </div>
  );
}

function PageFrame({ eyebrow, title, description, children, className = '', sceneAppearance = 'dark' }) {
  return (
    <main className={`page-frame ${className}`.trim()}>
      <section className="page-panel">
        <div className="page-heading animate-on-load">
          {eyebrow ? (
            <GlassSurface
              className="page-eyebrow"
              material="regular"
              appearance={sceneAppearance === 'light' ? 'light' : 'dark'}
              adaptive={false}
              radius="capsule"
              bleed={14}
              specular
            >
              {eyebrow}
            </GlassSurface>
          ) : null}
          <h1>{title}</h1>
          {description ? <p>{description}</p> : null}
        </div>
        {children}
      </section>
    </main>
  );
}

function HomePage({ sceneAppearance }) {
  const typedText = useTypingText(HOME_TEXT);
  const systemInfo = useSystemInfo();

  const { loading, status } = useLanyard({
    userId: '599447694364114944',
    socket: true,
  });

  const statusColors = {
    online: '#22c55e',
    idle: '#f59e0b',
    dnd: '#ef4444',
    offline: '#64748b',
  };
  const currentStatus = status?.discord_status || 'offline';
  const dotColor = statusColors[currentStatus];

  const activeActivity = status?.activities?.find((act) => act.type !== 4 && act.name !== 'Spotify');

  const avatarUrl = status?.discord_user?.avatar
    ? `https://cdn.discordapp.com/avatars/${status.discord_user.id}/${status.discord_user.avatar}.png`
    : 'https://cdn.discordapp.com/embed/avatars/0.png';

  const decorationUrl = status?.discord_user?.avatar_decoration_data?.asset
    ? `https://cdn.discordapp.com/avatar-decorations/${status.discord_user.avatar_decoration_data.asset}.png`
    : null;

  const gameImgUrl = useMemo(() => {
    if (!activeActivity) return null;
    const assetId = activeActivity.assets?.large_image;
    if (assetId?.startsWith('mp:external')) {
      return assetId.replace(/mp:external\/[^/]+\/https\//, 'https://');
    }
    return assetId ? `https://cdn.discordapp.com/app-assets/${activeActivity.application_id}/${assetId}.png` : null;
  }, [activeActivity]);

  const gameTime = useMemo(() => {
    if (!activeActivity?.timestamps?.start) return null;
    const elapsedSec = Math.floor((Date.now() - activeActivity.timestamps.start) / 1000);
    if (elapsedSec < 0) return '0:00';
    const mins = Math.floor(elapsedSec / 60);
    const secs = elapsedSec % 60;
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
  }, [activeActivity, loading]);

  const glassLook = sceneAppearance === 'light' ? 'light' : 'dark';

  return (
    <main className="page-frame home-frame">
      <section className="home-stage">
        <div className="home-main-content">
          <header className="hero home-hero">
            <h2>
              <span className="typing">{typedText}</span>
              <span className="typing-caret" aria-hidden="true" />
            </h2>
            <p className="animate-on-load">
              Studying <b>Information Technology (IT)</b> at HCM-UTE
            </p>
          </header>

          <div className="lanyard-cards-wrapper animate-on-load">
            {!loading && status && (
              <GlassSurface
                className="discord-status-home"
                material="regular"
                appearance={glassLook}
                adaptive={false}
                radius="capsule"
                bleed={18}
                specular
                enter
              >
                <div className="discord-avatar-wrapper">
                  <img src={avatarUrl} alt="Discord Avatar" className="discord-avatar" />
                  {decorationUrl && (
                    <img
                      src={decorationUrl}
                      alt=""
                      className="discord-avatar-decoration"
                      onError={(e) => {
                        e.target.style.display = 'none';
                      }}
                    />
                  )}
                  <span
                    className="status-dot"
                    style={{
                      backgroundColor: dotColor,
                      boxShadow: `0 0 8px ${dotColor}`,
                    }}
                  />
                </div>

                <div className="status-text-wrapper">
                  <span className="discord-username">@{status.discord_user.username}</span>
                  <span className="status-details">{currentStatus}</span>
                </div>
              </GlassSurface>
            )}

            {activeActivity && (
              <GlassSurface
                className="playing-card"
                material="regular"
                appearance={glassLook}
                adaptive={false}
                radius={24}
                bleed={18}
                specular
                enter
              >
                <div className="card-header">
                  <span>PLAYING</span>
                </div>

                <div className="card-main-content">
                  {gameImgUrl ? (
                    <img src={gameImgUrl} alt={activeActivity.name} className="activity-cover-img" />
                  ) : (
                    <div className="activity-fallback-icon">🎮</div>
                  )}
                  <div className="activity-meta">
                    <span className="activity-name">{activeActivity.name}</span>
                    {activeActivity.details && <span className="activity-details">{activeActivity.details}</span>}
                    {activeActivity.state && <span className="activity-state">{activeActivity.state}</span>}
                    {gameTime && <span className="game-timer">🎮 {gameTime}</span>}
                  </div>
                </div>
              </GlassSurface>
            )}

            {status?.listening_to_spotify && status?.spotify ? (
              <GlassSurface
                className="spotify-player"
                material="regular"
                appearance={glassLook}
                adaptive={false}
                radius={24}
                bleed={18}
                specular
                enter
                onClick={() => window.open(`https://open.spotify.com/track/${status.spotify.track_id}`, '_blank', 'noreferrer')}
                role="button"
                tabIndex={0}
                aria-label="Open currently playing song on Spotify"
              >
                <div className="card-header">
                  <div className="spotify-header-badge">
                    <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" fill="#22c55e" viewBox="0 0 16 16">
                      <path d="M8 0a8 8 0 1 0 0 16A8 8 0 0 0 8 0m3.669 11.538a.5.5 0 0 1-.686.165c-1.876-1.143-4.242-1.408-7.028-.77a.5.5 0 0 1-.222-.975c3.056-.697 5.661-.396 7.77.892a.5.5 0 0 1 .166.688m.979-2.178a.624.624 0 0 1-.858.205c-2.15-1.321-5.428-1.704-7.972-.932a.625.625 0 0 1-.362-1.194c2.905-.881 6.517-.454 8.986 1.063a.624.624 0 0 1 .206.858m.084-2.268C10.154 5.56 5.9 5.419 3.438 6.166a.748.748 0 1 1-.434-1.432c2.825-.857 7.523-.692 10.492 1.07a.747.747 0 1 1-.764 1.288" />
                    </svg>
                    <span>LISTENING TO SPOTIFY</span>
                  </div>
                </div>

                <div className="card-main-content">
                  <img id="album-cover" src={status.spotify.album_art_url} alt="Album Cover" />
                  <div className="track-info" style={{ minWidth: 0, flex: 1 }}>
                    <span id="song-title">{status.spotify.song}</span>
                    <p id="artist-name">{status.spotify.artist}</p>
                    <SpotifyProgressBar timestamps={status.spotify.timestamps} />
                  </div>
                </div>
              </GlassSurface>
            ) : null}
          </div>
        </div>

        <div className="home-system-info animate-on-load">
          <p id="browser-info">{systemInfo.browser}</p>
          <p id="os-info">{systemInfo.os}</p>
        </div>
      </section>
    </main>
  );
}

function AboutPage({ sceneAppearance }) {
  return (
    <PageFrame
      eyebrow={<PersonIcon />}
      title="About me"
      description="My personal profile, academic background, technical focus, and creative interests."
      sceneAppearance={sceneAppearance}
    >
      <div className="text-card lg-frosted-card animate-on-load">
        <p className="profile-summary">
          {aboutProfile.summary}
        </p>

        <div className="profile-points">
          {aboutProfile.details.map((point) => {
            const parts = point.split(':');
            const title = parts[0];
            const content = parts.slice(1).join(':');

            return (
              <div className="profile-point" key={point}>
                <span className="profile-point-bullet">•</span>
                <p className="profile-point-text">
                  <strong>{title}:</strong>{content}
                </p>
              </div>
            );
          })}
        </div>

        <div className="tech-tag-list tech-tag-list-start">
          <span className="tech-tag">Artificial Intelligence</span>
          <span className="tech-tag">HCM-UTE</span>
          <span className="tech-tag">Hackintosh</span>
          <span className="tech-tag">IoT & Android</span>
          <span className="tech-tag">Chess</span>
          <span className="tech-tag">Music Production</span>
          <span className="tech-tag">Acoustic Guitar</span>
        </div>
      </div>
    </PageFrame>
  );
}

function AwardsPage({ sceneAppearance }) {
  return (
    <PageFrame
      eyebrow={<TrophyIcon />}
      title="Awards"
      description="Competition results and project recognition, presented consistently across the site."
      sceneAppearance={sceneAppearance}
    >
      <div className="cards-stack">
        {awards.map((award) => (
          <article
            className="award-item animate-on-load award-card lg-frosted-card"
            key={award.title}
          >
            <div className="award-list">
              <div className="award-meta">Award</div>
              <h3>{award.title}</h3>
              <p>{award.description}</p>
              {award.note ? <div className="award-note">{award.note}</div> : null}
              <div className="tech-tag-list">
                {award.tags.map((tag) => (
                  <div className="tech-tag" key={tag}>{tag}</div>
                ))}
              </div>
            </div>
          </article>
        ))}
      </div>
    </PageFrame>
  );
}

function ProjectsPage({ sceneAppearance }) {
  return (
    <PageFrame
      eyebrow={<CodeIcon />}
      title="My Projects"
      description="A curated selection of engineering projects, open-source codebases, and academic systems I have developed."
      sceneAppearance={sceneAppearance}
    >
      <div className="projects-grid">
        {projects.map((project) => (
          <article
            className="project-card lg-frosted-card animate-on-load"
            key={project.title}
          >
            <div className="project-header">
              <h3>{project.title}</h3>
              <a
                href={project.github}
                target="_blank"
                rel="noreferrer"
                className="github-link-icon"
                aria-label={`View ${project.title} on GitHub`}
              >
                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" fill="currentColor" viewBox="0 0 16 16">
                  <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8" />
                </svg>
              </a>
            </div>
            <p className="project-description">{project.description}</p>
            <div className="tech-tag-list tech-tag-list-bottom">
              {project.tags.map((tag) => (
                <span className="tech-tag" key={tag}>{tag}</span>
              ))}
            </div>
          </article>
        ))}
      </div>
    </PageFrame>
  );
}

function ContactPage({ sceneAppearance }) {
  const handleEmailClick = (event) => {
    event.preventDefault();
    const user = 'gospel_texts_4a';
    const domain = 'icloud.com';
    window.location.href = `mailto:${user}@${domain}`;
  };

  const glassLook = sceneAppearance === 'light' ? 'light' : 'dark';

  return (
    <PageFrame
      eyebrow={<PhoneIcon />}
      title="Contact me"
      description="Direct links and social profiles."
      sceneAppearance={sceneAppearance}
    >
      <div className="contact-grid">
        <GlassSurface
          as="a"
          className="contact-card animate-on-load"
          id="contact-email"
          href="mailto:gospel_texts_4a@icloud.com"
          onClick={handleEmailClick}
          material="regular"
          appearance={glassLook}
          adaptive={false}
          radius={24}
          bleed={16}
          specular
        >
          <div className="contact-icon-badge">
            <ContactIcon type="mail" />
          </div>
          <div className="contact-text">
            <strong>Email Me!</strong>
            <span>gospel_texts_4a@icloud.com</span>
          </div>
        </GlassSurface>
        {contactLinks.slice(1).map((link) => (
          <GlassSurface
            as="a"
            className="contact-card animate-on-load"
            key={link.href}
            href={link.href}
            target="_blank"
            rel="noreferrer"
            material="regular"
            appearance={glassLook}
            adaptive={false}
            radius={24}
            bleed={16}
            specular
          >
            <div className="contact-icon-badge">
              <ContactIcon type={link.icon} />
            </div>
            <div className="contact-text">
              <strong>{link.label}</strong>
              <span>{link.href.replace(/^https?:\/\//, '').replace(/^mailto:/, '')}</span>
            </div>
          </GlassSurface>
        ))}
      </div>
    </PageFrame>
  );
}

function DeviceCard({ device }) {
  return (
    <article className="device-card lg-frosted-card animate-on-load">
      <div className="device-image-container">
        <img
          src={device.image}
          alt={device.title}
          className="device-visual-img"
          loading="lazy"
          decoding="async"
        />
      </div>

      <div className="device-info-content">
        <h3>{device.title}</h3>
        <h4>{device.subtitle}</h4>
      </div>

      <div className="device-specs-list">
        {device.specs.map((spec, index) => (
          <p
            key={`${device.title}-${index}`}
            className="device-spec-line"
            dangerouslySetInnerHTML={typeof spec === 'string' ? { __html: spec } : { __html: spec.html }}
          />
        ))}
      </div>
    </article>
  );
}

function DevicePage({ sceneAppearance }) {
  return (
    <PageFrame
      eyebrow={<LaptopIcon />}
      title="My Devices"
      description="Devices I use for development, testing, gaming and daily work."
      sceneAppearance={sceneAppearance}
    >
      <section className="devices">
        {devices.map((device) => (
          <DeviceCard key={device.title} device={device} />
        ))}
      </section>
    </PageFrame>
  );
}

function SkillPage({ sceneAppearance }) {
  const glassLook = sceneAppearance === 'light' ? 'light' : 'dark';

  return (
    <PageFrame
      eyebrow={<CodeIcon />}
      title="Skills"
      description="Languages and tools I actually use."
      sceneAppearance={sceneAppearance}
    >
      <div className="skills-grid">
        {skills.map((skill) => (
          <GlassSurface
            className="skill-chip animate-on-load"
            key={skill.name}
            material="regular"
            appearance={glassLook}
            adaptive={false}
            radius={22}
            bleed={16}
            specular
          >
            <img
              src={skill.icon}
              width={skill.name === 'Python' ? 30 : 32}
              height={skill.name === 'Python' ? 30 : 32}
              alt={`${skill.name} icon`}
            />
            <span>{skill.name}</span>
          </GlassSurface>
        ))}
      </div>
    </PageFrame>
  );
}

function RepositoryPage({ sceneAppearance }) {
  const glassLook = sceneAppearance === 'light' ? 'light' : 'dark';

  return (
    <PageFrame
      eyebrow={<AppleIcon />}
      title="iOS Jailbreak Repository"
      description="Quick actions for package managers and repository downloads."
      sceneAppearance={sceneAppearance}
    >
      <div className="button-grid">
        {repositoryActions.map((action, index) => (
          <GlassSurface
            as="a"
            key={action.label}
            href={action.href}
            className="custom-button animate-on-load repo-btn"
            material="regular"
            appearance={glassLook}
            adaptive={false}
            radius="capsule"
            bleed={16}
            specular
            style={{ animationDelay: `${0.04 * (index + 1)}s` }}
          >
            {action.image && (
              <img
                src={action.image}
                alt={`${action.label} icon`}
                className="repo-btn-icon"
                loading="lazy"
              />
            )}
            <span>{action.label}</span>
          </GlassSurface>
        ))}
      </div>
    </PageFrame>
  );
}

function NotFoundPage({ sceneAppearance }) {
  const glassLook = sceneAppearance === 'light' ? 'light' : 'dark';

  return (
    <PageFrame
      eyebrow="404"
      title="NOT FOUND"
      description="The page you are looking for does not exist."
      className="notfound-frame"
      sceneAppearance={sceneAppearance}
    >
      <GlassSurface
        className="notfound-glass-card animate-on-load"
        material="regular"
        appearance={glassLook}
        adaptive={false}
        radius={32}
        bleed={18}
        specular
      >
        <div className="error-mark">404</div>
      </GlassSurface>
    </PageFrame>
  );
}

export default function App() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [sceneAppearance, setSceneAppearance] = useState('dark');
  const backdropImgRef = useRef(null);
  const samplerRef = useRef(null);
  const lenisRef = useRef(null);

  const location = useLocation();
  const activePath = useMemo(() => normalizeRoutePath(location.pathname), [location.pathname]);
  const currentPage = useMemo(() => {
    const path = activePath.replace(/^\/|\/$/g, '');
    return path === '' ? 'home' : path;
  }, [activePath]);

  useBodyLifecycle();
  useWindowGuards();
  useFrostedCardsSpecular(location.pathname);

  useEffect(() => {
    const lenis = new Lenis({
      autoRaf: true,
      lerp: 0.09,
      smoothWheel: true,
      smoothKeyboard: true,
      syncTouch: false,
      wheelMultiplier: 1,
      allowNestedScroll: true,
      stopInertiaOnNavigate: true,
    });
    lenisRef.current = lenis;

    return () => {
      lenis.destroy();
      lenisRef.current = null;
    };
  }, []);

  const updateFrostedCardTones = useCallback(() => {
    const sampler = samplerRef.current;
    if (!sampler) return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const nodes = document.querySelectorAll('.lg-frosted-card, .lg-frosted-badge');
    nodes.forEach((node) => {
      const rect = node.getBoundingClientRect();
      if (rect.bottom < -80 || rect.top > vh + 80) return;
      const { mean, contrast } = measureRectBackdrop(sampler, rect, vw, vh);
      const prev = node.getAttribute('data-glass-tone') || (sampler.meanLuma > 0.62 ? 'light' : 'dark');
      const next = resolveAdaptiveTone(prev, mean, contrast);
      if (node.getAttribute('data-glass-tone') !== next) {
        node.setAttribute('data-glass-tone', next);
      }
    });
  }, []);

  const handleBackdropReady = useCallback(() => {
    const imgEl = backdropImgRef.current;
    if (!imgEl || !imgEl.complete || !imgEl.naturalWidth) return;
    const sampler = buildBackdropLuminanceGrid(imgEl);
    if (!sampler) return;
    samplerRef.current = sampler;
    const globalTone = sampler.meanLuma > 0.62 ? 'light' : 'dark';
    setSceneAppearance(globalTone);
    document.documentElement.setAttribute('data-backdrop-tone', globalTone);
    updateFrostedCardTones();
  }, [updateFrostedCardTones]);

  useEffect(() => {
    handleBackdropReady();
  }, [handleBackdropReady]);

  useEffect(() => {
    if (lenisRef.current) {
      lenisRef.current.reset();
      lenisRef.current.scrollTo(0, { immediate: true, force: true });
    } else {
      window.scrollTo(0, 0);
    }
    const rafId = window.requestAnimationFrame(() => {
      lenisRef.current?.resize();
      updateFrostedCardTones();
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [location.pathname, updateFrostedCardTones]);

  // Settle-only tone refresh: zero DOM reads or attribute mutations while actively scrolling
  useEffect(() => {
    let settleTimer = 0;
    const onScrollOrResize = () => {
      if (settleTimer) window.clearTimeout(settleTimer);
      settleTimer = window.setTimeout(updateFrostedCardTones, 150);
    };
    window.addEventListener('scroll', onScrollOrResize, { passive: true });
    window.addEventListener('resize', onScrollOrResize, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScrollOrResize);
      window.removeEventListener('resize', onScrollOrResize);
      if (settleTimer) window.clearTimeout(settleTimer);
    };
  }, [updateFrostedCardTones]);

  useEffect(() => {
    document.body.classList.toggle('lock-scroll', menuOpen);
    if (!menuOpen) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [menuOpen]);

  useEffect(() => {
    const nonScrollPages = ['home', 'contact', 'jailbreak', 'skills'];

    const syncScrollMode = () => {
      const isCompactViewport = window.innerWidth <= 768 || window.innerHeight <= 740;
      const isNoScrollPage = !isCompactViewport && nonScrollPages.includes(currentPage);

      document.body.classList.toggle('no-scroll-page', isNoScrollPage);
      document.body.classList.toggle('lock-scroll', menuOpen);

      if (menuOpen || isNoScrollPage) {
        lenisRef.current?.stop();
      } else {
        lenisRef.current?.start();
        lenisRef.current?.resize();
      }
    };

    syncScrollMode();
    window.addEventListener('resize', syncScrollMode, { passive: true });

    return () => {
      window.removeEventListener('resize', syncScrollMode);
      document.body.classList.remove('no-scroll-page');
    };
  }, [currentPage, menuOpen]);

  return (
    <GlassScene
      className="app-glass-scene"
      appearance={sceneAppearance}
      material="regular"
      tintAmount={0.42}
      specular
      adaptive
      backdrop={sceneAppearance === 'light' ? '#eef1f6' : '#0c1018'}
    >
      <div className="app-shell">
        <div className="scene-backdrop" aria-hidden="true">
          <img
            ref={backdropImgRef}
            src="/assets/background-2k.jpg"
            alt=""
            className="scene-backdrop-img"
            decoding="async"
            onLoad={handleBackdropReady}
          />
          <div className="scene-backdrop-overlay" />
        </div>

        <div className="top-scroll-scrim" aria-hidden="true" />

        <Navbar
          menuOpen={menuOpen}
          setMenuOpen={setMenuOpen}
          activePath={activePath}
          sceneAppearance={sceneAppearance}
        />

        <div className={`content-wrap ${currentPage === 'home' ? 'home-content' : ''}`}>
          <Routes location={location} key={location.pathname}>
            <Route path="/" element={<HomePage sceneAppearance={sceneAppearance} />} />
            <Route path="/about" element={<AboutPage sceneAppearance={sceneAppearance} />} />
            <Route path="/projects" element={<ProjectsPage sceneAppearance={sceneAppearance} />} />
            <Route path="/awards" element={<AwardsPage sceneAppearance={sceneAppearance} />} />
            <Route path="/contact" element={<ContactPage sceneAppearance={sceneAppearance} />} />
            <Route path="/device" element={<DevicePage sceneAppearance={sceneAppearance} />} />
            <Route path="/skills" element={<SkillPage sceneAppearance={sceneAppearance} />} />
            <Route path="/jailbreak" element={<RepositoryPage sceneAppearance={sceneAppearance} />} />
            <Route path="*" element={<NotFoundPage sceneAppearance={sceneAppearance} />} />
          </Routes>
        </div>

        <div className="bottom-scroll-scrim" aria-hidden="true" />
        <Footer sceneAppearance={sceneAppearance} />
      </div>
    </GlassScene>
  );
}
