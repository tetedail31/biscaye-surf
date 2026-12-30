import test from 'node:test';
import assert from 'node:assert/strict';
import {
  VERDICTS, LEVELS, SPOTS, angDiff, windowScore, sizeScore, periodScore, windScore, tideScore,
  verdictFromScore, capVerdict, evalConditions, forYou, bestWindow, card, wmo, tideModel, n1,
} from '../pure.mjs';

const byId = id => SPOTS.find(s => s.id === id);

test('fenêtre de houle : dedans = 1, dehors = décroissance, travers = 0', () => {
  assert.equal(windowScore(295, 270, 315, 50), 1);
  assert.equal(windowScore(270, 270, 315, 50), 1);
  assert.equal(windowScore(315, 270, 315, 50), 1);
  const w330 = windowScore(330, 270, 315, 50);
  assert.ok(w330 > 0.6 && w330 < 0.8, '330° ~0.7, obtenu ' + w330);
  assert.equal(windowScore(200, 270, 315, 50), 0);
  assert.equal(windowScore(120, 270, 315, 50), 0);
  // fenêtre qui passe par le nord : 350..10
  assert.equal(windowScore(0, 350, 10, 50), 1);
  assert.equal(windowScore(355, 350, 10, 50), 1);
  assert.ok(windowScore(30, 350, 10, 50) < 1);
  // valeur manquante
  assert.equal(windowScore(null, 270, 315, 50), 0.4);
});

test('taille : sous le minimum, dans la plage, au-dessus du plafond', () => {
  assert.equal(sizeScore(0, 1, 3, 5), 0);
  assert.ok(sizeScore(0.5, 1, 3, 5) < 0.5);
  assert.ok(sizeScore(2, 1, 3, 5) > 0.95);
  assert.ok(sizeScore(5.5, 1, 3, 5) <= 0.01);
  assert.ok(sizeScore(3, 0.5, 2, 2.6) < 0.05, 'trop gros pour un spot débutant');
});

test('période : longue = 1, courte = pénalisée', () => {
  assert.equal(periodScore(12, 9), 1);
  assert.equal(periodScore(11, 9), 1);
  const p9 = periodScore(9, 9);
  assert.ok(p9 > 0.5 && p9 < 1, '9 s pour 9 s mini : ' + p9);
  assert.ok(periodScore(6, 9) < 0.5);
  assert.ok(periodScore(2, 9) <= 0.05);
});

test('vent : de terre léger = 1, brise de mer légère tolérée, de mer forte = quasi nul, rafales pénalisées', () => {
  assert.equal(windScore(8, 14, 90, 70, 110, 22), 1);
  const breeze = windScore(9, 12, 200, 70, 110, 22);
  assert.ok(breeze > 0.85, 'brise de mer 9 km/h : ' + breeze);
  const onshore = windScore(35, 45, 260, 70, 110, 22);
  assert.ok(onshore < 0.3, 'vent de mer 35 km/h : ' + onshore);
  const gusty = windScore(15, 55, 90, 70, 110, 22);
  assert.ok(gusty < windScore(15, 16, 90, 70, 110, 22), 'les rafales doivent peser');
  assert.ok(windScore(45, 50, 90, 70, 110, 22) < 0.5, 'trop de vent même de terre');
});

test('marée : toutes marées = 1, mi-marée favorisée', () => {
  assert.equal(tideScore(0.05, 'all'), 1);
  assert.equal(tideScore(0.5, 'mid'), 1);
  assert.equal(tideScore(0.05, 'mid'), 0.55);
});

test('verdicts : bornes et libellés', () => {
  assert.equal(VERDICTS[verdictFromScore(5)].l, 'Nul', 'score bas avec de la taille = Nul, pas Flat');
  assert.equal(VERDICTS[capVerdict(verdictFromScore(80), 0.2)].l, 'Flat', 'Flat = moins de 30 cm au bord');
  assert.equal(VERDICTS[verdictFromScore(25)].l, 'Nul');
  assert.equal(VERDICTS[verdictFromScore(40)].l, 'Moyen');
  assert.equal(VERDICTS[verdictFromScore(60)].l, 'Bon');
  assert.equal(VERDICTS[verdictFromScore(75)].l, 'Très bon');
  assert.equal(VERDICTS[verdictFromScore(95)].l, 'Epic');
});

