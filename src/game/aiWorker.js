// Bot hamlelerini ve analizleri arka planda hesaplar; 3D animasyon donmaz.
import { findBestMove, analyzePosition } from './chessAI.js';

self.onmessage = (e) => {
  const { id, request, level, kind, time } = e.data || {};
  let result = null;
  try {
    result = kind === 'analyze' ? analyzePosition(request, time || 300) : findBestMove(request, level);
  } catch (err) {
    result = null;
  }
  self.postMessage({ id, result });
};
