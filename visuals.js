const paths = {
  target:'<circle cx="11" cy="13" r="9"/><circle cx="11" cy="13" r="5"/><path d="m11 13 8-8m-2 2V3l3-2v4h3l-3 3z"/>',
  home:'<path d="m2 11 10-8 10 8M5 10v11h5v-6h4v6h5V10"/>',
  car:'<path d="m4 10 2-5h12l2 5M4 17v3m16-3v3M3 17h18v-4l-2-3H5l-2 3zM6 14h2m8 0h2"/>',
  study:'<path d="m1 8 11-5 11 5-11 5zM5 10v6c4 4 10 4 14 0v-6m3-1v7"/>',
  plane:'<path d="M22 3c-1-1-2-1-3 0l-6 6-8-3-2 2 7 5-4 4-3-1-2 2 5 2 2 3 2-2-1-3 4-4 5 7 2-2-3-8 5-5c1-1 1-2 0-3z"/>',
  cart:'<path d="M2 3h3l3 12h12l2-9H6"/><circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/>',
  file:'<path d="M5 2h9l5 5v15H5zM14 2v6h5M8 12h8m-8 4h8"/>',
  heart:'<path d="M12 21 3 12C-3 5 7 0 12 7c5-7 15-2 9 5z"/>',
  coins:'<ellipse cx="10" cy="5" rx="7" ry="3"/><path d="M3 5v12c0 4 14 4 14 0V5M3 9c0 4 14 4 14 0M3 13c0 4 14 4 14 0M20 11c2 1 2 2 2 3v5c0 2-3 3-6 3"/>',
  user:'<circle cx="12" cy="7" r="4"/><path d="M4 22v-2a8 7 0 0 1 16 0v2"/>',
  calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 2v6m10-6v6M3 11h18m-12 5h6m-3-2v4"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
  list:'<path d="M7 5h14M7 12h14M7 19h14M2 5h1m-1 7h1m-1 7h1"/>',
  bell:'<path d="M5 10a7 7 0 0 1 14 0v5l2 3H3l2-3zm4 11a3 3 0 0 0 6 0"/>',
  settings:'<path d="m10 2-1 3-2 1-3-1-2 4 2 2v2l-2 2 2 4 3-1 2 1 1 3h4l1-3 2-1 3 1 2-4-2-2v-2l2-2-2-4-3 1-2-1-1-3z"/><circle cx="12" cy="12" r="3"/>',
  trend:'<path d="M2 21h20M4 17v-5m5 5v-7m5 7V7m5 10V4M2 10l6-5 4 2 8-5m-5 0h5v5"/>',
  left:'<path d="m14 5-7 7 7 7"/>', right:'<path d="m9 5 7 7-7 7"/>',
  back:'<path d="m10 5-7 7 7 7M3 12h18"/>', plus:'<path d="M12 4v16M4 12h16"/>',
  check:'<path d="m4 12 5 5L20 6"/>', lock:'<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  hourglass:'<path d="M6 2h12M6 22h12M7 2c0 6 10 6 10 10S7 16 7 22M17 2c0 6-10 6-10 10s10 4 10 10"/>', ring:'<circle cx="12" cy="12" r="8"/>', half:'<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor"/>', cross:'<path d="m6 6 12 12M18 6 6 18"/>', filter:'<path d="M3 6h18M3 12h18M3 18h18M8 3v6m8 0v6m-6 0v6"/>'
};
export function icon(name) {
  return '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(Object.hasOwn(paths,name) ? paths[name] : paths.target)+'</svg>';
}
export const avatar = `<svg class="portrait" viewBox="0 0 120 110" aria-hidden="true">
  <defs><linearGradient id="shirt" x2=".8" y2="1" gradientUnits="objectBoundingBox"><stop stop-color="#21d6ff"/><stop offset="1" stop-color="#004279"/></linearGradient>
  <linearGradient id="skin" x2=".8" y2="1" gradientUnits="objectBoundingBox"><stop stop-color="#ffda9d"/><stop offset="1" stop-color="#e4854c"/></linearGradient>
  <linearGradient id="cap" x2="1" y2="1" gradientUnits="objectBoundingBox"><stop stop-color="#3c414d"/><stop offset=".7" stop-color="#090f16"/></linearGradient></defs>
  <path d="M14 108Q14 85 44 79h30q28 7 32 29" fill="url(#shirt)" stroke="#61d8ff" stroke-width="1.5"/>
  <path d="M46 71v13q9 14 22 4l6-9V67" fill="url(#skin)"/>
  <path d="M31 42q-6 22 8 29l8 15q16 11 30-1 12-9 12-37L68 31z" fill="url(#skin)"/>
  <path d="M45 71q10 9 20 1 9-6 16 0l5-10q-1 23-13 28-16 8-25-3z" fill="#181616"/>
  <path d="M64 74q8-4 13 1" stroke="#ffb478" stroke-width="3" stroke-linecap="round"/>
  <path d="M26 44q-2-18 12-29l8-8q6-5 15 1 28-2 36 30l-22 8-31 1-5 15q-10-4-13-18z" fill="url(#cap)" stroke="#9cabb6" stroke-width="1.6"/>
  <path d="M42 46q28-22 53-9 20 16 6 17L76 43z" fill="#11141a" stroke="#8b929b" stroke-width="1.4"/>
</svg>`;
