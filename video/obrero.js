import { generar, cancion, wav } from './musica.js';
import { narrado } from '../guion/mezcla.js';
onmessage = ({ data: { n, que, datos, comoWav } }) => {
  try { const a = que === 'wav' ? datos : ({ cancion, narrado }[que] || generar)(datos), r = comoWav ? wav(a) : a; postMessage({ n, r }, comoWav ? [r.buffer] : [a.L.buffer, a.R.buffer]); } catch (e) { postMessage({ n, error: e.message }); }
};
