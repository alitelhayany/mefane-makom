/* מפנה מקום · 1% ביום — שכבת הנתונים.
   כל מה שנשמר יושב כאן. טקסט ומספרים ב-localStorage, תמונות ב-IndexedDB.
   אין שרת, אין שליחה לשום מקום: הנתונים לא יוצאים מהמכשיר אלא אם מייצאים קובץ. */

const KEY = 'mefane-makom/state/v1';
const SCHEMA = 1;

/* ───────── עזרי זמן ───────── */
function uid(){
  if (self.crypto && crypto.randomUUID) return crypto.randomUUID().slice(0,8);
  return Math.random().toString(36).slice(2,10);
}
function dayKey(d){
  const x = d ? new Date(d) : new Date();
  const m = String(x.getMonth()+1).padStart(2,'0');
  const dd = String(x.getDate()).padStart(2,'0');
  return x.getFullYear()+'-'+m+'-'+dd;
}
function weekKey(d){
  const x = d ? new Date(d) : new Date();
  x.setHours(0,0,0,0);
  x.setDate(x.getDate() - x.getDay());        // ראשון כתחילת שבוע
  return 'w' + dayKey(x);
}
function addMonths(dateStr, n){
  const x = dateStr ? new Date(dateStr) : new Date();
  const day = x.getDate();
  x.setMonth(x.getMonth()+n);
  if (x.getDate() < day) x.setDate(0);
  return dayKey(x);
}
function addDays(dateStr, n){
  const x = dateStr ? new Date(dateStr) : new Date();
  x.setDate(x.getDate()+n);
  return dayKey(x);
}
function daysBetween(a,b){
  return Math.round((new Date(b) - new Date(a)) / 86400000);
}

/* ───────── מצב התחלתי ───────── */
function freshState(){
  return {
    schema: SCHEMA,
    createdAt: Date.now(),
    profile: { name:'אלית' },
    prefs: {
      countItems: true,
      daily:   { on:false, time:'09:30' },
      weekly:  { on:false, day:5, time:'10:00' },   // שישי
      maybeChk:{ on:false },
      lastNotified: {}
    },
    anchors: DATA.anchors.map(t => ({ id:uid(), t, custom:false, hidden:false })),
    plan: DATA.stages.map(s => ({
      id:s.id, title:s.title,
      items: s.items.map(t => ({ id:uid(), t, status:'todo', note:'', at:0 }))
    })),
    containers: [],
    rooms: [],                   // סריקות חדר: צילום לפני/אחרי + השלב שנוצר ממנו
    maybeBox: [],
    sale: [],
    sessions: [],
    active: null,
    wins: { released:0, donated:0, out:0, addressed:0, bags:0, drawers:0 },
    log: {},                     // 'YYYY-MM-DD' -> {units, five, items, closed}
    habits: { daily:{}, weekly:{} },
    releaseLog: [],
    ui: { skipped:{ day:'', ids:[] }, anchorShift:0 }
  };
}

/* ───────── טעינה ושמירה ───────── */
let S;
function load(){
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return freshState();
    const o = JSON.parse(raw);
    return migrate(o);
  } catch(e){
    console.warn('טעינה נכשלה, מתחילים ממצב נקי', e);
    return freshState();
  }
}
function migrate(o){
  const base = freshState();
  const out = Object.assign({}, base, o);
  out.prefs   = Object.assign({}, base.prefs, o.prefs||{});
  out.profile = Object.assign({}, base.profile, o.profile||{});
  out.wins    = Object.assign({}, base.wins, o.wins||{});
  out.habits  = Object.assign({}, base.habits, o.habits||{});
  out.ui      = Object.assign({}, base.ui, o.ui||{});
  if (!Array.isArray(out.anchors) || !out.anchors.length) out.anchors = base.anchors;
  if (!Array.isArray(out.plan) || !out.plan.length) out.plan = base.plan;
  // תוכנית: משלימים שלבים שנוספו בגרסה חדשה בלי לגעת בקיים
  base.plan.forEach(bs => {
    if (!out.plan.some(ps => ps.id === bs.id)) out.plan.push(bs);
  });
  ['containers','maybeBox','sale','sessions','releaseLog','rooms'].forEach(k => {
    if (!Array.isArray(out[k])) out[k] = [];
  });
  if (typeof out.log !== 'object' || !out.log) out.log = {};
  out.schema = SCHEMA;
  return out;
}
let saveTimer = null;
function save(){
  S.savedAt = Date.now();
  try { localStorage.setItem(KEY, JSON.stringify(S)); }
  catch(e){ toast('לא הצלחתי לשמור. אם האחסון מלא, כדאי לייצא גיבוי ולפנות תמונות.'); }
}
function saveSoon(){
  clearTimeout(saveTimer);
  saveTimer = setTimeout(save, 250);
}
S = load();

