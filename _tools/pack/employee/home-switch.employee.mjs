// Employee edition: replaces home/home-switch.mjs (no switch, no words for the home floor).
import {SITE, IS_HOME} from './site.mjs';
export const HOME_TEXT = {opening: '', tab: '', summary: ''};
export function siteTabs() { return ''; }
export function mountSiteSwitch() { document.documentElement.dataset.site = SITE; }
export {IS_HOME};
