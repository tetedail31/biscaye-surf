// Calibration sur données réelles : distribution des verdicts et lecture par jour.
import { SPOTS, VERDICTS, evalConditions, bestWindow, tideModel } from './pure.mjs';

const lat = SPOTS.map(s => s.lat.toFixed(4)).join(','), lon = SPOTS.map(s => s.lon.toFixed(4)).join(',');
const tz = encodeURIComponent('Europe/Paris');
const M = 'wave_height,wave_period,wave_direction,swell_wave_height,swell_wave_period,swell_wave_direction,wind_wave_height,sea_surface_temperature,sea_level_height_msl';
const W = 'temperature_2m,apparent_temperature,precipitation_probability,weather_code,cloud_cover,wind_speed_10m,wind_direction_10m,wind_gusts_10m';
const [mar, wx] = await Promise.all([
  fetch(`https://marine-api.open-meteo.com/v1/marine?latitude=${lat}&longitude=${lon}&hourly=${M}&forecast_days=10&timezone=${tz}`).then(r => r.json()),
  fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&hourly=${W}&daily=sunrise,sunset&forecast_days=10&timezone=${tz}`).then(r => r.json()),
]);
const hours = mar[0].hourly.time;
const spots = SPOTS.map((sp, i) => {
  const mh = mar[i].hourly, wh = wx[i].hourly, wd = wx[i].daily;
  const h = { waveH: [], swH: [], swP: [], swD: [], wind: [], windDir: [], gust: [], tide: [], airT: [], wcode: [] };
  for (let k = 0; k < hours.length; k++) {
    h.waveH.push(mh.wave_height[k] ?? 0);
    h.swH.push(mh.swell_wave_height[k] ?? mh.wave_height[k] ?? 0);
    h.swP.push(mh.swell_wave_period[k] ?? mh.wave_period[k] ?? 0);
    h.swD.push(mh.swell_wave_direction[k] ?? null);
    h.wind.push(wh.wind_speed_10m[k] ?? 0);
    h.windDir.push(wh.wind_direction_10m[k] ?? null);
    h.gust.push(wh.wind_gusts_10m[k] ?? 0);
    h.tide.push(mh.sea_level_height_msl[k] ?? null);
    h.airT.push(wh.temperature_2m[k] ?? null);
    h.wcode.push(wh.weather_code[k] ?? null);
  }
  const tm = tideModel(h.tide);
  return { ...sp, h, tfrac: tm.frac, ext: tm.ext, sunrise: wd.sunrise, sunset: wd.sunset };
});
const ev = (sp, i) => evalConditions(sp, { waveH: sp.h.waveH[i], swH: sp.h.swH[i], swP: sp.h.swP[i], swD: sp.h.swD[i], wind: sp.h.wind[i], windDir: sp.h.windDir[i], gust: sp.h.gust[i], tideFrac: sp.tfrac[i] });
const L = v => VERDICTS[v].l;

// 1. distribution daylight
const dist = {};
for (const sp of spots) for (let i = 0; i < hours.length; i++) {
  const hh = Number(hours[i].slice(11, 13));
  if (hh < 8 || hh > 18) continue;
  const l = L(ev(sp, i).v); dist[l] = (dist[l] || 0) + 1;
}
console.log('DISTRIBUTION (8h-18h, 19 spots x 10 j):', dist);

// 2. conditions réelles heure par heure (premier spot) pour situer
const s0 = spots.find(s => s.id === 'la-graviere');
console.log('\nLa Gravière — 48 premières heures : h, vagues, houle, vent, verdict, score');
for (let i = 0; i < 48; i += 3) {
  const e = ev(s0, i);
  console.log(hours[i].slice(5, 16), e.waveH + 'm', e.swP + 's', e.swD + '°', e.wind + 'km/h', e.windDir + '°', L(e.v), e.score);
}

// 3. par jour : meilleur spot et fenêtre
for (let d = 0; d < 10; d++) {
  let best = null;
  for (const sp of spots) {
    const sh = { rise: Number(sp.sunrise[d].slice(11, 13)) + 0.5, set: Number(sp.sunset[d].slice(11, 13)) + 0.5 };
    const scores = [];
    for (let h = 0; h < 24; h++) scores.push(ev(sp, d * 24 + h).score);
    const w = bestWindow(scores, sh);
    if (w && (!best || w.avg > best.avg)) best = { sp: sp.name, ...w };
  }
  const cnt = spots.map(sp => { const sh = { rise: 8, set: 18 }; const sc = []; for (let h = 0; h < 24; h++) sc.push(ev(sp, d * 24 + h).score); const w = bestWindow(sc, sh); return w ? L(w.v) : 'none'; });
  const tally = {}; cnt.forEach(c => tally[c] = (tally[c] || 0) + 1);
  console.log(`\nJ${d} ${hours[d * 24].slice(0, 10)} : meilleur ${best ? best.sp + ' ' + best.from + '-' + best.to + ' ' + L(best.v) + ' (moy ' + best.avg + ')' : 'rien'} | répartition spots : ${JSON.stringify(tally)}`);
  // houle dominante du jour à La Gravière 12h
  const e = ev(s0, d * 24 + 12);
  console.log(`   La Gravière 12h : vagues ${e.shore}m, houle ${e.swH}m/${e.swP}s/${e.swD}°, vent ${e.wind}km/h ${e.windDir}° -> ${L(e.v)} (${e.score})`);
}