/* ───────── יומן יומי ───────── */
function today(){ return dayKey(); }
function logDay(k){
  const key = k || today();
  if (!S.log[key]) S.log[key] = { units:0, five:0, items:0, closed:false };
  return S.log[key];
}
function practiceDays(){
  return Object.keys(S.log).filter(k => {
    const d = S.log[k];
    return d && (d.units>0 || d.five>0 || d.items>0);
  }).length;
}

/* ───────── חישובי תוכנית ───────── */
function stageStats(st){
  const total = st.items.length || 1;
  let done=0, doing=0;
  st.items.forEach(i => { if (i.status==='done') done++; else if (i.status==='doing') doing++; });
  const pct = Math.round(((done + doing*0.5) / total) * 100);
  return { done, doing, total:st.items.length, pct };
}
function planStats(){
  let done=0, doing=0, total=0;
  S.plan.forEach(st => st.items.forEach(i => {
    total++; if (i.status==='done') done++; else if (i.status==='doing') doing++;
  }));
  const pct = total ? Math.round(((done + doing*0.5)/total)*100) : 0;
  return { done, doing, total, pct };
}
function nextTask(){
  const sk = (S.ui.skipped.day === today()) ? S.ui.skipped.ids : [];
  const pick = (pred) => {
    for (const st of S.plan){
      const it = st.items.find(i => pred(i) && !sk.includes(i.id));
      if (it) return { st, it };
    }
    return null;
  };
  return pick(i => i.status==='doing') || pick(i => i.status==='todo')
      || (sk.length ? (S.ui.skipped.ids=[], pick(i => i.status!=='done')) : null);
}

/* ───────── משפט העוגן של היום ───────── */
function liveAnchors(){
  const a = S.anchors.filter(x => !x.hidden);
  return a.length ? a : [{ id:'x', t:DATA.central }];
}
function anchorOfDay(){
  const a = liveAnchors();
  const n = Math.floor(new Date(today()+'T00:00:00').getTime()/86400000) + (S.ui.anchorShift||0);
  return a[((n % a.length) + a.length) % a.length];
}

/* ───────── הרגלים ───────── */
function habitUnlocked(h){
  return planStats().done >= (h.unlock||0);
}
function habitChecked(h){
  const bag = h.freq==='daily' ? S.habits.daily : S.habits.weekly;
  const k = h.freq==='daily' ? today() : weekKey();
  return !!(bag[k] && bag[k].includes(h.id));
}
function habitToggle(h){
  const bag = h.freq==='daily' ? S.habits.daily : S.habits.weekly;
  const k = h.freq==='daily' ? today() : weekKey();
  if (!bag[k]) bag[k] = [];
  const i = bag[k].indexOf(h.id);
  if (i<0) bag[k].push(h.id); else bag[k].splice(i,1);
  save();
}

/* ───────── תמונות: IndexedDB ───────── */
const PDB = { name:'mefane-makom', store:'photos', v:1 };
let _db = null;
function db(){
  if (_db) return Promise.resolve(_db);
  return new Promise((res, rej) => {
    const r = indexedDB.open(PDB.name, PDB.v);
    r.onupgradeneeded = () => {
      const d = r.result;
      if (!d.objectStoreNames.contains(PDB.store)) d.createObjectStore(PDB.store);
    };
    r.onsuccess = () => { _db = r.result; res(_db); };
    r.onerror = () => rej(r.error);
  });
}
function tx(mode){
  return db().then(d => d.transaction(PDB.store, mode).objectStore(PDB.store));
}
function photoPut(id, blob){
  return tx('readwrite').then(st => new Promise((res,rej) => {
    const r = st.put(blob, id); r.onsuccess=()=>res(id); r.onerror=()=>rej(r.error);
  }));
}
function photoGet(id){
  return tx('readonly').then(st => new Promise((res,rej) => {
    const r = st.get(id); r.onsuccess=()=>res(r.result||null); r.onerror=()=>rej(r.error);
  })).catch(()=>null);
}
function photoDel(id){
  return tx('readwrite').then(st => new Promise(res => {
    const r = st.delete(id); r.onsuccess=()=>res(); r.onerror=()=>res();
  })).catch(()=>{});
}
function photoKeys(){
  return tx('readonly').then(st => new Promise(res => {
    const r = st.getAllKeys(); r.onsuccess=()=>res(r.result||[]); r.onerror=()=>res([]);
  })).catch(()=>[]);
}

