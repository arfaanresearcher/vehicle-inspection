// Language: Arabic (default) and English. t('English text', {vars}) returns the current language.
import { AR } from './strings-ar.js?v=202612052132';

let LANG = 'ar';
try { LANG = localStorage.getItem('fp_lang') || 'ar'; } catch (e) { }
export const lang = () => LANG;
export const isAr = () => LANG === 'ar';
export function apply() { const d = document.documentElement; d.lang = LANG; d.dir = LANG === 'ar' ? 'rtl' : 'ltr'; d.setAttribute('translate', 'no'); d.classList.add('notranslate'); }
export function reload() { let l = 'ar'; try { l = localStorage.getItem('fp_lang') || 'ar'; } catch (e) { } if (l !== LANG) { LANG = l; apply(); return true; } return false; }
export function setLang(l) { LANG = l === 'en' ? 'en' : 'ar'; try { localStorage.setItem('fp_lang', LANG); } catch (e) { } apply(); }
export function t(s, vars, l = LANG) {
  let r = l === 'ar' && AR[s] != null ? AR[s] : s;
  if (vars) r = r.replace(/\{(\w+)\}/g, (m, k) => vars[k] ?? m);
  return r;
}
export const locale = (l = LANG) => l === 'ar' ? 'ar-AE-u-nu-latn' : 'en-GB';
apply();
