// Generates all procedural dark-horror SVG assets for SHADOW SURVIVAL.
// Run with: node scripts/generate-assets.mjs

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT_ROOT = join(__dirname, '..', 'public', 'assets');

function writeSvg(relPath, content) {
  const full = join(OUT_ROOT, relPath);
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(full, content.trim() + '\n', 'utf8');
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function svgDoc(w, h, body, defs = '') {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
${defs ? `<defs>\n${defs}\n</defs>` : ''}
${body}
</svg>`;
}

function sheetDoc(frameCount, frameSize, drawFrame, defs = '') {
  const w = frameCount * frameSize;
  const h = frameSize;
  const clipDefs = Array.from({ length: frameCount }, (_, i) =>
    `  <clipPath id="f${i}"><rect x="0" y="0" width="${frameSize}" height="${frameSize}"/></clipPath>`
  ).join('\n');
  const frames = Array.from({ length: frameCount }, (_, i) =>
    `<g transform="translate(${i * frameSize},0)" clip-path="url(#f${i})">\n${drawFrame(i)}\n</g>`
  ).join('\n');
  return svgDoc(w, h, frames, `${clipDefs}\n${defs}`);
}

const f = (n) => Number(n.toFixed(2));

// ---------------------------------------------------------------------------
// 1. PLAYER TOP-DOWN SPRITE SHEET (8 x 96x96, facing RIGHT)
// Frames: 0=idle, 1=walk L, 2=walk R, 3=shoot recoil, 4=reload A, 5=reload B, 6=hurt, 7=death
// ---------------------------------------------------------------------------
function generatePlayer() {
  const defs = `
  <radialGradient id="pShadow" cx="50%" cy="50%" r="50%">
    <stop offset="0%" stop-color="#000" stop-opacity="0.62"/>
    <stop offset="70%" stop-color="#000" stop-opacity="0.28"/>
    <stop offset="100%" stop-color="#000" stop-opacity="0"/>
  </radialGradient>
  <linearGradient id="pJacket" x1="0%" y1="0%" x2="100%" y2="100%">
    <stop offset="0%" stop-color="#5d6a4c"/>
    <stop offset="55%" stop-color="#3f4936"/>
    <stop offset="100%" stop-color="#272e22"/>
  </linearGradient>
  <linearGradient id="pPack" x1="0%" y1="0%" x2="100%" y2="0%">
    <stop offset="0%" stop-color="#252822"/>
    <stop offset="100%" stop-color="#484539"/>
  </linearGradient>
  <radialGradient id="pHelmet" cx="38%" cy="35%" r="65%">
    <stop offset="0%" stop-color="#556066"/>
    <stop offset="48%" stop-color="#2f363a"/>
    <stop offset="100%" stop-color="#171b1e"/>
  </radialGradient>
  <radialGradient id="pMuzzle" cx="20%" cy="50%" r="80%">
    <stop offset="0%" stop-color="#fff8d6" stop-opacity="1"/>
    <stop offset="35%" stop-color="#ffbb38" stop-opacity="0.92"/>
    <stop offset="70%" stop-color="#ff5a14" stop-opacity="0.48"/>
    <stop offset="100%" stop-color="#ff2a00" stop-opacity="0"/>
  </radialGradient>
  <radialGradient id="pHurt" cx="50%" cy="50%" r="50%">
    <stop offset="0%" stop-color="#ff1e2e" stop-opacity="0.58"/>
    <stop offset="100%" stop-color="#80000c" stop-opacity="0"/>
  </radialGradient>`;

  const doc = sheetDoc(8, 96, (idx) => {
    if (idx === 7) {
      // Death slump: fallen slightly left, dark blood pool, rifle dropped nearby
      return `
      <ellipse cx="47" cy="50" rx="34" ry="24" fill="#3a070b" opacity="0.88"/>
      <ellipse cx="43" cy="48" rx="22" ry="15" fill="#680a12" opacity="0.72"/>
      <circle cx="64" cy="36" r="5" fill="#50080d" opacity="0.7"/>
      <circle cx="69" cy="42" r="2.8" fill="#5a0910" opacity="0.65"/>
      <g transform="translate(50,62) rotate(28)">
        <rect x="-12" y="-3" width="32" height="5" rx="1.5" fill="#1d2124" stroke="#0d0f11" stroke-width="1"/>
        <rect x="-8" y="-4" width="12" height="2" fill="#3b4247"/>
      </g>
      <g transform="translate(45,46) rotate(-18) scale(0.95)">
        <ellipse cx="-2" cy="1" rx="25" ry="14" fill="url(#pShadow)"/>
        <path d="M-24,-10 L-36,-14 L-33,-4 L-22,-2 Z" fill="#1f2326"/>
        <path d="M-24,8 L-38,11 L-35,19 L-20,13 Z" fill="#1f2326"/>
        <rect x="-19" y="-9" width="14" height="18" rx="4" fill="url(#pPack)" stroke="#141714" stroke-width="1.4"/>
        <ellipse cx="-4" cy="0" rx="15" ry="17" fill="#32382c" stroke="#151813" stroke-width="1.5"/>
        <path d="M2,-13 L18,-22 L21,-15 L7,-6 Z" fill="#37402f" stroke="#141812" stroke-width="1.2"/>
        <path d="M2,12 L19,17 L16,24 L0,16 Z" fill="#37402f" stroke="#141812" stroke-width="1.2"/>
        <circle cx="4" cy="0" r="10.5" fill="url(#pHelmet)" stroke="#111417" stroke-width="1.4" opacity="0.88"/>
        <path d="M6,-6 L12,-3 L12,3 L6,6 Z" fill="#2c1d19" opacity="0.8"/>
      </g>`;
    }

    const stride = idx === 1 ? -1 : idx === 2 ? 1 : 0;
    const recoil = idx === 3 ? -5 : 0;
    const bodyRot = idx === 1 ? -4 : idx === 2 ? 4 : idx === 6 ? -10 : idx === 4 ? 4 : idx === 5 ? -2 : 0;
    const ox = idx === 6 ? -4 : idx === 3 ? -1.5 : 0;
    const oy = idx === 1 ? -1 : idx === 2 ? 1 : 0;
    const reloadA = idx === 4;
    const reloadB = idx === 5;
    const hurt = idx === 6;

    const footL = stride * 7;
    const footR = -stride * 7;
    const gunShiftY = reloadA ? 4 : reloadB ? -2 : 0;
    const gunRot = reloadA ? 14 : reloadB ? -6 : 0;

    return `
    <g transform="translate(${f(44 + ox)},${f(48 + oy)}) rotate(${bodyRot})">
      <!-- Contact shadow -->
      <ellipse cx="0" cy="2" rx="22" ry="26" fill="url(#pShadow)"/>

      <!-- Boots / stride -->
      <g opacity="0.96">
        <ellipse cx="${f(footL - 2)}" cy="-11" rx="8.5" ry="4.5" fill="#1b1e21" stroke="#0d0f10" stroke-width="1.2"/>
        <ellipse cx="${f(footR - 2)}" cy="11" rx="8.5" ry="4.5" fill="#1b1e21" stroke="#0d0f10" stroke-width="1.2"/>
        <rect x="${f(footL - 5)}" y="-13" width="4" height="4" rx="1" fill="#32373c"/>
        <rect x="${f(footR - 5)}" y="9" width="4" height="4" rx="1" fill="#32373c"/>
      </g>

      <!-- Tactical backpack -->
      <rect x="-24" y="-13" width="14" height="26" rx="4" fill="url(#pPack)" stroke="#121512" stroke-width="1.6"/>
      <line x1="-18" y1="-12" x2="-18" y2="12" stroke="#181b17" stroke-width="1.5"/>
      <rect x="-23" y="-9" width="4" height="6" rx="1" fill="#5b5748"/>
      <rect x="-23" y="3" width="4" height="6" rx="1" fill="#5b5748"/>
      <!-- Rolled bedroll on pack -->
      <rect x="-27" y="-10" width="4.5" height="20" rx="2" fill="#464a38" stroke="#141712" stroke-width="1"/>

      <!-- Shoulders / jacket torso -->
      <path d="M-12,-20 C-1,-24 10,-20 12,-12 L12,12 C10,20 -1,24 -12,20 C-16,12 -16,-12 -12,-20 Z"
            fill="url(#pJacket)" stroke="#121610" stroke-width="1.8"/>
      <!-- Tactical vest straps & pouches -->
      <path d="M-6,-17 L5,-13 L5,13 L-6,17" fill="none" stroke="#1e221b" stroke-width="3.2"/>
      <rect x="-9" y="-13" width="7" height="26" rx="2" fill="#252923" opacity="0.82"/>
      <path d="M-11,-18 Q0,-19 8,-14" fill="none" stroke="#7c8b68" stroke-width="1.4" opacity="0.55"/>
      <path d="M-11,18 Q0,19 8,14" fill="none" stroke="#7c8b68" stroke-width="1.4" opacity="0.55"/>

      <!-- Rifle & arms group -->
      <g transform="translate(${f(recoil)},${f(gunShiftY)}) rotate(${gunRot})">
        <!-- Back/left arm -->
        ${reloadA
          ? `<path d="M3,-15 Q16,-14 21,0 Q20,6 15,7 L10,2 Q14,-4 4,-9 Z" fill="#45503b" stroke="#121610" stroke-width="1.4"/>`
          : `<path d="M2,-16 Q13,-13 24,-4 L22,2 Q10,-4 -1,-10 Z" fill="#45503b" stroke="#121610" stroke-width="1.4"/>`}
        <!-- Front/right arm -->
        ${reloadB
          ? `<path d="M3,15 Q14,16 17,4 L12,1 Q8,10 1,10 Z" fill="#4c5942" stroke="#121610" stroke-width="1.4"/>`
          : `<path d="M2,16 Q12,14 19,5 L14,1 Q8,8 -1,10 Z" fill="#4c5942" stroke="#121610" stroke-width="1.4"/>`}

        <!-- Gloved hands -->
        <circle cx="${reloadA ? 18 : 22}" cy="${reloadA ? 4 : -1}" r="3.6" fill="#23201e" stroke="#0d0e0f" stroke-width="1"/>
        <circle cx="${reloadB ? 15 : 15}" cy="${reloadB ? 2 : 4}" r="3.5" fill="#23201e" stroke="#0d0e0f" stroke-width="1"/>

        <!-- Tactical rifle -->
        <g transform="translate(8, 2)">
          <!-- Stock -->
          <rect x="-4" y="-3.2" width="11" height="5.2" rx="1" fill="#25282c" stroke="#0c0e10" stroke-width="1"/>
          <!-- Receiver -->
          <rect x="6" y="-4" width="18" height="6.8" rx="1.2" fill="#2e3439" stroke="#0c0e10" stroke-width="1.1"/>
          <rect x="9" y="-2.5" width="9" height="2" fill="#525b63" opacity="0.8"/>
          <!-- Magazine eject during reload -->
          ${reloadA ? `<rect x="13" y="4" width="5" height="8" rx="1" transform="rotate(24 15 4)" fill="#1d2125" stroke="#0b0d0e" stroke-width="0.9"/>` : ''}
          <!-- Barrel & handguard -->
          <rect x="23" y="-3" width="12" height="4.8" rx="0.8" fill="#1f2327" stroke="#0b0d0f" stroke-width="1"/>
          <rect x="34" y="-1.8" width="9" height="2.4" fill="#171a1d" stroke="#090b0c" stroke-width="0.8"/>
          <!-- Suppressor/muzzle brake -->
          <rect x="41" y="-2.2" width="3.5" height="3.2" rx="0.6" fill="#3b4147"/>
          <!-- Subtle green optic glint -->
          <rect x="12" y="-1.6" width="4" height="1.8" rx="0.4" fill="#5ad2ff" opacity="0.55"/>
          <!-- Flashlight beam edge -->
          <circle cx="34" cy="1.8" r="1.3" fill="#ffebc0" opacity="0.7"/>
        </g>

        <!-- Shoot muzzle flash -->
        ${idx === 3 ? `
        <g transform="translate(52, 1.5)">
          <ellipse cx="10" cy="0" rx="15" ry="9" fill="url(#pMuzzle)"/>
          <polygon points="0,-2 17,-8 9,-1 22,0 9,1 17,8 0,2" fill="#fff2b0" opacity="0.95"/>
          <polygon points="0,-1 10,-3 7,0 10,3 0,1" fill="#ffffff"/>
        </g>` : ''}
      </g>

      <!-- Head & tactical helmet -->
      <circle cx="1" cy="0" r="11.2" fill="url(#pHelmet)" stroke="#0f1214" stroke-width="1.7"/>
      <!-- Helmet strap & ridge -->
      <path d="M-7,-7 Q0,-10 7,-7" fill="none" stroke="#6c787f" stroke-width="1.4" opacity="0.65"/>
      <path d="M-3,-9 L-1,9" fill="none" stroke="#181c1f" stroke-width="1.6" opacity="0.75"/>
      <!-- NVG mount on front -->
      <rect x="9.5" y="-3.2" width="3.2" height="6.4" rx="0.8" fill="#181c1f" stroke="#454f54" stroke-width="0.7"/>
      <circle cx="12.2" cy="-1.6" r="1.1" fill="#6bf0b8" opacity="0.85"/>
      <circle cx="12.2" cy="1.6" r="1.1" fill="#6bf0b8" opacity="0.85"/>
      <!-- Subtle top-left rim highlight -->
      <path d="M-8,-5 A10,10 0 0,1 6,-8" fill="none" stroke="#9db0b8" stroke-width="1.4" opacity="0.48"/>

      ${hurt ? `<circle cx="0" cy="0" r="30" fill="url(#pHurt)"/>
      <path d="M-16,-18 L18,16 M18,-18 L-16,16" stroke="#ff5252" stroke-width="2" opacity="0.32"/>` : ''}
    </g>`;
  }, defs);

  writeSvg('player/player_sheet.svg', doc);
}

// ---------------------------------------------------------------------------
// 2. ZOMBIE TOP-DOWN SPRITE SHEETS (5 sheets x 6 frames x 96x96, facing RIGHT)
// Frames: 0=idle, 1=walk L, 2=walk R, 3=attack lunge, 4=hurt flash, 5=death
// ---------------------------------------------------------------------------
function makeZombieSheet(filename, cfg) {
  const defs = `
  <radialGradient id="zShad" cx="50%" cy="50%" r="50%">
    <stop offset="0%" stop-color="#000" stop-opacity="0.62"/>
    <stop offset="75%" stop-color="#000" stop-opacity="0.22"/>
    <stop offset="100%" stop-color="#000" stop-opacity="0"/>
  </radialGradient>
  <radialGradient id="zHead" cx="38%" cy="35%" r="65%">
    <stop offset="0%" stop-color="${cfg.skinHi}"/>
    <stop offset="60%" stop-color="${cfg.skin}"/>
    <stop offset="100%" stop-color="${cfg.skinDark}"/>
  </radialGradient>
  <linearGradient id="zBody" x1="0%" y1="0%" x2="100%" y2="100%">
    <stop offset="0%" stop-color="${cfg.clothHi}"/>
    <stop offset="65%" stop-color="${cfg.cloth}"/>
    <stop offset="100%" stop-color="${cfg.clothDark}"/>
  </linearGradient>
  <radialGradient id="zGlow" cx="50%" cy="50%" r="50%">
    <stop offset="0%" stop-color="${cfg.accent}" stop-opacity="0.95"/>
    <stop offset="55%" stop-color="${cfg.accent}" stop-opacity="0.32"/>
    <stop offset="100%" stop-color="${cfg.accent}" stop-opacity="0"/>
  </radialGradient>
  <radialGradient id="zHurt" cx="50%" cy="50%" r="50%">
    <stop offset="0%" stop-color="#ffe5e5" stop-opacity="0.65"/>
    <stop offset="60%" stop-color="#ff2e3b" stop-opacity="0.35"/>
    <stop offset="100%" stop-color="#700008" stop-opacity="0"/>
  </radialGradient>`;

  const s = cfg.scale || 1;
  const sw = cfg.shoulderW || 16;
  const sl = cfg.shoulderL || 13;

  const doc = sheetDoc(6, 96, (idx) => {
    if (idx === 5) {
      // Death/fallen
      return `
      <ellipse cx="48" cy="50" rx="${f(26 * s)}" ry="${f(19 * s)}" fill="${cfg.blood}" opacity="0.88"/>
      <ellipse cx="42" cy="46" rx="${f(16 * s)}" ry="${f(12 * s)}" fill="${cfg.bloodHi}" opacity="0.68"/>
      <circle cx="66" cy="58" r="4.5" fill="${cfg.blood}" opacity="0.7"/>
      <circle cx="30" cy="36" r="3.5" fill="${cfg.blood}" opacity="0.65"/>
      <g transform="translate(46,48) rotate(${cfg.deadRot || 22}) scale(${f(s * 0.92)})">
        <path d="M-8,-${sw} L-24,-${sw + 8} L-27,-${sw} L-11,-8 Z" fill="${cfg.skinDark}" stroke="#101210" stroke-width="1.2"/>
        <path d="M-8,${sw} L-22,${sw + 10} L-26,${sw + 2} L-12,8 Z" fill="${cfg.skinDark}" stroke="#101210" stroke-width="1.2"/>
        <ellipse cx="-2" cy="0" rx="${sl}" ry="${sw}" fill="url(#zBody)" stroke="#111310" stroke-width="1.6"/>
        <path d="M4,-${sw - 3} L22,-${sw + 4} L24,-${sw - 3} L8,-5 Z" fill="${cfg.skin}" stroke="#101210" stroke-width="1.2"/>
        <path d="M4,${sw - 3} L24,${sw - 1} L22,${sw + 6} L8,6 Z" fill="${cfg.skin}" stroke="#101210" stroke-width="1.2"/>
        <circle cx="7" cy="-1" r="${f(cfg.headR || 10)}" fill="url(#zHead)" stroke="#101210" stroke-width="1.4" opacity="0.85"/>
        ${cfg.extra ? cfg.extra(idx) : ''}
      </g>`;
    }

    const sway = idx === 1 ? -1 : idx === 2 ? 1 : 0;
    const lunge = idx === 3 ? 8 : 0;
    const hurt = idx === 4;
    const rot = idx === 1 ? -7 : idx === 2 ? 7 : idx === 3 ? 3 : hurt ? -12 : 0;
    const armReachL = idx === 3 ? 30 : 21 + sway * 5;
    const armReachR = idx === 3 ? 32 : 21 - sway * 5;
    const armSpread = idx === 3 ? 11 : 14;
    const ox = (idx === 3 ? 6 : 0) + (hurt ? -5 : 0);

    return `
    <g transform="translate(${f(45 + ox)},${f(48 + sway * 1.4)}) rotate(${rot}) scale(${s})">
      <ellipse cx="0" cy="2" rx="${f(sl + 10)}" ry="${f(sw + 8)}" fill="url(#zShad)"/>

      <!-- Shuffling feet -->
      <ellipse cx="${f(sway * 5 - 3)}" cy="-${f(sw * 0.62)}" rx="7" ry="4" fill="#191b18" stroke="#0b0c0a" stroke-width="1"/>
      <ellipse cx="${f(-sway * 5 - 3)}" cy="${f(sw * 0.62)}" rx="7" ry="4" fill="#191b18" stroke="#0b0c0a" stroke-width="1"/>

      <!-- Arms reaching forward -->
      <path d="M-2,-${f(sw - 1)} Q${f(armReachL * 0.45)},-${f(armSpread + 2)} ${f(armReachL)},-${f(armSpread - 4)} L${f(armReachL - 2)},-${f(armSpread - 9)} Q${f(armReachL * 0.4)},-${f(armSpread - 4)} -4,-${f(sw - 7)} Z"
            fill="url(#zHead)" stroke="#111310" stroke-width="1.4"/>
      <path d="M-2,${f(sw - 1)} Q${f(armReachR * 0.45)},${f(armSpread + 2)} ${f(armReachR)},${f(armSpread - 4)} L${f(armReachR - 2)},${f(armSpread - 9)} Q${f(armReachR * 0.4)},${f(armSpread - 4)} -4,${f(sw - 7)} Z"
            fill="url(#zHead)" stroke="#111310" stroke-width="1.4"/>

      <!-- Claws / stained fingers -->
      <path d="M${f(armReachL)},-${f(armSpread - 4)} l4,-2 M${f(armReachL)},-${f(armSpread - 6)} l5,0 M${f(armReachL - 1)},-${f(armSpread - 8)} l4,2"
            stroke="${cfg.claw}" stroke-width="1.6" stroke-linecap="round"/>
      <path d="M${f(armReachR)},${f(armSpread - 4)} l4,2 M${f(armReachR)},${f(armSpread - 6)} l5,0 M${f(armReachR - 1)},${f(armSpread - 8)} l4,-2"
            stroke="${cfg.claw}" stroke-width="1.6" stroke-linecap="round"/>

      <!-- Torso -->
      <path d="M-${sl},-${f(sw * 0.88)} C-2,-${f(sw + 3)} ${f(sl * 0.65)},-${f(sw * 0.92)} ${f(sl * 0.85)},-${f(sw * 0.55)} L${f(sl * 0.85)},${f(sw * 0.55)} C${f(sl * 0.65)},${f(sw * 0.92)} -2,${f(sw + 3)} -${sl},${f(sw * 0.88)} C-${f(sl + 4)},${f(sw * 0.4)} -${f(sl + 4)},-${f(sw * 0.4)} -${sl},-${f(sw * 0.88)} Z"
            fill="url(#zBody)" stroke="#10120f" stroke-width="1.8"/>

      <!-- Tattered / grime / gore detail -->
      <path d="M-8,-${f(sw * 0.6)} Q-1,-2 -6,${f(sw * 0.55)}" fill="none" stroke="${cfg.blood}" stroke-width="2.6" opacity="0.68"/>
      <circle cx="-6" cy="-5" r="3" fill="${cfg.blood}" opacity="0.45"/>
      <circle cx="-4" cy="7" r="2.2" fill="${cfg.clothDark}" opacity="0.7"/>

      ${cfg.extra ? cfg.extra(idx) : ''}

      <!-- Head -->
      <g transform="translate(${f(lunge * 0.25 + 2)}, 0)">
        <circle cx="0" cy="0" r="${f(cfg.headR || 10.5)}" fill="url(#zHead)" stroke="#0f120e" stroke-width="1.6"/>
        ${cfg.headDetail ? cfg.headDetail(idx) : ''}
        <!-- Glowing eyes -->
        <circle cx="${f((cfg.headR || 10.5) * 0.62)}" cy="-3.6" r="${f(cfg.eyeR || 1.9)}" fill="${cfg.accent}"/>
        <circle cx="${f((cfg.headR || 10.5) * 0.62)}" cy="3.6" r="${f(cfg.eyeR || 1.9)}" fill="${cfg.accent}"/>
        <circle cx="${f((cfg.headR || 10.5) * 0.62)}" cy="-3.6" r="${f((cfg.eyeR || 1.9) * 2.4)}" fill="url(#zGlow)" opacity="0.75"/>
        <circle cx="${f((cfg.headR || 10.5) * 0.62)}" cy="3.6" r="${f((cfg.eyeR || 1.9) * 2.4)}" fill="url(#zGlow)" opacity="0.75"/>
      </g>

      ${idx === 3 ? `<path d="M${f(armReachL + 2)},-${f(armSpread - 1)} Q36,0 ${f(armReachR + 2)},${f(armSpread - 1)}" fill="none" stroke="${cfg.accent}" stroke-width="1.8" opacity="0.45"/>` : ''}
      ${hurt ? `<circle cx="0" cy="0" r="26" fill="url(#zHurt)"/>` : ''}
    </g>`;
  }, defs);

  writeSvg(`zombies/${filename}`, doc);
}

function generateZombies() {
  // Walker: pale-green tattered shirt
  makeZombieSheet('zombie_walker_sheet.svg', {
    skinHi: '#a9bf8b', skin: '#748a5b', skinDark: '#435234',
    clothHi: '#8a917d', cloth: '#596050', clothDark: '#30342b',
    blood: '#5d1419', bloodHi: '#861d24', claw: '#442020', accent: '#d8f078',
    scale: 0.98, shoulderW: 16, shoulderL: 12, headR: 10.2, eyeR: 1.6,
    extra: () => `<path d="M-11,-9 L-16,-4 L-11,1 L-15,8 L-9,12" fill="none" stroke="#30342b" stroke-width="2" opacity="0.75"/>
                  <ellipse cx="4" cy="-10" rx="5" ry="2.2" fill="#5d1419" opacity="0.6"/>`,
    headDetail: () => `<path d="M-5,-7 Q0,-9 4,-5" fill="none" stroke="#35402a" stroke-width="1.6"/>
                       <circle cx="-3" cy="4" r="2.2" fill="#4f171b" opacity="0.5"/>`,
  });

  // Runner: lean crimson-stained hunched sprinter
  makeZombieSheet('zombie_runner_sheet.svg', {
    skinHi: '#c48f82', skin: '#8d5d54', skinDark: '#4c2c27',
    clothHi: '#6b2226', cloth: '#471519', clothDark: '#260a0d',
    blood: '#6e0d15', bloodHi: '#a41621', claw: '#8c171f', accent: '#ff5238',
    scale: 0.92, shoulderW: 13.5, shoulderL: 11, headR: 9.4, eyeR: 2.0, deadRot: -34,
    extra: () => `<path d="M-11,-6 L-3,-1 L-9,5 L0,10" fill="none" stroke="#a41621" stroke-width="2.2" opacity="0.8"/>
                  <path d="M-13,-12 L-19,-15 M-14,11 L-20,14" stroke="#3c1114" stroke-width="2.4" stroke-linecap="round"/>`,
    headDetail: () => `<path d="M5,-5 L11,-2 L11,2 L5,5" fill="#4e0c12" opacity="0.7"/>`,
  });

  // Tank: huge bulky dark-grey/brown armored hulk
  makeZombieSheet('zombie_tank_sheet.svg', {
    skinHi: '#8a8275', skin: '#5d554b', skinDark: '#302b25',
    clothHi: '#4f514f', cloth: '#313433', clothDark: '#1b1c1b',
    blood: '#4d1012', bloodHi: '#78191e', claw: '#2f2924', accent: '#ffb042',
    scale: 1.16, shoulderW: 20, shoulderL: 15, headR: 10.6, eyeR: 1.8, deadRot: 12,
    extra: () => `
      <rect x="-11" y="-21" width="16" height="8" rx="2.5" fill="#444849" stroke="#141616" stroke-width="1.4"/>
      <rect x="-11" y="13" width="16" height="8" rx="2.5" fill="#444849" stroke="#141616" stroke-width="1.4"/>
      <line x1="-10" y1="-17" x2="4" y2="-17" stroke="#6c7275" stroke-width="1"/>
      <line x1="-10" y1="17" x2="4" y2="17" stroke="#6c7275" stroke-width="1"/>
      <path d="M-14,-8 L-8,-12 L-4,0 L-9,11 L-15,7 Z" fill="#2b2e2d" stroke="#111212" stroke-width="1.3"/>
      <circle cx="-8" cy="-4" r="1.4" fill="#888"/>
      <circle cx="-8" cy="5" r="1.4" fill="#888"/>`,
    headDetail: () => `<path d="M-7,-8 L6,-7 L8,7 L-7,8 Z" fill="#3a3d3c" stroke="#111" stroke-width="1.1" opacity="0.65"/>`,
  });

  // Toxic: glowing acid-green pustules & visor/drool
  makeZombieSheet('zombie_toxic_sheet.svg', {
    skinHi: '#a4e36f', skin: '#5f8f3d', skinDark: '#2c471b',
    clothHi: '#42523a', cloth: '#293324', clothDark: '#161c13',
    blood: '#3e7319', bloodHi: '#85ff2e', claw: '#7bff38', accent: '#9eff38',
    scale: 1.0, shoulderW: 17, shoulderL: 13.5, headR: 10.6, eyeR: 2.1,
    extra: (idx) => {
      const pulse = idx % 2 === 0 ? 1 : 1.12;
      return `
      <circle cx="-7" cy="-9" r="${f(5.5 * pulse)}" fill="#69e028" stroke="#1f3b0d" stroke-width="1.2"/>
      <circle cx="-9" cy="7" r="${f(6.2 * pulse)}" fill="#7df230" stroke="#1f3b0d" stroke-width="1.2"/>
      <circle cx="-1" cy="11" r="4" fill="#9eff48" stroke="#223e0d" stroke-width="1"/>
      <circle cx="-7" cy="-9" r="9" fill="url(#zGlow)" opacity="0.52"/>
      <circle cx="-9" cy="7" r="10" fill="url(#zGlow)" opacity="0.58"/>
      <circle cx="-8" cy="-10" r="1.8" fill="#e6ffb3" opacity="0.9"/>
      <circle cx="-10" cy="6" r="2" fill="#e6ffb3" opacity="0.9"/>
      <path d="M10,1 Q18,5 15,12" fill="none" stroke="#9eff38" stroke-width="1.8" stroke-linecap="round" opacity="0.72"/>`;
    },
    headDetail: () => `<rect x="4" y="-6.5" width="4.5" height="13" rx="2" fill="#172112" stroke="#85ff2e" stroke-width="0.9"/>`,
  });

  // Elite: obsidian hooded/armored stalker with glowing red eyes
  makeZombieSheet('zombie_elite_sheet.svg', {
    skinHi: '#5a555f', skin: '#2a262f', skinDark: '#121016',
    clothHi: '#39323f', cloth: '#1f1b24', clothDark: '#0c0a0f',
    blood: '#4d0812', bloodHi: '#8a0f21', claw: '#d92638', accent: '#ff1f3a',
    scale: 1.06, shoulderW: 17.5, shoulderL: 13.5, headR: 10.8, eyeR: 2.3,
    extra: () => `
      <path d="M-16,-15 L-28,-8 L-23,0 L-29,8 L-16,15 Z" fill="#151218" stroke="#3c1b22" stroke-width="1.2"/>
      <path d="M-6,-18 L10,-15 L4,-10 L-9,-12 Z" fill="#2e2834" stroke="#0c0a0e" stroke-width="1"/>
      <path d="M-6,18 L10,15 L4,10 L-9,12 Z" fill="#2e2834" stroke="#0c0a0e" stroke-width="1"/>
      <path d="M22,-11 L34,-12 L27,-7" fill="#c9c2d1" stroke="#ff1f3a" stroke-width="0.8" opacity="0.85"/>
      <path d="M22,11 L34,12 L27,7" fill="#c9c2d1" stroke="#ff1f3a" stroke-width="0.8" opacity="0.85"/>`,
    headDetail: () => `<path d="M-11,-9 Q2,-14 11,-5 Q6,0 11,5 Q2,14 -11,9 Z" fill="#141118" stroke="#451923" stroke-width="1.3"/>
                       <line x1="2" y1="-4" x2="8" y2="-3" stroke="#ff1f3a" stroke-width="1.4"/>
                       <line x1="2" y1="4" x2="8" y2="3" stroke="#ff1f3a" stroke-width="1.4"/>`,
  });
}

// ---------------------------------------------------------------------------
// 3. BOSS TOP-DOWN SPRITE SHEETS (3 sheets x 6 frames x 144x144, facing RIGHT)
// Frames: 0=idle, 1=walk L, 2=walk R, 3=heavy attack, 4=hurt, 5=death
// ---------------------------------------------------------------------------
function generateBosses() {
  // Boss 1: Iron Butcher
  {
    const defs = `
    <radialGradient id="bShad" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#000" stop-opacity="0.72"/>
      <stop offset="70%" stop-color="#000" stop-opacity="0.32"/>
      <stop offset="100%" stop-color="#000" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="bSkin" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#9e7f76"/>
      <stop offset="55%" stop-color="#694d47"/>
      <stop offset="100%" stop-color="#362421"/>
    </linearGradient>
    <linearGradient id="bApron" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#4e3d35"/>
      <stop offset="50%" stop-color="#2c201b"/>
      <stop offset="100%" stop-color="#170f0c"/>
    </linearGradient>
    <linearGradient id="bBlade" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#d4d7db"/>
      <stop offset="55%" stop-color="#7c8085"/>
      <stop offset="100%" stop-color="#34373b"/>
    </linearGradient>
    <radialGradient id="bHurt" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#ffcccc" stop-opacity="0.62"/>
      <stop offset="60%" stop-color="#ff2636" stop-opacity="0.32"/>
      <stop offset="100%" stop-color="#550006" stop-opacity="0"/>
    </radialGradient>`;

    const doc = sheetDoc(6, 144, (idx) => {
      if (idx === 5) {
        return `
        <ellipse cx="70" cy="74" rx="56" ry="42" fill="#46060b" opacity="0.9"/>
        <ellipse cx="64" cy="70" rx="38" ry="26" fill="#7c0c15" opacity="0.72"/>
        <g transform="translate(88,100) rotate(24)">
          <rect x="-12" y="-5" width="44" height="10" rx="2" fill="#4f3528" stroke="#18100c" stroke-width="1.5"/>
          <path d="M22,-18 L52,-12 L48,14 L22,12 Z" fill="url(#bBlade)" stroke="#1b1d1f" stroke-width="1.6"/>
          <path d="M26,4 L48,12 L48,14 L22,12 Z" fill="#8e0e18" opacity="0.88"/>
        </g>
        <g transform="translate(68,68) rotate(-18) scale(0.9)">
          <ellipse cx="-4" cy="0" rx="32" ry="38" fill="url(#bApron)" stroke="#120b09" stroke-width="2.4"/>
          <path d="M-20,-34 L-12,-46 L0,-34" fill="#686d73" stroke="#18191b" stroke-width="1.4"/>
          <circle cx="8" cy="0" r="16" fill="#3a3d40" stroke="#121416" stroke-width="2"/>
          <rect x="14" y="-8" width="6" height="16" rx="1" fill="#180b0d"/>
        </g>`;
      }
      const sway = idx === 1 ? -1 : idx === 2 ? 1 : 0;
      const swing = idx === 3 ? -38 : sway * 8;
      const hurt = idx === 4;
      const ox = idx === 3 ? 8 : hurt ? -6 : 0;

      return `
      <g transform="translate(${f(68 + ox)},${f(72 + sway * 2)}) rotate(${f(sway * 4 + (hurt ? -8 : 0))})">
        <ellipse cx="0" cy="4" rx="46" ry="52" fill="url(#bShad)"/>
        <!-- Heavy boots -->
        <ellipse cx="${f(sway * 8 - 8)}" cy="-26" rx="13" ry="7.5" fill="#191615" stroke="#0b0908" stroke-width="1.5"/>
        <ellipse cx="${f(-sway * 8 - 8)}" cy="26" rx="13" ry="7.5" fill="#191615" stroke="#0b0908" stroke-width="1.5"/>

        <!-- Left hooked arm -->
        <path d="M0,-32 Q24,-34 38,-22 L33,-12 Q18,-22 -4,-20 Z" fill="url(#bSkin)" stroke="#160f0d" stroke-width="2"/>
        <path d="M36,-21 C46,-21 49,-12 40,-10" fill="none" stroke="#c0c4c8" stroke-width="4" stroke-linecap="round"/>

        <!-- Massive torso + leather apron -->
        <path d="M-28,-38 C-4,-46 20,-38 26,-24 L26,24 C20,38 -4,46 -28,38 C-38,20 -38,-20 -28,-38 Z"
              fill="url(#bApron)" stroke="#120c0a" stroke-width="2.6"/>
        <!-- Blood splatter across apron -->
        <path d="M-12,-28 L16,-14 L12,24 L-18,16 Z" fill="#5e0d14" opacity="0.58"/>
        <circle cx="2" cy="10" r="9" fill="#7c0e17" opacity="0.62"/>
        <circle cx="-12" cy="-12" r="6" fill="#720d15" opacity="0.52"/>
        <!-- Iron spiked pauldrons -->
        <path d="M-18,-42 L-6,-48 L12,-38 L4,-26 L-18,-28 Z" fill="#4f5459" stroke="#181a1c" stroke-width="1.8"/>
        <polygon points="-10,-46 -14,-56 -4,-44" fill="#9ea3a8" stroke="#1d1f21" stroke-width="1.2"/>
        <polygon points="0,-43 -1,-54 7,-40" fill="#9ea3a8" stroke="#1d1f21" stroke-width="1.2"/>
        <path d="M-18,42 L-6,48 L12,38 L4,26 L-18,28 Z" fill="#4f5459" stroke="#181a1c" stroke-width="1.8"/>
        <polygon points="-10,46 -14,56 -4,44" fill="#9ea3a8" stroke="#1d1f21" stroke-width="1.2"/>
        <polygon points="0,43 -1,54 7,40" fill="#9ea3a8" stroke="#1d1f21" stroke-width="1.2"/>

        <!-- Right cleaver arm -->
        <g transform="translate(8, 28) rotate(${swing})">
          <path d="M-10,-6 Q14,-4 28,2 L25,13 Q10,8 -10,6 Z" fill="url(#bSkin)" stroke="#160f0d" stroke-width="2"/>
          <!-- Spiked giant cleaver -->
          <g transform="translate(22, 6)">
            <rect x="-8" y="-3.5" width="22" height="7" rx="1.5" fill="#4c3123" stroke="#170e0a" stroke-width="1.4"/>
            <path d="M12,-14 L46,-8 L42,16 L12,12 Z" fill="url(#bBlade)" stroke="#1b1d20" stroke-width="1.8"/>
            <path d="M18,5 L42,13 L42,16 L12,12 Z" fill="#960f19" opacity="0.88"/>
            <polygon points="24,-12 28,-20 32,-10" fill="#b7bcc2" stroke="#1b1d20" stroke-width="1"/>
            <polygon points="34,-10 40,-18 41,-8" fill="#b7bcc2" stroke="#1b1d20" stroke-width="1"/>
            <circle cx="38" cy="-2" r="3" fill="#212428"/>
          </g>
        </g>

        <!-- Heavy slash arc on attack -->
        ${idx === 3 ? `<path d="M40,-42 A56,56 0 0,1 58,36" fill="none" stroke="#ff3040" stroke-width="6" stroke-linecap="round" opacity="0.68"/>
                       <path d="M46,-36 A50,50 0 0,1 60,28" fill="none" stroke="#ffd2d2" stroke-width="2.2" stroke-linecap="round" opacity="0.85"/>` : ''}

        <!-- Iron-masked head -->
        <circle cx="4" cy="0" r="17" fill="url(#bSkin)" stroke="#160f0d" stroke-width="2"/>
        <path d="M-2,-15 C14,-15 21,-7 21,0 C21,7 14,15 -2,15 C4,6 4,-6 -2,-15 Z" fill="#52565c" stroke="#181a1c" stroke-width="1.8"/>
        <rect x="11" y="-7.5" width="4.5" height="5" rx="1" fill="#ff2636"/>
        <rect x="11" y="2.5" width="4.5" height="5" rx="1" fill="#ff2636"/>
        <!-- Bolts -->
        <circle cx="5" cy="-10" r="1.6" fill="#9fa4ab"/>
        <circle cx="5" cy="10" r="1.6" fill="#9fa4ab"/>

        ${hurt ? `<circle cx="0" cy="0" r="46" fill="url(#bHurt)"/>` : ''}
      </g>`;
    }, defs);
    writeSvg('bosses/boss_butcher_sheet.svg', doc);
  }

  // Boss 2: Plague Lord
  {
    const defs = `
    <radialGradient id="plShad" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#000" stop-opacity="0.72"/>
      <stop offset="70%" stop-color="#000" stop-opacity="0.28"/>
      <stop offset="100%" stop-color="#000" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="plBody" cx="42%" cy="38%" r="65%">
      <stop offset="0%" stop-color="#5d7e39"/>
      <stop offset="55%" stop-color="#354d21"/>
      <stop offset="100%" stop-color="#19260f"/>
    </radialGradient>
    <radialGradient id="plSac" cx="35%" cy="35%" r="65%">
      <stop offset="0%" stop-color="#e7ff99"/>
      <stop offset="45%" stop-color="#98f02e"/>
      <stop offset="100%" stop-color="#3a7514"/>
    </radialGradient>
    <radialGradient id="plAura" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#9eff38" stop-opacity="0.65"/>
      <stop offset="55%" stop-color="#52b818" stop-opacity="0.25"/>
      <stop offset="100%" stop-color="#2c6e0a" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="plHurt" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#fff4cc" stop-opacity="0.62"/>
      <stop offset="60%" stop-color="#9eff38" stop-opacity="0.32"/>
      <stop offset="100%" stop-color="#2e5900" stop-opacity="0"/>
    </radialGradient>`;

    const doc = sheetDoc(6, 144, (idx) => {
      if (idx === 5) {
        return `
        <ellipse cx="72" cy="72" rx="60" ry="46" fill="#2c5c10" opacity="0.88"/>
        <ellipse cx="68" cy="70" rx="44" ry="30" fill="#6bd424" opacity="0.58"/>
        <circle cx="48" cy="54" r="10" fill="#9eff38" opacity="0.45"/>
        <circle cx="96" cy="84" r="12" fill="#9eff38" opacity="0.4"/>
        <g transform="translate(70,70) rotate(14) scale(0.9)">
          <ellipse cx="0" cy="0" rx="36" ry="38" fill="url(#plBody)" stroke="#121d09" stroke-width="2.4"/>
          <circle cx="-12" cy="-14" r="11" fill="url(#plSac)" opacity="0.72"/>
          <circle cx="-14" cy="14" r="9" fill="url(#plSac)" opacity="0.65"/>
          <circle cx="14" cy="0" r="14" fill="#273a17" stroke="#101808" stroke-width="2"/>
        </g>`;
      }
      const sway = idx === 1 ? -1 : idx === 2 ? 1 : 0;
      const pulse = idx === 3 ? 1.18 : idx % 2 === 0 ? 1.0 : 1.08;
      const hurt = idx === 4;
      const ox = idx === 3 ? 6 : hurt ? -5 : 0;

      return `
      <g transform="translate(${f(68 + ox)},${f(72 + sway * 2)}) rotate(${f(sway * 5)})">
        <ellipse cx="0" cy="3" rx="52" ry="56" fill="url(#plShad)"/>
        <circle cx="0" cy="0" r="${f(54 * pulse)}" fill="url(#plAura)" opacity="0.42"/>

        <!-- Tendrils -->
        <path d="M-24,-30 Q-42,-44 -34,-54" fill="none" stroke="#364f20" stroke-width="6" stroke-linecap="round"/>
        <path d="M-24,30 Q-42,44 -34,54" fill="none" stroke="#364f20" stroke-width="6" stroke-linecap="round"/>
        <path d="M-32,-8 Q-50,-16 -46,4" fill="none" stroke="#456628" stroke-width="5" stroke-linecap="round"/>

        <!-- Bulging spore arms -->
        <path d="M4,-34 Q26,-38 44,-22 L38,-10 Q20,-24 -2,-20 Z" fill="url(#plBody)" stroke="#121c0b" stroke-width="2"/>
        <path d="M4,34 Q26,38 44,22 L38,10 Q20,24 -2,20 Z" fill="url(#plBody)" stroke="#121c0b" stroke-width="2"/>
        <circle cx="40" cy="-16" r="${f(7 * pulse)}" fill="url(#plSac)" stroke="#1f3b0d" stroke-width="1.3"/>
        <circle cx="40" cy="16" r="${f(7 * pulse)}" fill="url(#plSac)" stroke="#1f3b0d" stroke-width="1.3"/>

        <!-- Massive bloated body -->
        <ellipse cx="-2" cy="0" rx="34" ry="38" fill="url(#plBody)" stroke="#101809" stroke-width="2.6"/>
        <!-- Exposed dark rib plates -->
        <path d="M6,-24 Q14,-12 6,0 Q14,12 6,24" fill="none" stroke="#22281c" stroke-width="4"/>
        <!-- Glowing pustule sacs -->
        <circle cx="-12" cy="-18" r="${f(13 * pulse)}" fill="url(#plSac)" stroke="#24420f" stroke-width="1.6"/>
        <circle cx="-16" cy="15" r="${f(14 * pulse)}" fill="url(#plSac)" stroke="#24420f" stroke-width="1.6"/>
        <circle cx="-24" cy="-2" r="${f(9 * pulse)}" fill="url(#plSac)" stroke="#24420f" stroke-width="1.4"/>
        <circle cx="-14" cy="-21" r="3.4" fill="#f6ffd1" opacity="0.9"/>
        <circle cx="-19" cy="11" r="3.8" fill="#f6ffd1" opacity="0.9"/>

        <!-- Attack toxic burst -->
        ${idx === 3 ? `
        <circle cx="52" cy="0" r="24" fill="url(#plAura)" opacity="0.9"/>
        <circle cx="54" cy="-10" r="5" fill="#b7ff42"/>
        <circle cx="62" cy="4" r="6" fill="#d0ff6b"/>
        <circle cx="48" cy="12" r="4" fill="#8ef028"/>` : ''}

        <!-- Mutated crowned skull head -->
        <circle cx="14" cy="0" r="15.5" fill="url(#plBody)" stroke="#101909" stroke-width="2"/>
        <circle cx="22" cy="-5.5" r="3.1" fill="#e5ff66"/>
        <circle cx="22" cy="5.5" r="3.1" fill="#e5ff66"/>
        <circle cx="25" cy="0" r="2.2" fill="#e5ff66"/>
        <path d="M12,-14 L18,-22 L21,-12 M12,14 L18,22 L21,12" stroke="#1e2c11" stroke-width="3" fill="none" stroke-linecap="round"/>

        ${hurt ? `<circle cx="0" cy="0" r="48" fill="url(#plHurt)"/>` : ''}
      </g>`;
    }, defs);
    writeSvg('bosses/boss_plague_sheet.svg', doc);
  }

  // Boss 3: Omega Subject-09 (Armored Military Mech-Juggernaut)
  {
    const defs = `
    <radialGradient id="jShad" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#000" stop-opacity="0.76"/>
      <stop offset="72%" stop-color="#000" stop-opacity="0.34"/>
      <stop offset="100%" stop-color="#000" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="jArmor" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#5d666b"/>
      <stop offset="48%" stop-color="#343b40"/>
      <stop offset="100%" stop-color="#191e21"/>
    </linearGradient>
    <linearGradient id="jHazard" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#ffbb24"/>
      <stop offset="100%" stop-color="#d45e08"/>
    </linearGradient>
    <radialGradient id="jVisor" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#fff4bf"/>
      <stop offset="45%" stop-color="#ff8c1a"/>
      <stop offset="100%" stop-color="#ff3300" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="jFlash" cx="20%" cy="50%" r="80%">
      <stop offset="0%" stop-color="#fff7c2"/>
      <stop offset="45%" stop-color="#ff8a14" stop-opacity="0.9"/>
      <stop offset="100%" stop-color="#ff2a00" stop-opacity="0"/>
    </radialGradient>`;

    const doc = sheetDoc(6, 144, (idx) => {
      if (idx === 5) {
        return `
        <ellipse cx="70" cy="72" rx="54" ry="42" fill="#1b1817" opacity="0.88"/>
        <ellipse cx="64" cy="68" rx="34" ry="24" fill="#3a2112" opacity="0.62"/>
        <g transform="translate(70,70) rotate(18) scale(0.9)">
          <rect x="-32" y="-36" width="58" height="72" rx="10" fill="url(#jArmor)" stroke="#0f1214" stroke-width="2.6"/>
          <rect x="-14" y="-44" width="28" height="14" rx="3" fill="#463725" stroke="#111" stroke-width="1.6"/>
          <rect x="-14" y="30" width="28" height="14" rx="3" fill="#463725" stroke="#111" stroke-width="1.6"/>
          <circle cx="4" cy="0" r="14" fill="#1b1f22" stroke="#0d0f11" stroke-width="2"/>
          <line x1="-18" y1="-16" x2="18" y2="18" stroke="#111" stroke-width="3"/>
          <circle cx="-12" cy="14" r="6" fill="#ff5b14" opacity="0.55"/>
        </g>`;
      }
      const sway = idx === 1 ? -1 : idx === 2 ? 1 : 0;
      const recoil = idx === 3 ? -5 : 0;
      const hurt = idx === 4;
      const ox = hurt ? -5 : 0;

      return `
      <g transform="translate(${f(68 + ox)},${f(72 + sway * 1.8)}) rotate(${f(sway * 3)})">
        <ellipse cx="0" cy="3" rx="52" ry="56" fill="url(#jShad)"/>

        <!-- Heavy mech feet -->
        <rect x="${f(sway * 6 - 16)}" y="-30" width="24" height="12" rx="2" fill="#1d2226" stroke="#0c0e10" stroke-width="1.6"/>
        <rect x="${f(-sway * 6 - 16)}" y="18" width="24" height="12" rx="2" fill="#1d2226" stroke="#0c0e10" stroke-width="1.6"/>

        <!-- Rear reactor / exhaust vents -->
        <rect x="-38" y="-22" width="16" height="44" rx="4" fill="#23282c" stroke="#0c0e10" stroke-width="2"/>
        <circle cx="-30" cy="-11" r="5" fill="#ff6a14" opacity="0.72"/>
        <circle cx="-30" cy="11" r="5" fill="#ff6a14" opacity="0.72"/>

        <!-- Core chassis -->
        <path d="M-26,-36 L14,-32 L26,-18 L26,18 L14,32 L-26,36 Z"
              fill="url(#jArmor)" stroke="#0e1113" stroke-width="2.6"/>
        <!-- Hazard stripes on chest plate -->
        <rect x="-8" y="-22" width="18" height="44" rx="2" fill="#262c30" stroke="#101315" stroke-width="1.6"/>
        <line x1="-6" y1="-16" x2="8" y2="-16" stroke="url(#jHazard)" stroke-width="3.5"/>
        <line x1="-6" y1="16" x2="8" y2="16" stroke="url(#jHazard)" stroke-width="3.5"/>

        <!-- Twin hazard shoulder cannons -->
        <g transform="translate(${f(recoil)},0)">
          <!-- Top/left cannon -->
          <rect x="-12" y="-48" width="38" height="18" rx="4" fill="url(#jHazard)" stroke="#1b1306" stroke-width="2"/>
          <rect x="24" y="-45" width="26" height="12" rx="2" fill="#22272b" stroke="#0b0d0e" stroke-width="1.6"/>
          <rect x="46" y="-46" width="6" height="14" rx="1" fill="#464f56"/>
          <line x1="-4" y1="-48" x2="-10" y2="-30" stroke="#1e170d" stroke-width="3"/>
          <line x1="8" y1="-48" x2="2" y2="-30" stroke="#1e170d" stroke-width="3"/>

          <!-- Bottom/right cannon -->
          <rect x="-12" y="30" width="38" height="18" rx="4" fill="url(#jHazard)" stroke="#1b1306" stroke-width="2"/>
          <rect x="24" y="33" width="26" height="12" rx="2" fill="#22272b" stroke="#0b0d0e" stroke-width="1.6"/>
          <rect x="46" y="32" width="6" height="14" rx="1" fill="#464f56"/>
          <line x1="-4" y1="30" x2="-10" y2="48" stroke="#1e170d" stroke-width="3"/>
          <line x1="8" y1="30" x2="2" y2="48" stroke="#1e170d" stroke-width="3"/>

          ${idx === 3 ? `
          <ellipse cx="64" cy="-39" rx="18" ry="11" fill="url(#jFlash)"/>
          <polygon points="52,-42 74,-47 64,-39 76,-39 64,-39 74,-31 52,-36" fill="#fff5b8"/>
          <ellipse cx="64" cy="39" rx="18" ry="11" fill="url(#jFlash)"/>
          <polygon points="52,36 74,31 64,39 76,39 64,39 74,47 52,42" fill="#fff5b8"/>` : ''}
        </g>

        <!-- Armored dome head & visor slit -->
        <circle cx="8" cy="0" r="15.5" fill="url(#jArmor)" stroke="#0d1012" stroke-width="2.2"/>
        <rect x="14" y="-9.5" width="7" height="19" rx="2" fill="#18120c" stroke="#454e54" stroke-width="1.2"/>
        <rect x="16" y="-7.5" width="3.5" height="15" rx="1" fill="#ff9e1f"/>
        <circle cx="18" cy="0" r="12" fill="url(#jVisor)" opacity="0.62"/>
        <!-- Stenciled "09" mark hint -->
        <circle cx="-12" cy="0" r="4" fill="none" stroke="#ffaa1a" stroke-width="1.5" opacity="0.75"/>

        ${hurt ? `<circle cx="0" cy="0" r="48" fill="#ffdfdf" opacity="0.34"/>
                  <circle cx="0" cy="0" r="48" fill="none" stroke="#ff5e1a" stroke-width="4" opacity="0.55"/>` : ''}
      </g>`;
    }, defs);
    writeSvg('bosses/boss_juggernaut_sheet.svg', doc);
  }
}

// ---------------------------------------------------------------------------
// 4. WEAPON ICONS (120x48 side-view tactical silhouettes)
// ---------------------------------------------------------------------------
function generateWeapons() {
  const wDefs = `
  <linearGradient id="gunMetal" x1="0%" y1="0%" x2="0%" y2="100%">
    <stop offset="0%" stop-color="#69727a"/>
    <stop offset="45%" stop-color="#353b40"/>
    <stop offset="100%" stop-color="#171a1d"/>
  </linearGradient>
  <linearGradient id="gunWood" x1="0%" y1="0%" x2="0%" y2="100%">
    <stop offset="0%" stop-color="#7c5539"/>
    <stop offset="100%" stop-color="#3b2618"/>
  </linearGradient>
  <linearGradient id="gunOlive" x1="0%" y1="0%" x2="0%" y2="100%">
    <stop offset="0%" stop-color="#5d6850"/>
    <stop offset="100%" stop-color="#2b3124"/>
  </linearGradient>`;

  // Pistol
  writeSvg('weapons/weapon_pistol.svg', svgDoc(120, 48, `
    <g transform="translate(30,6)">
      <path d="M8,6 L56,6 L56,16 L32,16 L24,38 L10,36 L16,18 L8,18 Z" fill="url(#gunMetal)" stroke="#0d0f11" stroke-width="1.8"/>
      <rect x="12" y="8" width="40" height="4" rx="1" fill="#7c8791" opacity="0.55"/>
      <rect x="12" y="21" width="12" height="12" rx="1.5" transform="rotate(14 18 27)" fill="#1d2023"/>
      <path d="M32,16 L34,24 L26,24" fill="none" stroke="#181b1e" stroke-width="2"/>
      <rect x="56" y="8" width="6" height="4" fill="#202428"/>
      <line x1="16" y1="8" x2="16" y2="15" stroke="#15181b" stroke-width="1.3"/>
      <line x1="20" y1="8" x2="20" y2="15" stroke="#15181b" stroke-width="1.3"/>
      <line x1="24" y1="8" x2="24" y2="15" stroke="#15181b" stroke-width="1.3"/>
      <rect x="51" y="3.5" width="3" height="2.5" fill="#9effb8" opacity="0.85"/>
    </g>`, wDefs));

  // Shotgun
  writeSvg('weapons/weapon_shotgun.svg', svgDoc(120, 48, `
    <g transform="translate(4,10)">
      <path d="M2,12 L28,8 L34,16 L4,28 Z" fill="url(#gunWood)" stroke="#120c08" stroke-width="1.6"/>
      <rect x="28" y="6" width="38" height="11" rx="1.5" fill="url(#gunMetal)" stroke="#0d0f11" stroke-width="1.6"/>
      <rect x="66" y="6.5" width="44" height="5" rx="1" fill="#2c3136" stroke="#0d0f11" stroke-width="1.2"/>
      <rect x="66" y="12.5" width="38" height="4.5" rx="1" fill="#222629" stroke="#0d0f11" stroke-width="1.2"/>
      <rect x="68" y="11" width="22" height="8" rx="1.5" fill="url(#gunWood)" stroke="#120c08" stroke-width="1.4"/>
      <line x1="72" y1="12" x2="72" y2="18" stroke="#24160d" stroke-width="1.2"/>
      <line x1="77" y1="12" x2="77" y2="18" stroke="#24160d" stroke-width="1.2"/>
      <line x1="82" y1="12" x2="82" y2="18" stroke="#24160d" stroke-width="1.2"/>
      <rect x="38" y="8" width="14" height="3.5" fill="#8b949c" opacity="0.45"/>
      <path d="M36,17 L38,24 L30,24" fill="none" stroke="#181b1e" stroke-width="1.8"/>
    </g>`, wDefs));

  // Assault Rifle
  writeSvg('weapons/weapon_rifle.svg', svgDoc(120, 48, `
    <g transform="translate(4,6)">
      <path d="M2,11 L24,11 L24,22 L6,26 Z" fill="#222629" stroke="#0d0f11" stroke-width="1.5"/>
      <rect x="24" y="10" width="44" height="10" rx="1.5" fill="url(#gunMetal)" stroke="#0d0f11" stroke-width="1.6"/>
      <rect x="68" y="10.5" width="24" height="8" rx="1" fill="url(#gunOlive)" stroke="#0d0f11" stroke-width="1.4"/>
      <rect x="92" y="12.5" width="18" height="3.8" fill="#1e2226" stroke="#0b0d0f" stroke-width="1.1"/>
      <rect x="108" y="11.5" width="5" height="5.8" rx="0.8" fill="#3a4147"/>
      <!-- Curved magazine -->
      <path d="M52,20 L61,20 L65,36 L55,37 Z" fill="#252a2f" stroke="#0d0f11" stroke-width="1.5"/>
      <!-- Pistol grip -->
      <path d="M34,20 L42,20 L38,34 L30,33 Z" fill="#1f2326" stroke="#0d0f11" stroke-width="1.4"/>
      <!-- Top rail & optic -->
      <rect x="34" y="4" width="20" height="6" rx="1" fill="#2a3036" stroke="#0d0f11" stroke-width="1.3"/>
      <line x1="38" y1="7" x2="50" y2="7" stroke="#5ad2ff" stroke-width="1.5" opacity="0.75"/>
      <rect x="29" y="12" width="16" height="2" fill="#8b959e" opacity="0.5"/>
    </g>`, wDefs));

  // Sniper Rifle
  writeSvg('weapons/weapon_sniper.svg', svgDoc(120, 48, `
    <g transform="translate(2,8)">
      <path d="M2,13 L26,11 L26,22 L4,28 Z" fill="url(#gunOlive)" stroke="#0c0f0a" stroke-width="1.5"/>
      <rect x="26" y="11" width="38" height="9" rx="1.2" fill="url(#gunMetal)" stroke="#0d0f11" stroke-width="1.6"/>
      <rect x="64" y="12.5" width="46" height="3.8" fill="#262b30" stroke="#0b0d0f" stroke-width="1.1"/>
      <rect x="108" y="10.8" width="8" height="7" rx="1" fill="#3b4248" stroke="#0d0f11" stroke-width="1.1"/>
      <!-- Big scope -->
      <rect x="30" y="2" width="32" height="7" rx="2" fill="#222629" stroke="#0d0f11" stroke-width="1.4"/>
      <rect x="26" y="0.8" width="8" height="9.4" rx="1.5" fill="#2f353a" stroke="#0d0f11" stroke-width="1.2"/>
      <rect x="58" y="0.5" width="9" height="10" rx="1.5" fill="#2f353a" stroke="#0d0f11" stroke-width="1.2"/>
      <line x1="67" y1="2" x2="67" y2="9" stroke="#ff5252" stroke-width="1.6" opacity="0.8"/>
      <!-- Mag & grip -->
      <rect x="46" y="20" width="10" height="10" rx="1" fill="#222629" stroke="#0d0f11" stroke-width="1.3"/>
      <path d="M31,20 L38,20 L35,31 L28,30 Z" fill="#1e2226" stroke="#0d0f11" stroke-width="1.3"/>
      <!-- Folded bipod -->
      <line x1="74" y1="16.5" x2="96" y2="21.5" stroke="#2c3238" stroke-width="2.4" stroke-linecap="round"/>
    </g>`, wDefs));

  // Heavy Machine Gun
  writeSvg('weapons/weapon_hmg.svg', svgDoc(120, 48, `
    <g transform="translate(3,5)">
      <path d="M2,12 L22,12 L22,24 L4,28 Z" fill="#23272b" stroke="#0d0f11" stroke-width="1.6"/>
      <rect x="22" y="9" width="52" height="14" rx="2" fill="url(#gunMetal)" stroke="#0d0f11" stroke-width="1.8"/>
      <!-- Heavy ventilated barrel -->
      <rect x="74" y="10" width="28" height="8" rx="1.5" fill="#2a3036" stroke="#0d0f11" stroke-width="1.4"/>
      <circle cx="80" cy="14" r="1.4" fill="#101315"/>
      <circle cx="86" cy="14" r="1.4" fill="#101315"/>
      <circle cx="92" cy="14" r="1.4" fill="#101315"/>
      <circle cx="98" cy="14" r="1.4" fill="#101315"/>
      <rect x="102" y="11.5" width="12" height="5" fill="#1f2326" stroke="#0d0f11" stroke-width="1.1"/>
      <!-- Ammo drum box -->
      <rect x="44" y="23" width="22" height="15" rx="2" fill="url(#gunOlive)" stroke="#0d0f11" stroke-width="1.5"/>
      <rect x="48" y="26" width="14" height="3" fill="#ffbb24" opacity="0.72"/>
      <!-- Bullet belt -->
      <rect x="48" y="19" width="12" height="4" fill="#c9a13b" stroke="#181307" stroke-width="0.9"/>
      <!-- Top carry handle -->
      <path d="M36,9 L40,3 L58,3 L62,9" fill="none" stroke="#30363c" stroke-width="2.6" stroke-linejoin="round"/>
      <path d="M28,23 L35,23 L32,35 L25,34 Z" fill="#1d2124" stroke="#0d0f11" stroke-width="1.4"/>
    </g>`, wDefs));
}

// ---------------------------------------------------------------------------
// 5. PROJECTILES & EFFECTS
// ---------------------------------------------------------------------------
function generateProjectilesAndFx() {
  writeSvg('projectiles/proj_bullet.svg', svgDoc(24, 8, `
    <ellipse cx="11" cy="4" rx="10" ry="2.6" fill="url(#bGlow)"/>
    <path d="M1,3 L17,2.2 C21,2.2 23,3 23,4 C23,5 21,5.8 17,5.8 L1,5 Z" fill="#ffd466"/>
    <path d="M6,3.1 L19,3.1 C21,3.1 22,3.5 22,4 C22,4.5 21,4.9 19,4.9 L6,4.9 Z" fill="#fffbe0"/>`, `
    <linearGradient id="bGlow" x1="0%" y1="50%" x2="100%" y2="50%">
      <stop offset="0%" stop-color="#ff6a14" stop-opacity="0"/>
      <stop offset="65%" stop-color="#ffae2b" stop-opacity="0.75"/>
      <stop offset="100%" stop-color="#fff8d6" stop-opacity="1"/>
    </linearGradient>`));

  writeSvg('projectiles/proj_toxic.svg', svgDoc(24, 24, `
    <circle cx="12" cy="12" r="11" fill="url(#tGlow)"/>
    <circle cx="12" cy="12" r="6.5" fill="#7bff2e" stroke="#244d0a" stroke-width="1"/>
    <circle cx="10" cy="10" r="2.2" fill="#efffbd" opacity="0.92"/>
    <circle cx="15" cy="14" r="1.4" fill="#2d610c" opacity="0.65"/>`, `
    <radialGradient id="tGlow" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#caff66" stop-opacity="1"/>
      <stop offset="50%" stop-color="#5ce01b" stop-opacity="0.6"/>
      <stop offset="100%" stop-color="#226600" stop-opacity="0"/>
    </radialGradient>`));

  writeSvg('effects/fx_muzzle.svg', svgDoc(48, 48, `
    <circle cx="24" cy="24" r="22" fill="url(#mCore)"/>
    <polygon points="24,2 28,17 44,12 31,24 46,24 31,27 40,40 26,31 24,46 21,31 9,39 17,27 2,24 17,21 9,10 21,17" fill="#ffb830" opacity="0.95"/>
    <polygon points="24,10 27,21 38,24 27,27 24,38 21,27 10,24 21,21" fill="#fff7d1"/>
    <circle cx="24" cy="24" r="6" fill="#ffffff"/>`, `
    <radialGradient id="mCore" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#fff8d6" stop-opacity="1"/>
      <stop offset="40%" stop-color="#ffaa22" stop-opacity="0.72"/>
      <stop offset="78%" stop-color="#ff4814" stop-opacity="0.28"/>
      <stop offset="100%" stop-color="#ff1e00" stop-opacity="0"/>
    </radialGradient>`));

  const rand = mulberry32(4242);
  let drops = '';
  for (let i = 0; i < 14; i++) {
    const a = rand() * Math.PI * 2;
    const d = 10 + rand() * 19;
    const r = 1.6 + rand() * 4.5;
    drops += `<circle cx="${f(32 + Math.cos(a) * d)}" cy="${f(32 + Math.sin(a) * d)}" r="${f(r)}" fill="${i % 3 === 0 ? '#9c111c' : '#5e0810'}" opacity="${f(0.62 + rand() * 0.3)}"/>\n`;
  }
  writeSvg('effects/fx_blood.svg', svgDoc(64, 64, `
    <path d="M24,18 C32,12 44,16 46,27 C50,36 42,48 31,46 C20,48 13,38 17,28 C16,22 20,19 24,18 Z" fill="#52060c" opacity="0.9"/>
    <path d="M27,22 C33,18 40,21 41,29 C43,35 37,42 30,40 C23,41 19,35 22,28 Z" fill="#820c16" opacity="0.82"/>
    ${drops}`));
}

// ---------------------------------------------------------------------------
// 6. SEAMLESS 256x256 GROUND TILES
// ---------------------------------------------------------------------------
function wrapDraw(x, y, margin, drawFn) {
  let out = '';
  const oxs = [0];
  const oys = [0];
  if (x < margin) oxs.push(256);
  if (x > 256 - margin) oxs.push(-256);
  if (y < margin) oys.push(256);
  if (y > 256 - margin) oys.push(-256);
  for (const dx of oxs) {
    for (const dy of oys) {
      out += drawFn(f(x + dx), f(y + dy)) + '\n';
    }
  }
  return out;
}

function generateMaps() {
  // City asphalt
  {
    const rand = mulberry32(101);
    let grit = '';
    for (let i = 0; i < 160; i++) {
      const x = rand() * 256;
      const y = rand() * 256;
      const r = 0.7 + rand() * 2.1;
      const c = rand() > 0.5 ? '#2c3036' : '#111316';
      grit += wrapDraw(x, y, 4, (px, py) => `<circle cx="${px}" cy="${py}" r="${f(r)}" fill="${c}" opacity="${f(0.28 + rand() * 0.35)}"/>`);
    }
    writeSvg('maps/ground_city.svg', svgDoc(256, 256, `
      <rect width="256" height="256" fill="#1b1e22"/>
      <!-- Subtle asphalt stains -->
      <ellipse cx="64" cy="92" rx="48" ry="30" fill="#121417" opacity="0.52"/>
      <ellipse cx="196" cy="184" rx="52" ry="34" fill="#131519" opacity="0.45"/>
      <ellipse cx="144" cy="40" rx="34" ry="18" fill="#23272c" opacity="0.32"/>
      <!-- Cracks -->
      <path d="M24,18 L52,44 L48,68 L72,88" fill="none" stroke="#0d0f11" stroke-width="1.6" opacity="0.72"/>
      <path d="M52,44 L76,40" fill="none" stroke="#0d0f11" stroke-width="1.1" opacity="0.6"/>
      <path d="M180,118 L206,142 L198,174 L224,202" fill="none" stroke="#0d0f11" stroke-width="1.5" opacity="0.68"/>
      <path d="M110,210 L132,190 L146,204 L162,188" fill="none" stroke="#0d0f11" stroke-width="1.2" opacity="0.55"/>
      <!-- Faded dashed yellow road divider -->
      <rect x="122" y="16" width="10" height="44" rx="1" fill="#705d28" opacity="0.38"/>
      <rect x="122" y="144" width="10" height="44" rx="1" fill="#705d28" opacity="0.34"/>
      <rect x="124" y="24" width="4" height="12" fill="#1b1e22" opacity="0.45"/>
      <rect x="126" y="168" width="5" height="9" fill="#1b1e22" opacity="0.45"/>
      <!-- Subtle dried rust/blood smudge -->
      <ellipse cx="78" cy="166" rx="16" ry="10" fill="#3a1618" opacity="0.28"/>
      ${grit}`));
  }

  // Forest mossy soil
  {
    const rand = mulberry32(202);
    let details = '';
    for (let i = 0; i < 65; i++) {
      const x = rand() * 256;
      const y = rand() * 256;
      const r = 6 + rand() * 16;
      const c = rand() > 0.45 ? '#202b1c' : '#141b12';
      details += wrapDraw(x, y, 22, (px, py) => `<ellipse cx="${px}" cy="${py}" rx="${f(r)}" ry="${f(r * 0.72)}" fill="${c}" opacity="0.42"/>`);
    }
    for (let i = 0; i < 95; i++) {
      const x = rand() * 256;
      const y = rand() * 256;
      const a = rand() * 360;
      const l = 5 + rand() * 7;
      const c = rand() > 0.5 ? '#3b3324' : '#2f3d23';
      details += wrapDraw(x, y, 12, (px, py) => `<line x1="${px}" y1="${py}" x2="${f(px + Math.cos(a) * l)}" y2="${f(py + Math.sin(a) * l)}" stroke="${c}" stroke-width="1.2" opacity="0.58"/>`);
    }
    writeSvg('maps/ground_forest.svg', svgDoc(256, 256, `
      <rect width="256" height="256" fill="#1a2117"/>
      ${details}
      <!-- Subtle grass tufts -->
      <path d="M50,62 l-4,-8 m4,8 l0,-9 m0,9 l5,-7" stroke="#314226" stroke-width="1.3" opacity="0.65" fill="none"/>
      <path d="M188,128 l-4,-8 m4,8 l1,-10 m-1,10 l6,-6" stroke="#314226" stroke-width="1.3" opacity="0.65" fill="none"/>
      <path d="M112,210 l-5,-7 m5,7 l0,-9 m0,9 l4,-7" stroke="#2c3c22" stroke-width="1.3" opacity="0.6" fill="none"/>`));
  }

  // Military base concrete slabs
  {
    const rand = mulberry32(303);
    let grit = '';
    for (let i = 0; i < 120; i++) {
      const x = rand() * 256;
      const y = rand() * 256;
      const r = 0.8 + rand() * 1.9;
      const c = rand() > 0.5 ? '#393e40' : '#191c1d';
      grit += wrapDraw(x, y, 4, (px, py) => `<circle cx="${px}" cy="${py}" r="${f(r)}" fill="${c}" opacity="0.32"/>`);
    }
    writeSvg('maps/ground_military.svg', svgDoc(256, 256, `
      <rect width="256" height="256" fill="#25292b"/>
      <!-- Concrete slab variations -->
      <rect x="0" y="0" width="128" height="128" fill="#282c2f"/>
      <rect x="128" y="128" width="128" height="128" fill="#262a2d"/>
      <rect x="128" y="0" width="128" height="128" fill="#23272a"/>
      <rect x="0" y="128" width="128" height="128" fill="#24282b"/>
      <!-- Expansion joints -->
      <line x1="0" y1="0" x2="256" y2="0" stroke="#111314" stroke-width="2.5"/>
      <line x1="0" y1="128" x2="256" y2="128" stroke="#111314" stroke-width="2.5"/>
      <line x1="0" y1="0" x2="0" y2="256" stroke="#111314" stroke-width="2.5"/>
      <line x1="128" y1="0" x2="128" y2="256" stroke="#111314" stroke-width="2.5"/>
      <!-- Faint oil stain -->
      <ellipse cx="182" cy="64" rx="28" ry="18" fill="#151718" opacity="0.42"/>
      <!-- Corner hazard stencil hint -->
      <path d="M12,12 L34,12 L34,18 L12,18 Z" fill="#82651f" opacity="0.35"/>
      <path d="M12,12 L18,12 L18,34 L12,34 Z" fill="#82651f" opacity="0.35"/>
      <path d="M140,244 L166,244 L166,238 L140,238 Z" fill="#82651f" opacity="0.28"/>
      <!-- Slab rivets / drain dots -->
      <circle cx="118" cy="118" r="2" fill="#141718"/>
      <circle cx="138" cy="118" r="2" fill="#141718"/>
      <circle cx="118" cy="138" r="2" fill="#141718"/>
      <circle cx="138" cy="138" r="2" fill="#141718"/>
      ${grit}`));
  }
}

// ---------------------------------------------------------------------------
// 7. MAP PROPS / OBSTACLES
// ---------------------------------------------------------------------------
function generateProps() {
  // Wrecked sedan (148x78)
  writeSvg('environments/prop_car.svg', svgDoc(148, 78, `
    <ellipse cx="74" cy="42" rx="68" ry="30" fill="#000" opacity="0.48"/>
    <g transform="translate(8,8)">
      <!-- Body shell -->
      <rect x="0" y="6" width="130" height="50" rx="14" fill="url(#carBody)" stroke="#141618" stroke-width="2.2"/>
      <!-- Hood creases & rust -->
      <rect x="92" y="10" width="32" height="42" rx="8" fill="#4b3228" opacity="0.48"/>
      <line x1="94" y1="18" x2="120" y2="18" stroke="#1f2225" stroke-width="1.4"/>
      <line x1="94" y1="44" x2="120" y2="44" stroke="#1f2225" stroke-width="1.4"/>
      <!-- Shattered windshield & rear window -->
      <polygon points="72,11 92,13 92,49 72,51" fill="#1a2429" stroke="#0d1214" stroke-width="1.5"/>
      <path d="M78,16 L86,28 L76,38" fill="none" stroke="#6c8791" stroke-width="1" opacity="0.5"/>
      <polygon points="22,12 38,13 38,49 22,50" fill="#182024" stroke="#0d1214" stroke-width="1.5"/>
      <!-- Roof -->
      <rect x="38" y="12" width="34" height="38" rx="4" fill="#3a4347" stroke="#181b1d" stroke-width="1.6"/>
      <!-- Rust patch on roof -->
      <ellipse cx="52" cy="24" rx="10" ry="6" fill="#593524" opacity="0.55"/>
      <!-- Headlights & taillights -->
      <rect x="126" y="12" width="4" height="10" rx="1" fill="#a89f74" opacity="0.6"/>
      <rect x="126" y="40" width="4" height="10" rx="1" fill="#a89f74" opacity="0.6"/>
      <rect x="0" y="12" width="3.5" height="9" rx="1" fill="#701c1c"/>
      <rect x="0" y="41" width="3.5" height="9" rx="1" fill="#701c1c"/>
    </g>`, `
    <linearGradient id="carBody" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#4e585e"/>
      <stop offset="50%" stop-color="#31383c"/>
      <stop offset="100%" stop-color="#1e2326"/>
    </linearGradient>`));

  // Concrete jersey barrier (112x38)
  writeSvg('environments/prop_barricade.svg', svgDoc(112, 38, `
    <rect x="4" y="9" width="104" height="24" rx="4" fill="#000" opacity="0.45"/>
    <rect x="4" y="5" width="104" height="24" rx="3" fill="#595d5e" stroke="#1d1f20" stroke-width="2"/>
    <rect x="8" y="9" width="96" height="16" rx="2" fill="#464a4c"/>
    <rect x="10" y="12" width="92" height="10" fill="#686d6e"/>
    <!-- Hazard stripes -->
    <polygon points="18,12 28,12 22,22 12,22" fill="#b88418"/>
    <polygon points="38,12 48,12 42,22 32,22" fill="#b88418"/>
    <polygon points="58,12 68,12 62,22 52,22" fill="#b88418"/>
    <polygon points="78,12 88,12 82,22 72,22" fill="#b88418"/>
    <!-- Chips / cracks -->
    <path d="M52,6 L56,12 L50,15" fill="none" stroke="#222526" stroke-width="1.3"/>
    <path d="M90,22 L95,28" fill="none" stroke="#222526" stroke-width="1.3"/>`));

  // Ruined building roof/wall block (180x140)
  writeSvg('environments/prop_building.svg', svgDoc(180, 140, `
    <rect x="8" y="10" width="166" height="124" rx="4" fill="#000" opacity="0.52"/>
    <rect x="4" y="4" width="168" height="124" rx="3" fill="#2c2f30" stroke="#141617" stroke-width="3"/>
    <rect x="14" y="14" width="148" height="104" fill="#212426" stroke="#3c4042" stroke-width="2"/>
    <!-- Roof tar strips -->
    <line x1="14" y1="48" x2="162" y2="48" stroke="#17191a" stroke-width="2"/>
    <line x1="14" y1="84" x2="162" y2="84" stroke="#17191a" stroke-width="2"/>
    <!-- AC unit / skylight vent -->
    <rect x="28" y="24" width="38" height="28" rx="2" fill="#3a3f42" stroke="#181b1c" stroke-width="1.8"/>
    <circle cx="47" cy="38" r="9" fill="#1e2123" stroke="#52585c" stroke-width="1.2"/>
    <line x1="40" y1="38" x2="54" y2="38" stroke="#454a4d" stroke-width="2"/>
    <line x1="47" y1="31" x2="47" y2="45" stroke="#454a4d" stroke-width="2"/>
    <!-- Ruined corner rubble -->
    <polygon points="118,86 162,74 162,118 106,118" fill="#16181a"/>
    <rect x="122" y="92" width="14" height="10" transform="rotate(14 129 97)" fill="#454745"/>
    <rect x="138" y="88" width="12" height="12" transform="rotate(-18 144 94)" fill="#3b3d3b"/>
    <circle cx="116" cy="108" r="6" fill="#383a38"/>
    <!-- Top rim highlight -->
    <line x1="5" y1="5" x2="171" y2="5" stroke="#5c6266" stroke-width="1.5" opacity="0.5"/>`));

  // Top-down dark pine canopy (128x128)
  writeSvg('environments/prop_tree.svg', svgDoc(128, 128, `
    <circle cx="66" cy="68" r="52" fill="#000" opacity="0.45"/>
    <circle cx="64" cy="64" r="10" fill="#2e241b"/>
    <polygon points="64,6 76,30 102,22 92,48 120,60 94,74 106,102 78,94 66,122 52,96 24,106 34,78 8,66 34,52 24,24 50,32"
             fill="#182616" stroke="#0c140b" stroke-width="2"/>
    <polygon points="64,16 74,36 96,30 86,52 108,62 86,74 96,96 74,88 64,110 54,88 32,96 42,74 20,62 42,52 32,30 54,36"
             fill="#22361f" stroke="#101a0f" stroke-width="1.5"/>
    <polygon points="64,28 72,44 88,40 80,58 96,64 80,72 86,88 70,82 64,96 58,82 42,88 48,72 32,64 48,58 40,40 56,44"
             fill="#2d4729"/>
    <circle cx="64" cy="63" r="12" fill="#3a5934" opacity="0.8"/>
    <circle cx="61" cy="59" r="5" fill="#4f7546" opacity="0.6"/>`));

  // Mossy boulder (88x72)
  writeSvg('environments/prop_rock.svg', svgDoc(88, 72, `
    <ellipse cx="45" cy="40" rx="38" ry="27" fill="#000" opacity="0.46"/>
    <polygon points="12,38 22,14 48,8 72,18 80,40 68,60 36,64 14,54" fill="#3d423e" stroke="#1a1d1b" stroke-width="2.2"/>
    <polygon points="22,14 48,8 62,28 38,38 18,32" fill="#545b55"/>
    <polygon points="48,8 72,18 68,38 56,30" fill="#484e49"/>
    <!-- Moss patches -->
    <ellipse cx="28" cy="24" rx="12" ry="7" transform="rotate(-18 28 24)" fill="#2e4226" opacity="0.72"/>
    <ellipse cx="56" cy="50" rx="10" ry="5" transform="rotate(12 56 50)" fill="#2b3d23" opacity="0.65"/>
    <line x1="38" y1="38" x2="62" y2="28" stroke="#222623" stroke-width="1.5"/>`));

  // Rusty military shipping container (164x72)
  {
    let ribs = '';
    for (let x = 14; x < 150; x += 12) {
      ribs += `<rect x="${x}" y="8" width="5" height="48" fill="#000" opacity="0.22"/>
               <rect x="${x + 5}" y="8" width="2" height="48" fill="#fff" opacity="0.06"/>\n`;
    }
    writeSvg('environments/prop_container.svg', svgDoc(164, 72, `
      <rect x="6" y="10" width="154" height="58" rx="3" fill="#000" opacity="0.5"/>
      <rect x="4" y="4" width="156" height="56" rx="2" fill="url(#contGrad)" stroke="#171915" stroke-width="2.4"/>
      ${ribs}
      <!-- Rust patches -->
      <ellipse cx="48" cy="22" rx="18" ry="10" fill="#5c2f1b" opacity="0.55"/>
      <ellipse cx="122" cy="44" rx="22" ry="11" fill="#542817" opacity="0.52"/>
      <!-- Stencil bars -->
      <rect x="16" y="16" width="22" height="4" fill="#d8a832" opacity="0.55"/>
      <rect x="16" y="23" width="14" height="3" fill="#d8a832" opacity="0.4"/>
      <!-- Corner castings -->
      <rect x="4" y="4" width="8" height="8" fill="#2a2d28" stroke="#111" stroke-width="1"/>
      <rect x="152" y="4" width="8" height="8" fill="#2a2d28" stroke="#111" stroke-width="1"/>
      <rect x="4" y="52" width="8" height="8" fill="#2a2d28" stroke="#111" stroke-width="1"/>
      <rect x="152" y="52" width="8" height="8" fill="#2a2d28" stroke="#111" stroke-width="1"/>`, `
      <linearGradient id="contGrad" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="#4e5941"/>
        <stop offset="50%" stop-color="#3a4230"/>
        <stop offset="100%" stop-color="#252b1f"/>
      </linearGradient>`));
  }

  // Sandbag wall (104x40)
  writeSvg('environments/prop_sandbag.svg', svgDoc(104, 40, `
    <ellipse cx="52" cy="24" rx="48" ry="13" fill="#000" opacity="0.45"/>
    <g stroke="#29241b" stroke-width="1.6">
      <rect x="6" y="14" width="28" height="14" rx="6" fill="#6b5e46"/>
      <rect x="30" y="16" width="28" height="14" rx="6" fill="#62553f"/>
      <rect x="54" y="14" width="28" height="14" rx="6" fill="#6b5e46"/>
      <rect x="74" y="15" width="24" height="13" rx="6" fill="#5c503b"/>
      <rect x="14" y="6" width="28" height="14" rx="6" fill="#7c6e53"/>
      <rect x="38" y="8" width="28" height="14" rx="6" fill="#73654b"/>
      <rect x="62" y="6" width="28" height="14" rx="6" fill="#7c6e53"/>
    </g>
    <line x1="20" y1="10" x2="36" y2="10" stroke="#a69574" stroke-width="1.2" opacity="0.5"/>
    <line x1="68" y1="10" x2="84" y2="10" stroke="#a69574" stroke-width="1.2" opacity="0.5"/>`));

  // Concrete bunker block (190x120)
  writeSvg('environments/prop_bunker.svg', svgDoc(190, 120, `
    <polygon points="10,16 184,16 186,112 10,112" fill="#000" opacity="0.54"/>
    <polygon points="12,10 174,10 184,22 184,96 174,108 12,108 4,96 4,22" fill="#3a3f42" stroke="#15181a" stroke-width="2.8"/>
    <rect x="18" y="22" width="152" height="72" rx="4" fill="#2b2f32" stroke="#4f5659" stroke-width="2"/>
    <!-- Firing slit dark recesses -->
    <rect x="34" y="96" width="44" height="7" rx="1" fill="#0d0f11"/>
    <rect x="112" y="96" width="44" height="7" rx="1" fill="#0d0f11"/>
    <!-- Hatch & stencil -->
    <circle cx="94" cy="58" r="20" fill="#202426" stroke="#535a5e" stroke-width="2.5"/>
    <circle cx="94" cy="58" r="14" fill="#2d3235" stroke="#141718" stroke-width="1.5"/>
    <line x1="84" y1="58" x2="104" y2="58" stroke="#6c7478" stroke-width="2.4"/>
    <line x1="94" y1="48" x2="94" y2="68" stroke="#6c7478" stroke-width="2.4"/>
    <rect x="28" y="30" width="24" height="6" fill="#a87c1e" opacity="0.55"/>
    <rect x="136" y="30" width="24" height="6" fill="#a87c1e" opacity="0.55"/>`));
}

// ---------------------------------------------------------------------------
// 8. PICKUPS (48x48)
// ---------------------------------------------------------------------------
function generatePickups() {
  const baseGlow = (id, c) => `
    <radialGradient id="${id}" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="${c}" stop-opacity="0.58"/>
      <stop offset="65%" stop-color="${c}" stop-opacity="0.16"/>
      <stop offset="100%" stop-color="${c}" stop-opacity="0"/>
    </radialGradient>`;

  writeSvg('pickups/pickup_health.svg', svgDoc(48, 48, `
    <circle cx="24" cy="24" r="22" fill="url(#hG)"/>
    <rect x="9" y="12" width="30" height="25" rx="4" fill="#1e2226" stroke="#ff4a5e" stroke-width="2"/>
    <rect x="18" y="8" width="12" height="5" rx="1.5" fill="#464d54" stroke="#121417" stroke-width="1.2"/>
    <rect x="21" y="16" width="6" height="17" rx="1" fill="#ff384f"/>
    <rect x="15.5" y="21.5" width="17" height="6" rx="1" fill="#ff384f"/>`, baseGlow('hG', '#ff384f')));

  writeSvg('pickups/pickup_ammo.svg', svgDoc(48, 48, `
    <circle cx="24" cy="24" r="22" fill="url(#aG)"/>
    <rect x="8" y="14" width="32" height="22" rx="3" fill="#3a452e" stroke="#f0be3c" stroke-width="1.8"/>
    <rect x="8" y="14" width="32" height="6" rx="2" fill="#4f5f3f"/>
    <g fill="#f5c94c" stroke="#4f3b0d" stroke-width="0.7">
      <rect x="14" y="22" width="4" height="10" rx="1.5"/>
      <rect x="22" y="22" width="4" height="10" rx="1.5"/>
      <rect x="30" y="22" width="4" height="10" rx="1.5"/>
    </g>`, baseGlow('aG', '#f5c94c')));

  writeSvg('pickups/pickup_damage.svg', svgDoc(48, 48, `
    <circle cx="24" cy="24" r="22" fill="url(#dG)"/>
    <polygon points="24,6 40,24 24,42 8,24" fill="#2a1611" stroke="#ff7a24" stroke-width="2"/>
    <path d="M24,12 L31,24 L25,24 L27,36 L17,22 L23,22 Z" fill="#ffaa2e"/>`, baseGlow('dG', '#ff6f1a')));

  writeSvg('pickups/pickup_speed.svg', svgDoc(48, 48, `
    <circle cx="24" cy="24" r="22" fill="url(#sG)"/>
    <circle cx="24" cy="24" r="16" fill="#112229" stroke="#3be0ff" stroke-width="2"/>
    <polyline points="14,30 22,24 14,18" fill="none" stroke="#66ebff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
    <polyline points="24,30 32,24 24,18" fill="none" stroke="#b8f6ff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`, baseGlow('sG', '#38dcff')));

  writeSvg('pickups/pickup_shield.svg', svgDoc(48, 48, `
    <circle cx="24" cy="24" r="22" fill="url(#shG)"/>
    <path d="M24,7 L39,13 L37,27 C36,34 30,39 24,42 C18,39 12,34 11,27 L9,13 Z" fill="#142336" stroke="#5caaff" stroke-width="2.2"/>
    <path d="M24,12 L34,16 L32,26 C31,31 28,35 24,37 C20,35 17,31 16,26 L14,16 Z" fill="#2d6cb8" opacity="0.6"/>
    <rect x="22" y="18" width="4" height="12" rx="1" fill="#cce6ff"/>
    <rect x="18" y="22" width="12" height="4" rx="1" fill="#cce6ff"/>`, baseGlow('shG', '#4fa3ff')));

  writeSvg('pickups/pickup_coin.svg', svgDoc(48, 48, `
    <circle cx="24" cy="24" r="21" fill="url(#cG)"/>
    <circle cx="24" cy="24" r="14" fill="#d9a01f" stroke="#5c3e05" stroke-width="2"/>
    <circle cx="24" cy="24" r="10.5" fill="none" stroke="#ffe485" stroke-width="1.4"/>
    <path d="M24,16 L26.5,21.5 L32.5,22 L28,26 L29.5,32 L24,28.8 L18.5,32 L20,26 L15.5,22 L21.5,21.5 Z" fill="#fff0ad"/>`, baseGlow('cG', '#ffd242')));
}

// ---------------------------------------------------------------------------
// 9. UI ICONS (48x48 + 64x64 favicon.svg)
// ---------------------------------------------------------------------------
function icon(name, inner, color = '#e6e8ea') {
  writeSvg(`ui/${name}.svg`, svgDoc(48, 48, `<g fill="none" stroke="${color}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">\n${inner}\n</g>`));
}

function generateUI() {
  // Favicon 64x64: dark red/black crosshair skull emblem
  writeSvg('ui/favicon.svg', svgDoc(64, 64, `
    <rect width="64" height="64" rx="14" fill="#0d0e11"/>
    <circle cx="32" cy="32" r="26" fill="url(#favG)" stroke="#a31621" stroke-width="2.5"/>
    <line x1="32" y1="2" x2="32" y2="14" stroke="#ff2e3d" stroke-width="3"/>
    <line x1="32" y1="50" x2="32" y2="62" stroke="#ff2e3d" stroke-width="3"/>
    <line x1="2" y1="32" x2="14" y2="32" stroke="#ff2e3d" stroke-width="3"/>
    <line x1="50" y1="32" x2="62" y2="32" stroke="#ff2e3d" stroke-width="3"/>
    <path d="M19,29 C19,19 25,14 32,14 C39,14 45,19 45,29 C45,35 42,39 39,41 L39,47 L25,47 L25,41 C22,39 19,35 19,29 Z" fill="#e6e2dd"/>
    <ellipse cx="26" cy="29" rx="4.2" ry="4.8" fill="#170608"/>
    <ellipse cx="38" cy="29" rx="4.2" ry="4.8" fill="#170608"/>
    <circle cx="26" cy="29" r="1.8" fill="#ff2e3d"/>
    <circle cx="38" cy="29" r="1.8" fill="#ff2e3d"/>
    <polygon points="32,34 29,39 35,39" fill="#170608"/>
    <line x1="29" y1="42" x2="29" y2="47" stroke="#170608" stroke-width="1.8"/>
    <line x1="32" y1="42" x2="32" y2="47" stroke="#170608" stroke-width="1.8"/>
    <line x1="35" y1="42" x2="35" y2="47" stroke="#170608" stroke-width="1.8"/>`, `
    <radialGradient id="favG" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#4d0a10"/>
      <stop offset="100%" stop-color="#140608"/>
    </radialGradient>`));

  icon('icon_play', `<polygon points="15,10 39,24 15,38" fill="#e6e8ea"/>`);
  icon('icon_pause', `<rect x="13" y="10" width="8" height="28" rx="2" fill="#e6e8ea"/><rect x="27" y="10" width="8" height="28" rx="2" fill="#e6e8ea"/>`);
  icon('icon_sound_on', `<polygon points="10,18 18,18 28,10 28,38 18,30 10,30" fill="#e6e8ea"/><path d="M33,17 A10,10 0 0,1 33,31"/><path d="M38,12 A17,17 0 0,1 38,36"/>`);
  icon('icon_sound_off', `<polygon points="10,18 18,18 28,10 28,38 18,30 10,30" fill="#e6e8ea"/><line x1="34" y1="18" x2="43" y2="30" stroke="#ff4a5e"/><line x1="43" y1="18" x2="34" y2="30" stroke="#ff4a5e"/>`);
  icon('icon_settings', `<circle cx="24" cy="24" r="7"/><path d="M24,6 L27,11 L33,9 L34,15 L40,17 L37,23 L41,28 L35,31 L35,37 L29,37 L25,42 L20,37 L14,38 L13,32 L7,29 L10,23 L7,17 L13,15 L15,9 L21,11 Z"/>`);
  icon('icon_trophy', `<path d="M14,10 H34 V20 C34,27 29,31 24,31 C19,31 14,27 14,20 Z" fill="#f5c94c" stroke="#f5c94c"/><path d="M14,14 H8 C8,22 11,24 14,24"/><path d="M34,14 H40 C40,22 37,24 34,24"/><line x1="24" y1="31" x2="24" y2="38" stroke="#f5c94c"/><line x1="16" y1="38" x2="32" y2="38" stroke="#f5c94c"/>`, '#f5c94c');
  icon('icon_skull', `<path d="M11,22 C11,13 17,8 24,8 C31,8 37,13 37,22 C37,28 34,32 31,34 V40 H17 V34 C14,32 11,28 11,22 Z" fill="#e6e8ea" stroke="#e6e8ea"/><circle cx="19" cy="23" r="3" fill="#151719" stroke="none"/><circle cx="29" cy="23" r="3" fill="#151719" stroke="none"/><line x1="21" y1="35" x2="21" y2="40" stroke="#151719" stroke-width="2"/><line x1="24" y1="35" x2="24" y2="40" stroke="#151719" stroke-width="2"/><line x1="27" y1="35" x2="27" y2="40" stroke="#151719" stroke-width="2"/>`);
  icon('icon_wave', `<path d="M6,26 Q13,12 20,26 T34,26 T42,20"/><path d="M6,34 Q13,20 20,34 T34,34 T42,28" opacity="0.6"/>`, '#ff5260');
  icon('icon_boss', `<polygon points="8,36 10,16 19,24 24,10 29,24 38,16 40,36" fill="#ff384f" stroke="#ff384f"/><line x1="8" y1="41" x2="40" y2="41" stroke="#ffaa2e"/>`, '#ff384f');
  icon('icon_gun', `<path d="M6,22 H34 V17 H38 V22 H42 V26 H34 V29 H22 L19,37 H12 L15,28 H6 Z" fill="#e6e8ea" stroke="#e6e8ea"/>`);
  icon('icon_shop', `<path d="M9,14 H39 L36,38 H12 Z"/><path d="M17,14 V10 A7,7 0 0,1 31,10 V14"/>`, '#f5c94c');
  icon('icon_campaign', `<polygon points="8,12 18,8 30,13 40,9 40,36 30,40 18,35 8,39"/><line x1="18" y1="8" x2="18" y2="35"/><line x1="30" y1="13" x2="30" y2="40"/>`);
  icon('icon_home', `<polyline points="8,23 24,9 40,23"/><path d="M12,21 V39 H36 V21"/><rect x="20" y="28" width="8" height="11"/>`);
  icon('icon_restart', `<path d="M37,24 A13,13 0 1,1 32,13"/><polyline points="32,7 33,15 25,15"/>`);
  icon('icon_arrow_left', `<line x1="38" y1="24" x2="10" y2="24"/><polyline points="20,14 10,24 20,34"/>`);
  icon('icon_lock', `<rect x="11" y="22" width="26" height="18" rx="3" fill="#e6e8ea" stroke="#e6e8ea"/><path d="M16,22 V16 A8,8 0 0,1 32,16 V22"/><circle cx="24" cy="31" r="2.5" fill="#151719" stroke="none"/>`);
  icon('icon_check', `<polyline points="10,25 20,35 39,14"/>`, '#57e389');
  icon('icon_reload', `<path d="M12,22 A12,12 0 0,1 34,15"/><polyline points="35,9 35,17 27,17"/><path d="M36,26 A12,12 0 0,1 14,33"/><polyline points="13,39 13,31 21,31"/>`);
}

function main() {
  generatePlayer();
  generateZombies();
  generateBosses();
  generateWeapons();
  generateProjectilesAndFx();
  generateMaps();
  generateProps();
  generatePickups();
  generateUI();
  console.log('Generated all SVG assets in public/assets/');
}

main();
