// Bot hamlelerini arka planda hesaplar; 3D animasyon donmaz.
import { findBestMove } from './chessAI.js';

self.onmessage = (e) => {
  const { id, request, level } = e.data || {};
  let result = null;
  try {
    result = findBestMove(request, level);
  } catch (err) {
    result = null;
  }
  self.postMessage({ id, result });
};
