// English / Vietnamese. English text is the key; VI holds the translation.
import { VI } from './vi.js';

let current = localStorage.getItem('tf_lang') || ((navigator.language || '').toLowerCase().startsWith('vi') ? 'vi' : 'en');
export const lang = () => current;
export function setLang(l) { current = l === 'vi' ? 'vi' : 'en'; localStorage.setItem('tf_lang', current); document.documentElement.lang = current; }
document.documentElement.lang = current;

export function t(key, vars) {
  let s = (current === 'vi' && VI[key]) || key;
  if (vars) for (const k in vars) s = s.split(`{${k}}`).join(vars[k]);
  return s;
}
