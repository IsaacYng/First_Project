/* ==========================================================================
   js/core/validation.js
   Input validation helpers (Validate object)
   Bajaj Admin Panel — classic script. All files in /js share one global scope;
   load order is defined in index.html (boot/startup.js must stay last).
   ========================================================================== */
'use strict';

/* ═══════════════════════════════════════════════════════════════════════
   INPUT VALIDATION — frontend-side defense-in-depth. This does NOT replace
   Firestore Security Rules (see note above) but stops accidental bad data
   (NaN, empty strings, script injection via text fields) before it's ever
   written, and gives staff immediate, specific feedback.
   ═══════════════════════════════════════════════════════════════════════ */
const Validate = {
  // Strips angle brackets (basic XSS-in-render guard, since values are
  // interpolated into innerHTML elsewhere) and collapses whitespace.
  text(v, { min = 1, max = 120, label = 'This field' } = {}) {
    const clean = (v ?? '').toString().trim().replace(/[<>]/g, '').replace(/\s+/g, ' ');
    if (clean.length < min) return { ok: false, error: `${label} is required.` };
    if (clean.length > max) return { ok: false, error: `${label} must be under ${max} characters.` };
    return { ok: true, value: clean };
  },
  positiveNumber(v, { label = 'This value', allowZero = false, max = 100000000 } = {}) {
    const n = Number(v);
    if (v === '' || v === null || v === undefined || Number.isNaN(n)) return { ok: false, error: `${label} must be a number.` };
    if (allowZero ? n < 0 : n <= 0) return { ok: false, error: `${label} must be a positive number.` };
    if (n > max) return { ok: false, error: `${label} is too large.` };
    return { ok: true, value: n };
  },
  // Chassis / Engine numbers: real-world formats vary by manufacturer, so
  // this stays permissive — alphanumeric plus hyphens, 5–25 chars — while
  // still rejecting empty values, whitespace-only junk, or obvious garbage.
  identifierCode(v, { label = 'This field' } = {}) {
    const clean = (v ?? '').toString().trim().toUpperCase().replace(/\s+/g, '');
    if (!clean) return { ok: false, error: `${label} is required.` };
    if (!/^[A-Z0-9\-]{5,25}$/.test(clean)) return { ok: false, error: `${label} looks invalid — use 5–25 letters/numbers only.` };
    return { ok: true, value: clean };
  }
};