/* דחיסת תמונה לפני שמירה, כדי שהאחסון לא יתפוצץ */
async function photoSave(file){
  const id = 'p_' + uid();
  const blob = await shrink(file).catch(() => file);
  await photoPut(id, blob);
  return id;
}
function shrink(file, max=1280, q=0.8){
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const sc = Math.min(1, max / Math.max(img.width, img.height));
      const w = Math.round(img.width*sc), h = Math.round(img.height*sc);
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      c.getContext('2d').drawImage(img, 0, 0, w, h);
      URL.revokeObjectURL(url);
      c.toBlob(b => b ? res(b) : rej(new Error('toBlob')), 'image/jpeg', q);
    };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('image')); };
    img.src = url;
  });
}

/* ───────── ייצוא וייבוא ───────── */
function blobToDataURL(b){
  return new Promise(res => { const f = new FileReader(); f.onload=()=>res(f.result); f.onerror=()=>res(null); f.readAsDataURL(b); });
}
function dataURLToBlob(s){
  const [head, b64] = String(s).split(',');
  const mime = (head.match(/:(.*?);/) || [,'image/jpeg'])[1];
  const bin = atob(b64 || '');
  const u8 = new Uint8Array(bin.length);
  for (let i=0;i<bin.length;i++) u8[i] = bin.charCodeAt(i);
  return new Blob([u8], { type:mime });
}
async function exportData(withPhotos){
  const out = { app:'mefane-makom', schema:SCHEMA, exportedAt:new Date().toISOString(), state:S, photos:null };
  if (withPhotos){
    const keys = await photoKeys();
    const ph = {};
    for (const k of keys){
      const b = await photoGet(k);
      if (b) ph[k] = await blobToDataURL(b);
    }
    out.photos = ph;
  }
  return out;
}
async function importData(obj, mode){
  if (!obj || obj.app !== 'mefane-makom' || !obj.state) throw new Error('הקובץ אינו גיבוי של מפנה מקום');
  if (mode === 'replace'){
    S = migrate(obj.state);
  } else {
    S = mergeState(S, migrate(obj.state));
  }
  save();
  if (obj.photos){
    for (const k of Object.keys(obj.photos)){
      try { await photoPut(k, dataURLToBlob(obj.photos[k])); } catch(e){}
    }
  }
  return true;
}
/* איחוד זהיר: לא מוחק כלום מהמצב הקיים, רק מוסיף ומעלה מספרים */
function mergeState(cur, inc){
  const out = JSON.parse(JSON.stringify(cur));
  const byId = (arr) => new Set(arr.map(x=>x.id));
  ['containers','maybeBox','sale','sessions','releaseLog','rooms'].forEach(k => {
    const have = byId(out[k]||[]);
    (inc[k]||[]).forEach(x => { if (!have.has(x.id)) out[k].push(x); });
  });
  Object.keys(inc.log||{}).forEach(d => {
    const a = out.log[d] || { units:0, five:0, items:0, closed:false }, b = inc.log[d];
    out.log[d] = { units:Math.max(a.units,b.units), five:Math.max(a.five,b.five),
                   items:Math.max(a.items,b.items), closed:a.closed||b.closed };
  });
  Object.keys(out.wins).forEach(k => { out.wins[k] = Math.max(out.wins[k]||0, (inc.wins||{})[k]||0); });
  // תוכנית: מקדמים סטטוס רק קדימה
  const rank = { todo:0, doing:1, done:2 };
  out.plan.forEach(st => {
    const inSt = (inc.plan||[]).find(x => x.id===st.id);
    if (!inSt) return;
    st.items.forEach(it => {
      const b = inSt.items.find(x => x.t === it.t);
      if (b && rank[b.status] > rank[it.status]) { it.status = b.status; it.at = b.at||it.at; }
    });
  });
  ['daily','weekly'].forEach(f => {
    Object.keys((inc.habits||{})[f]||{}).forEach(k => {
      const a = out.habits[f][k] || [], b = inc.habits[f][k] || [];
      out.habits[f][k] = Array.from(new Set(a.concat(b)));
    });
  });
  const haveA = new Set(out.anchors.map(a=>a.t));
  (inc.anchors||[]).forEach(a => { if (a.custom && !haveA.has(a.t)) out.anchors.push(a); });
  return out;
}
