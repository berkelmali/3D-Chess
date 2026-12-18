// Açılış adları: Lichess "chess-openings" veri seti (CC0, kamu malı), 3.864 pozisyon.
// Anahtar: taş dizilimi + sıra + rok hakları; böylece hamle sırası farklı olsa da (transpozisyon) bulunur.
import { fenKey } from './chessAI.js';

type Entry = [string, string]; // [ECO kodu, İngilizce ad]
let table: Record<string, Entry> | null = null;
let loading: Promise<void> | null = null;

export function loadOpenings(): Promise<void> {
  if (table) return Promise.resolve();
  if (!loading) {
    loading = import('./ecoData.json').then((m) => {
      table = (m.default || m) as unknown as Record<string, Entry>;
    });
  }
  return loading;
}

// En sık açılış ailelerinin Türkçe adları; kalan adlar ve alt varyant adları özgün haliyle kalır
const FAMILY_TR: Record<string, string> = {
  'Sicilian Defense': 'Sicilya Savunması',
  'Ruy Lopez': 'İspanyol Açılışı (Ruy Lopez)',
  'French Defense': 'Fransız Savunması',
  "Queen's Gambit Declined": 'Vezir Gambiti Reddi',
  "Queen's Gambit Accepted": 'Vezir Gambiti Kabulü',
  "Queen's Gambit": 'Vezir Gambiti',
  'Italian Game': 'İtalyan Açılışı',
  'English Opening': 'İngiliz Açılışı',
  "King's Gambit Accepted": 'Şah Gambiti Kabulü',
  "King's Gambit Declined": 'Şah Gambiti Reddi',
  "King's Gambit": 'Şah Gambiti',
  "King's Indian Defense": 'Şah Hint Savunması',
  "King's Indian Attack": 'Şah Hint Atağı',
  'Caro-Kann Defense': 'Caro-Kann Savunması',
  'Nimzo-Indian Defense': 'Nimzo-Hint Savunması',
  "Queen's Pawn Game": 'Vezir Piyonu Oyunu',
  'Semi-Slav Defense': 'Yarı Slav Savunması',
  'Slav Defense': 'Slav Savunması',
  'Dutch Defense': 'Hollanda Savunması',
  'Benoni Defense': 'Benoni Savunması',
  'Grünfeld Defense': 'Grünfeld Savunması',
  'Neo-Grünfeld Defense': 'Yeni Grünfeld Savunması',
  "Queen's Indian Defense": 'Vezir Hint Savunması',
  'Alekhine Defense': 'Alekhine Savunması',
  'Indian Defense': 'Hint Savunması',
  'Scotch Game': 'İskoç Açılışı',
  "Petrov's Defense": 'Petrov Savunması',
  'Four Knights Game': 'Dört At Oyunu',
  'Three Knights Opening': 'Üç At Açılışı',
  'Zukertort Opening': 'Zukertort Açılışı',
  'Scandinavian Defense': 'İskandinav Savunması',
  'Philidor Defense': 'Philidor Savunması',
  'Réti Opening': 'Réti Açılışı',
  'Nimzowitsch Defense': 'Nimzowitsch Savunması',
  "Bishop's Opening": 'Fil Açılışı',
  'Vienna Game': 'Viyana Oyunu',
  'Vienna Gambit, with Max Lange Defense': 'Viyana Gambiti, Max Lange Savunmasıyla',
  'Modern Defense': 'Modern Savunma',
  "King's Pawn Game": 'Şah Piyonu Oyunu',
  "King's Pawn Opening": 'Şah Piyonu Açılışı',
  "King's Knight Opening": 'Şah Atı Açılışı',
  'Catalan Opening': 'Katalan Açılışı',
  'Bird Opening': 'Bird Açılışı',
  'Pirc Defense': 'Pirc Savunması',
  'Tarrasch Defense': 'Tarrasch Savunması',
  'Polish Opening': 'Polonya Açılışı',
  'Bogo-Indian Defense': 'Bogo-Hint Savunması',
  'Old Indian Defense': 'Eski Hint Savunması',
  'Grob Opening': 'Grob Açılışı',
  'Hungarian Opening': 'Macar Açılışı',
  'Center Game': 'Merkez Oyunu',
  'Latvian Gambit': 'Letonya Gambiti',
  'Latvian Gambit Accepted': 'Letonya Gambiti Kabulü',
  'Ponziani Opening': 'Ponziani Açılışı',
  'Trompowsky Attack': 'Trompowsky Atağı',
  'Benko Gambit': 'Benko Gambiti',
  'Benko Gambit Accepted': 'Benko Gambiti Kabulü',
  'Benko Gambit Declined': 'Benko Gambiti Reddi',
  'Englund Gambit': 'Englund Gambiti',
  'Danish Gambit': 'Danimarka Gambiti',
  'Danish Gambit Accepted': 'Danimarka Gambiti Kabulü',
  'Elephant Gambit': 'Fil Gambiti',
  'London System': 'Londra Sistemi',
  'Colle System': 'Colle Sistemi',
  'Torre Attack': 'Torre Atağı',
  'Owen Defense': 'Owen Savunması',
  'English Defense': 'İngiliz Savunması',
  'Portuguese Opening': 'Portekiz Açılışı',
  'Mexican Defense': 'Meksika Savunması',
  'Hippopotamus Defense': 'Su Aygırı Savunması',
  'Bongcloud Attack': 'Bongcloud Atağı',
  'Czech Defense': 'Çek Savunması',
  'Australian Defense': 'Avustralya Savunması',
  'Dresden Opening': 'Dresden Açılışı',
  'Irish Gambit': 'İrlanda Gambiti'
};

export interface OpeningName {
  eco: string;
  name: string; // Türkçe aile adı + özgün alt varyant
  original: string;
}

export function translateOpening(name: string): string {
  const i = name.indexOf(':');
  const fam = i >= 0 ? name.slice(0, i) : name;
  const rest = i >= 0 ? name.slice(i) : '';
  return (FAMILY_TR[fam] || fam) + rest;
}

/** Hücre dizilimi ve sıradaki taraf için açılış adı (veri yüklenmediyse ya da kitapta yoksa null). */
export function openingAt(cells: unknown, turn: 'w' | 'b'): OpeningName | null {
  if (!table) return null;
  const e = table[fenKey(cells, turn)];
  if (!e) return null;
  return { eco: e[0], name: translateOpening(e[1]), original: e[1] };
}
