// mount.mjs — Ask Gabe sign-in gate for the SWEATSHOP twin (Gabe's LIVE Printers and Practice Cozy Twin).
// Shown ONLY to a signed-in visitor (same Cloudflare Access sign-in as the live camera).
// Identical Option A panel + bottom "Gabe" tab in both editions (Anthony, 18 & 20 Dec 2026).
export const ASK_GABE_ON = true;

export async function mountAskGabeIfSignedIn() {
  if (!ASK_GABE_ON || location.protocol !== 'https:') return false;
  // Claude Opus review, 20 Dec 2026: ask /api/me (the sign-in check both Workers answer), not /cam/status, so
  // Ask Gabe no longer disappears for a signed-in worker whenever the SkyView camera link is offline.
  // Practice Worker answers {signedIn}; Gabe's Worker answers {email, canControl}.
  let signedIn = false;
  try {
    const answer = await fetch('/api/me', { credentials: 'same-origin', redirect: 'manual', cache: 'no-store' });
    const me = answer.ok ? await answer.json() : null;
    signedIn = me?.signedIn === true || (typeof me?.email === 'string' && me.email.length > 0);
  } catch {
    signedIn = false;
  }
  if (!signedIn) return false;
  const { mountAskGabe } = await import('./ask-gabe-panel.mjs');
  const workflowBar = document.getElementById('workflow');
  const headerEl = document.querySelector('#workshop > .header, header.header');
  const barHeight = Math.round(workflowBar?.getBoundingClientRect().height || 62);
  const headerHeight = Math.round(headerEl?.getBoundingClientRect().height || 53);
  mountAskGabe({ workflowBar, bottomOffset: barHeight, headerHeight });
  return true;
}