test('La Gravière idéale (3 m, 14 s, O-NO, vent de terre 10 km/h) = Epic', () => {
  const sp = byId('la-graviere');
  const ev = evalConditions(sp, { waveH: 3, swH: 3, swP: 14, swD: 295, wind: 10, windDir: 90, gust: 15, tideFrac: 0.5 });
  assert.equal(VERDICTS[ev.v].l, 'Epic');
  assert.ok(ev.score >= 90, 'score ' + ev.score);
  assert.equal(ev.shore, 2.4);
});

test('le même spot avec 30 km/h de vent de mer retombe à Moyen ou moins', () => {
  const sp = byId('la-graviere');
  const ev = evalConditions(sp, { waveH: 3, swH: 3, swP: 14, swD: 295, wind: 30, windDir: 260, gust: 38, tideFrac: 0.5 });
  assert.ok(ev.v <= 2, 'verdict ' + VERDICTS[ev.v].l + ' score ' + ev.score);
});

test('houle de sud (200°) : hors fenêtre, Nul (pas Flat, la mer n\'est pas plate)', () => {
  const sp = byId('les-bourdaines');
  const ev = evalConditions(sp, { waveH: 2, swH: 2, swP: 12, swD: 200, wind: 8, windDir: 90, gust: 12, tideFrac: 0.5 });
  assert.equal(VERDICTS[ev.v].l, 'Nul');
});

test('tempête : grosse mer ventée = Nul, jamais Flat', () => {
  const sp = byId('moliets');
  const ev = evalConditions(sp, { waveH: 4.1, swH: 4.1, swP: 10, swD: 300, wind: 39, windDir: 300, gust: 67, tideFrac: 0.5 });
  assert.equal(VERDICTS[ev.v].l, 'Nul', 'verdict ' + VERDICTS[ev.v].l + ' score ' + ev.score);
});

test('petite et propre : jamais Epic sous 1,3 m au bord', () => {
  const sp = byId('cote-des-basques');
  const ev = evalConditions(sp, { waveH: 0.8, swH: 0.8, swP: 12, swD: 300, wind: 6, windDir: 100, gust: 10, tideFrac: 0.5 });
  assert.ok(ev.v <= 2, 'verdict ' + VERDICTS[ev.v].l);
  assert.equal(ev.shore, 0.6);
});

test('spot débutant : Epic impossible même dans des conditions parfaites', () => {
  const sp = byId('hendaye');
  const ev = evalConditions(sp, { waveH: 1.6, swH: 1.6, swP: 12, swD: 290, wind: 6, windDir: 90, gust: 10, tideFrac: 0.5 });
  assert.ok(ev.v <= 4, VERDICTS[ev.v].l);
});

test('prévision marine absente = null, pas Flat', () => {
  const sp = byId('mimizan');
  assert.equal(evalConditions(sp, { waveH: null, swH: null, swP: null, swD: null, wind: 8, windDir: 90, gust: 10, tideFrac: 0.5 }), null);
  assert.equal(evalConditions(sp, { waveH: NaN, swH: 0, swP: 8, swD: 280, wind: 8, windDir: 90, gust: 10, tideFrac: 0.5 }), null);
});

test('mer plate = Flat', () => {
  const sp = byId('mimizan');
  const ev = evalConditions(sp, { waveH: 0.2, swH: 0.2, swP: 6, swD: 290, wind: 10, windDir: 90, gust: 14, tideFrac: 0.5 });
  assert.equal(ev.v, 0);
  assert.equal(VERDICTS[ev.v].l, 'Flat');
});

test('pour toi : niveau et taille', () => {
  const grav = byId('la-graviere');
  const evG = evalConditions(grav, { waveH: 2, swH: 2, swP: 12, swD: 295, wind: 8, windDir: 90, gust: 12, tideFrac: 0.5 });
  assert.equal(forYou(grav, evG, 0).l, 'Trop engagé');
  assert.equal(forYou(grav, evG, 3).k, 'ok');
  const bour = byId('les-bourdaines');
  const evB = evalConditions(bour, { waveH: 3.4, swH: 3.4, swP: 12, swD: 295, wind: 8, windDir: 90, gust: 12, tideFrac: 0.5 });
  assert.equal(forYou(bour, evB, 1).l, 'Trop gros');
  assert.equal(forYou(bour, evB, 3).k, 'ok');
  assert.equal(forYou(bour, evB, null), null);
});

