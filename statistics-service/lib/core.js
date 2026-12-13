import { createHash, timingSafeEqual } from 'node:crypto';

export const SITES = { solidtec: 'solidtec.dk' };
export const PAGES = { solidtec: ['da', 'en'] };
// Allowlisted public pages (slug -> path, language). Only these can be counted.
export const URLS = {
  'home-da':{path:'/',lang:'da'},'home-en':{path:'/en/',lang:'en'},
  'plc-programmering':{path:'/plc-programmering/',lang:'da'},'hmi-scada':{path:'/hmi-scada/',lang:'da'},
  'siemens-tia-portal':{path:'/siemens-tia-portal/',lang:'da'},'fejlfinding-plc':{path:'/fejlfinding-plc/',lang:'da'},
  'freelance-plc-programmoer':{path:'/freelance-plc-programmoer/',lang:'da'},'beckhoff-twincat':{path:'/beckhoff-twincat/',lang:'da'},
  'en-freelance-plc-programmer':{path:'/en/freelance-plc-programmer/',lang:'en'},'en-beckhoff-twincat':{path:'/en/beckhoff-twincat/',lang:'en'},
  'viden-plc-fejlfinding-guide':{path:'/viden/plc-fejlfinding-guide/',lang:'da'},
  'viden-siemens-s7-opgradering':{path:'/viden/siemens-s7-opgradering/',lang:'da'},
  'viden-wincc-hmi-modernisering':{path:'/viden/wincc-hmi-modernisering/',lang:'da'},
  'softwareudvikling':{path:'/softwareudvikling/',lang:'da'},
  'viden-skraeddersyet-produktionssoftware':{path:'/viden/skraeddersyet-produktionssoftware/',lang:'da'}
};
export const validSlug = slug => typeof slug === 'string' && Object.hasOwn(URLS, slug);
export const legacySlug = page => page === 'en' ? 'home-en' : 'home-da';
export const ORIGINS = new Set(['https://solidtec.dk', 'https://www.solidtec.dk']);
export const SOURCES = ['search','direct','linkedin','internal','other'];
export function validSource(s) { return typeof s === 'string' && SOURCES.includes(s); }
export function validView(site, page) { return !!PAGES[site]?.includes(page); }
export function optedOut(headers) { return headers.dnt === '1' || headers['sec-gpc'] === '1'; }
export function bot(headers) { return /bot|crawler|spider|headless|preview|facebookexternalhit/i.test(headers['user-agent'] || ''); }
export function dayKey(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Copenhagen', year:'numeric',month:'2-digit',day:'2-digit' }).format(date);
}
export function dayRange(days, now = new Date()) {
  const today = dayKey(now);
  const noon = new Date(today + 'T12:00:00Z');
  return Array.from({length: days}, (_, i) => {
    const date = new Date(noon);
    date.setUTCDate(date.getUTCDate() - days + 1 + i);
    return date.toISOString().slice(0,10);
  });
}
export function authorized(header, secret) {
  if (!secret || secret.length < 12 || typeof header !== 'string' || header.length > 512) return false;
  const hash = value => createHash('sha256').update(value).digest();
  return timingSafeEqual(hash(header), hash('Bearer ' + secret));
}
export function countryCategory(headers, hosted = process.env.VERCEL === '1') {
  if (!hosted) return 'ZZ';
  const value = headers['x-vercel-ip-country'];
  return typeof value === 'string' && /^[A-Z]{2}$/.test(value) && !['XX','EU'].includes(value) ? value : 'ZZ';
}
export function deviceCategory(headers) {
  const ua = headers['user-agent'];
  if (typeof ua !== 'string' || !ua) return 'unknown';
  if (/ipad|tablet|kindle|silk|android(?!.*mobile)/i.test(ua)) return 'tablet';
  if (/mobile|iphone|ipod|windows phone/i.test(ua)) return 'mobile';
  if (/windows|macintosh|linux|cros/i.test(ua)) return 'desktop';
  return 'unknown';
}
export function parseView(path) {
  const match = /^views\/(\d{4}-\d{2}-\d{2})\/(solidtec)\/(da|en|home)\/(?:(\w{2})\/(desktop|mobile|tablet|unknown)\/(?:(?!s-)([a-z0-9-]+)\/)?(?:s-([a-z]+)\/)?)?[a-z0-9-]+\.json$/.exec(path);
  if (!match) return null;
  const [,day,site,page,country,device,slugPart,srcPart] = match;
  if (!validView(site,page) || (country && !/^[A-Z]{2}$/.test(country))) return null;
  const slug = validSlug(slugPart) && URLS[slugPart].lang === page ? slugPart : legacySlug(page);
  return {day,site,page,slug,country:country || 'ZZ',device:device || 'unknown',source:validSource(srcPart)?srcPart:'unknown',legacy:!country};
}
export function contactDay(path) { const m=/^contacts\/(\d{4}-\d{2}-\d{2})\/[a-z0-9-]+\.json$/.exec(path); return m ? m[1] : null; }
export function aggregate(paths, days, now = new Date(), contactPaths = []) {
  const range = dayRange(days, now);
  const previousRange = dayRange(days * 2, now).slice(0,days);
  const today = dayKey(now);
  const retentionStart = dayRange(90,now)[0];
  const currentDays = new Set(range);
  const previousDays = new Set(previousRange);
  const sites = Object.entries(SITES).map(([id,name]) => {
    const daily = Object.fromEntries(range.map(day=>[day,0]));
    const previousDaily = Object.fromEntries(previousRange.map(day=>[day,0]));
    const pages = Object.fromEntries(PAGES[id].map(page=>[page,0]));
    const countries = {};
    const urls = Object.fromEntries(Object.keys(URLS).map(slug=>[slug,0]));
    const devices = {desktop:0,mobile:0,tablet:0,unknown:0};
    const sources = {search:0,direct:0,linkedin:0,internal:0,other:0,unknown:0};
    let legacyViews=0,firstCountryDay=null,firstRecordedDay=null;
    for (const path of paths) {
      const view = parseView(path);
      if (!view || view.site !== id || view.day > today || view.day < retentionStart) continue;
      if (!firstRecordedDay || view.day < firstRecordedDay) firstRecordedDay=view.day;
      if (!view.legacy && (!firstCountryDay || view.day < firstCountryDay)) firstCountryDay=view.day;
      if (previousDays.has(view.day)) previousDaily[view.day]++;
      if (!currentDays.has(view.day)) continue;
      daily[view.day]++;
      pages[view.page]++;
      urls[view.slug]++;
      countries[view.country]=(countries[view.country]||0)+1;
      devices[view.device]++;
      sources[view.source]++;
      if (view.legacy) legacyViews++;
    }
    const enqDaily = Object.fromEntries(range.map(day=>[day,0]));
    let enqPrevious = 0;
    for (const path of id === 'solidtec' ? contactPaths : []) {
      const day = contactDay(path);
      if (!day || day > today || day < retentionStart) continue;
      if (currentDays.has(day)) enqDaily[day]++;
      else if (previousDays.has(day)) enqPrevious++;
    }
    const enqTotal = Object.values(enqDaily).reduce((a,b)=>a+b,0);
    const total = Object.values(daily).reduce((a,b)=>a+b,0);
    const previousTotal = Object.values(previousDaily).reduce((a,b)=>a+b,0);
    const complete = previousRange[0] >= retentionStart && !!firstRecordedDay && firstRecordedDay <= previousRange[0];
    return {id,name,total,today:daily[today],average:total/days,activeDays:Object.values(daily).filter(n=>n>0).length,
      daily:range.map(day=>({day,views:daily[day]})),pages:Object.entries(pages).map(([page,views])=>({page,views})),
      countries:Object.entries(countries).map(([code,views])=>({code,views})).sort((a,b)=>b.views-a.views||a.code.localeCompare(b.code)),
      urls:Object.entries(urls).map(([slug,views])=>({slug,path:URLS[slug].path,views})).sort((a,b)=>b.views-a.views||a.path.localeCompare(b.path)),
      enquiries:{total:enqTotal,previous:enqPrevious,daily:range.map(day=>({day,count:enqDaily[day]}))},
      devices:Object.entries(devices).map(([category,views])=>({category,views})),
      sources:Object.entries(sources).map(([source,views])=>({source,views})),
      geography:{knownViews:total-(countries.ZZ||0),unknownViews:countries.ZZ||0,legacyViews,firstCountryDay},
      history:{firstRecordedDay},
      comparison:{total:previousTotal,complete,changePercent:complete && previousTotal>0 ? (total-previousTotal)/previousTotal*100 : null,
        daily:previousRange.map(day=>({day,views:previousDaily[day]}))}};
  });
  return {schemaVersion:2,days,timezone:'Europe/Copenhagen',today,generatedAt:now.toISOString(),sites};
}

