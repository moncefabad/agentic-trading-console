// Inline SVG icons for the agents, navigation and brand mark. Added by Moncef Abad, 2026.
// All icons use currentColor and are decorative (aria-hidden); the text next to them carries the meaning.

const wrap = (body, cls = "agent-ico", size = 20) =>
  `<svg class="${cls}" viewBox="0 0 20 20" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${body}</svg>`;

const BODY = {
  alphabot: '<path d="M2.5 14.5 L7 9 L10.5 12 L17.5 4.5"/><path d="M2.5 7.5 L7 10.5 L10.5 7 L17.5 13.5"/>',
  riskguard: '<path d="M10 2.5 L16 5 V10 C16 13.4 13.6 15.9 10 17.5 C6.4 15.9 4 13.4 4 10 V5 Z"/><path d="M7.2 10 L9.3 12 L13 8"/>',
  simulator: '<rect x="3" y="3" width="6" height="6" rx="1.5"/><rect x="11" y="3" width="6" height="6" rx="1.5"/><rect x="3" y="11" width="6" height="6" rx="1.5"/><path d="M11 14 H17 M14 11 V17"/>',
  overview: '<rect x="3" y="3" width="6" height="8" rx="1.5"/><rect x="11" y="3" width="6" height="5" rx="1.5"/><rect x="3" y="13" width="6" height="4" rx="1.5"/><rect x="11" y="10" width="6" height="7" rx="1.5"/>',
  chart: '<path d="M3 3 V17 H17"/><path d="M6.5 13 L10 8.5 L12.5 11 L17 5.5"/>',
  decisions: '<path d="M7 5 H17 M7 10 H17 M7 15 H17"/><circle cx="3.75" cy="5" r="0.6" fill="currentColor"/><circle cx="3.75" cy="10" r="0.6" fill="currentColor"/><circle cx="3.75" cy="15" r="0.6" fill="currentColor"/>',
  setup: '<path d="M3 6 H8 M12 6 H17 M3 14 H5 M9 14 H17"/><circle cx="10" cy="6" r="2"/><circle cx="7" cy="14" r="2"/>',
  arrow: '<path d="M7 4 L13 10 L7 16"/>',
  back: '<path d="M12.5 4.5 L7 10 L12.5 15.5"/>',
  prev: '<path d="M12.5 4.5 L7 10 L12.5 15.5"/>',
  next: '<path d="M7.5 4.5 L13 10 L7.5 15.5"/>',
  check: '<path d="M4.5 10.5 L8.5 14.5 L15.5 6"/>',
};

export const icon = (name, cls = "agent-ico", size = 20) => wrap(BODY[name] || "", cls, size);

export const BRAND_MARK =
  '<svg class="brand-mark" viewBox="0 0 28 28" aria-hidden="true" focusable="false"><rect x="1" y="1" width="26" height="26" rx="8" fill="currentColor"/><g stroke="var(--bg-surface)" stroke-width="1.6" stroke-linecap="round"><path d="M8.5 18.5 L14 9.5 L19.5 18.5"/></g><circle cx="8.5" cy="18.5" r="2.4" fill="var(--bg-surface)"/><circle cx="14" cy="9.5" r="2.4" fill="var(--bg-surface)"/><circle cx="19.5" cy="18.5" r="2.4" fill="var(--bg-surface)"/></svg>';

export const AGENT_NAME = { alphabot: "AlphaBot", riskguard: "RiskGuard", simulator: "Simulator" };