test('meilleure fenêtre : plateau 9h-13h', () => {
  const scores = new Array(24).fill(20);
  for (let h = 9; h <= 12; h++) scores[h] = 72;
  const w = bestWindow(scores, { rise: 7.5, set: 18.5 });
  assert.equal(w.from, 9);
  assert.equal(w.to, 13);
  assert.equal(w.v, 4);
  // le verdict de la fenêtre est le meilleur créneau horaire, pas la moyenne
  const sc2 = new Array(24).fill(20);
  sc2[10] = 72; sc2[11] = 90; sc2[12] = 40;
  const w2 = bestWindow(sc2, { rise: 7, set: 18 });
  assert.deepEqual([w2.from, w2.to, w2.v], [10, 13, 5]);
  // rien de bon
  assert.equal(bestWindow(new Array(24).fill(10), { rise: 7, set: 18 }), null);
  // hors lumière du jour
  const night = new Array(24).fill(10);
  night[3] = 90; night[4] = 90;
  assert.equal(bestWindow(night, { rise: 7, set: 18 }), null);
});

test('marée : modèle sinusoïdal, 4 extrema par 48 h, fractions bornées', () => {
  const series = [];
  for (let k = 0; k < 240; k++) series.push(2 + 1.5 * Math.sin(k / 6.2 * Math.PI));
  const { frac, ext } = tideModel(series);
  assert.equal(frac.length, 240);
  assert.ok(frac.every(f => f === null || (f >= 0 && f <= 1)));
  const day0 = ext.filter(e => e.k < 24);
  assert.equal(day0.length, 4, 'extrema jour 0 : ' + JSON.stringify(day0.map(e => e.type)));
  assert.deepEqual(day0.map(e => e.type), ['PM', 'BM', 'PM', 'BM']);
  assert.ok(day0[0].min > 0 && day0[0].min < 24 * 60);
  // pic à k=1 (48 min) : le sommet approché tombe vers 2h
  assert.ok(ext[0].val > 3.3);
});

test('rose des vents et codes météo', () => {
  assert.equal(card(0), 'N');
  assert.equal(card(90), 'E');
  assert.equal(card(270), 'O');
  assert.equal(card(315), 'NO');
  assert.equal(card(225), 'SO');
  assert.equal(card(22), 'NNE');
  assert.equal(card(null), '—');
  assert.equal(wmo(0).l, 'Dégagé');
  assert.equal(wmo(3).l, 'Couvert');
  assert.equal(wmo(63).l, 'Pluie');
  assert.equal(wmo(95).l, 'Orage');
});

test('formatage des nombres', () => {
  assert.equal(n1(1.56), '1,6');
  assert.equal(n1(null), '—');
});

test('tous les spots sont bien formés', () => {
  for (const s of SPOTS) {
    assert.ok(s.lat > 43.3 && s.lat < 44.3, s.id + ' latitude');
    assert.ok(s.lon > -1.85 && s.lon < -1.15, s.id + ' longitude');
    assert.ok(s.dir[0] < s.dir[1], s.id + ' fenêtre de houle');
    assert.ok(s.size[0] < s.size[1] && s.size[1] < s.hard, s.id + ' plage de taille');
    assert.ok(s.level >= 0 && s.level <= 3, s.id + ' niveau');
    assert.ok(['mid', 'all'].includes(s.tide), s.id + ' marée');
    assert.ok(s.coef > 0.5 && s.coef < 1.1, s.id + ' coef');
  }
  const ids = new Set(SPOTS.map(s => s.id));
  assert.equal(ids.size, SPOTS.length, 'identifiants uniques');
  assert.ok(SPOTS.filter(s => s.zone === 'Landes').length >= 8);
  assert.ok(SPOTS.filter(s => s.zone === 'Pays basque').length >= 6);
});
