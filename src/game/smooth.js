// Akıcı Katedral: kareler geç kalınca 3D sahnenin çözünürlüğünü kendiliğinden ayarlar.
// Arayüz HTML olduğu için etkilenmez; yalnızca 3D görüntü yumuşar.

const SLOW_MS = 26; // yaklaşık 38 kare/sn altı: çözünürlüğü düşür
const FAST_MS = 19; // yaklaşık 53 kare/sn üstü: biraz yükseltmeyi dene
const GOAL_MS = 23;
const WINDOW_MS = 1000;
const RAISE_AFTER_MS = 10000;
/** En düşük oran: "Düşük" grafik kalitesiyle aynı */
export const MIN_RATIO = 0.75;

/** @param {number} full kalite ayarının tam çözünürlük oranı */
export function createSmoother(full) {
  const min = Math.min(MIN_RATIO, full);
  let ratio = full;
  let ceiling = full;
  let count = 0;
  let total = 0;
  let slowBefore = false;
  let fastFor = 0;
  let raisedFrom = 0; // son yükseltmeden önceki oran; tutmazsa oraya dönülür

  return {
    get ratio() {
      return ratio;
    },
    /** Bir karenin süresini ekler; oran değiştiyse true döner */
    frame(ms) {
      if (ms > 2000) {
        // Yükleme ya da gizli pencere: ölçüme katma
        count = total = 0;
        slowBefore = false;
        return false;
      }
      count++;
      total += ms;
      if (total < WINDOW_MS) return false;
      // Ortalama alınır: ekran kartı geride kalınca kareler eşit gecikmeyip toplu halde de takılabiliyor
      const mean = total / count;
      const span = total;
      count = total = 0;
      const before = ratio;
      if (mean > SLOW_MS) {
        fastFor = 0;
        // Tek takılma (yeni bir model, ses) yavaşlık değildir; ikinci ölçümü bekle
        if (!slowBefore) {
          slowBefore = true;
          return false;
        }
        slowBefore = false;
        if (raisedFrom) {
          ceiling = ratio = raisedFrom;
          raisedFrom = 0;
        } else {
          ratio = Math.max(min, ratio * Math.max(0.7, Math.min(0.92, Math.sqrt(GOAL_MS / mean))));
        }
        return ratio !== before;
      }
      slowBefore = false;
      raisedFrom = 0;
      fastFor = mean < FAST_MS ? fastFor + span : 0;
      if (fastFor >= RAISE_AFTER_MS && ratio < ceiling) {
        fastFor = 0;
        raisedFrom = ratio;
        ratio = Math.min(ceiling, ratio / 0.87);
      }
      return ratio !== before;
    }
  };
}
