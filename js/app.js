/* מפנה מקום · 1% ביום — הלוגיקה והמסכים.
   כל פעולה כאן עובדת באמת: אין כפתורי דמה. */

/* ───────── עזרים ───────── */
const $  = (s,r) => (r||document).querySelector(s);
const $$ = (s,r) => Array.from((r||document).querySelectorAll(s));

function esc(s){
  return String(s==null?'':s)
    .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
    .replace(/"/g,'&quot;').replace(/'/g,'&#39;');
}
let toastT = null;
function toast(msg, ms){
  const t = $('#toast');
  t.textContent = msg; t.hidden = false;
  clearTimeout(toastT);
  toastT = setTimeout(() => { t.hidden = true; }, ms || 2600);
}
function buzz(p){
  try { if (navigator.vibrate) navigator.vibrate(p || 18); } catch(e){}
}
function notify(title, body){
  try {
    if ('Notification' in window && Notification.permission === 'granted'){
      new Notification(title, { body: body||'', icon:'icons/icon-192.png', badge:'icons/icon-192.png', tag:'mefane', renotify:true });
    }
  } catch(e){}
}
function mmss(ms){
  if (ms < 0) ms = 0;
  const s = Math.ceil(ms/1000);
  return Math.floor(s/60) + ':' + String(s%60).padStart(2,'0');
}
function heDate(d){
  try {
    return new Intl.DateTimeFormat('he-IL',{weekday:'long',day:'numeric',month:'long'}).format(d||new Date());
  } catch(e){ return dayKey(d); }
}
function shortDate(s){
  if (!s) return '';
  const [y,m,d] = s.split('-');
  return d + '.' + m;
}
function pick(arr, seed){
  if (!arr.length) return '';
  const n = seed==null ? Math.floor(Math.random()*arr.length) : seed;
  return arr[((n % arr.length)+arr.length)%arr.length];
}
function greet(){
  const h = new Date().getHours();
  if (h < 5)  return 'לילה טוב';
  if (h < 11) return 'בוקר טוב';
  if (h < 15) return 'צוהריים טובים';
  if (h < 18) return 'אחר צוהריים טובים';
  if (h < 22) return 'ערב טוב';
  return 'לילה טוב';
}
function bar(pct, rose){
  return '<div class="bar'+(rose?' rose':'')+'"><i style="width:'+Math.max(0,Math.min(100,pct))+'%"></i></div>';
}

/* ───────── ניווט ───────── */
let route = 'home';
let view  = {};          // מצב מקומי לכל מסך (לא נשמר)
const TABS = { home:'home', plan:'plan', scan:'plan', maybebox:'maybebox', wins:'wins' };

let depth = 0;                 // כמה מסכים נכנסנו פנימה, כדי שחזרה לא תצא מהאפליקציה

function go(to, opts, replace){
  if (!SCREENS[to]) to = 'home';
  route = to; view = opts || {};
  sheetClose();
  const st = { route, view, depth: replace ? depth : depth+1 };
  if (replace) history.replaceState(st, '', '#/'+to);
  else { history.pushState(st, '', '#/'+to); depth++; }
  render();
  window.scrollTo(0,0);
}
function goBack(){
  if (!$('#sheet').hidden){ sheetClose(); return; }
  if (depth > 0) history.back();
  else go('home', {}, true);
}
window.addEventListener('popstate', (e) => {
  const st = e.state;
  if (st && st.route && SCREENS[st.route]){
    route = st.route; view = st.view || {}; depth = st.depth || 0;
  } else {
    const t = (location.hash||'').replace('#/','') || 'home';
    route = SCREENS[t] ? t : 'home'; view = {}; depth = 0;
  }
  sheetClose();
  render();
  window.scrollTo(0,0);
});

/* ───────── מנוע התצוגה ───────── */
function render(){
  const f = SCREENS[route] || SCREENS.home;
  $('#app').innerHTML = '<div class="scr">' + f() + '</div>';
  $$('.tab').forEach(b => b.setAttribute('aria-current', String(TABS[route] === b.dataset.tab)));
  $('#backbtn').hidden = (route === 'home');
  hydratePhotos($('#app'));
  if (S.active && (S.active.phase==='prep'||S.active.phase==='work'||S.active.phase==='close')) paintClock();
  if (view.focus){ const el = $('#'+view.focus); if (el) el.focus(); }
}
function hydratePhotos(root){
  $$('img[data-ph]', root).forEach(async img => {
    const b = await photoGet(img.dataset.ph);
    if (b) img.src = URL.createObjectURL(b);
  });
}

/* ───────── באנרים של תזכורת ───────── */
function timePassed(hhmm){
  const [h,m] = String(hhmm||'09:00').split(':').map(Number);
  const n = new Date();
  return (n.getHours()*60 + n.getMinutes()) >= (h*60 + m);
}
function banners(){
  const out = [], ln = S.prefs.lastNotified || (S.prefs.lastNotified = {});
  const t = today();
  if (S.prefs.daily.on && timePassed(S.prefs.daily.time) && ln.daily !== t && !logDay().closed){
    out.push({ id:'daily', text: pick(DATA.reminderTexts, new Date().getDate()), to:'five', cta:'חמש דקות' });
  }
  if (S.prefs.weekly.on && new Date().getDay() === Number(S.prefs.weekly.day) &&
      timePassed(S.prefs.weekly.time) && ln.weekly !== weekKey()){
    out.push({ id:'weekly', text:'תזכורת שבועית: להוציא את שקית התרומה מהבית.', to:'wins', cta:'יצאה' });
  }
  const due = S.maybeBox.filter(m => m.status==='in' && m.reviewAt && m.reviewAt <= t).length;
  if (S.prefs.maybeChk.on && due && ln.maybe !== t){
    out.push({ id:'maybe', text:'יש '+due+' חפצים בקופסת ההתלבטות שהגיע תאריך הבדיקה שלהם.', to:'maybebox', cta:'לבדוק' });
  }
  return out;
}
function bannersHTML(){
  return banners().map(b =>
    '<div class="banner"><div class="bt">'+esc(b.text)+'</div>'+
    '<button class="link" data-act="go" data-to="'+b.id+'" data-goto="'+esc(b.to)+'" data-ban="'+b.id+'">'+esc(b.cta)+'</button>'+
    '<button data-act="ban-x" data-id="'+b.id+'" aria-label="סגירה">×</button></div>'
  ).join('');
}
function banDismiss(id){
  S.prefs.lastNotified[id] = (id==='weekly') ? weekKey() : today();
  save();
}

/* ───────── לוח הקיצורים בבית ─────────
   כל מה שהיה קבור בגלריית "עוד" יושב כאן, בסגנון הכפתורים של מרכז הפיקוד:
   כרטיס לבן, כותרת, שורת הסבר, ותג מספר רק כשבאמת מחכה משהו. */
function hubHTML(){
  const st   = planStats();
  const t0   = today();
  const mb   = S.maybeBox.filter(m => m.status === 'in');
  const mbDue= mb.filter(m => m.reviewAt && m.reviewAt <= t0).length;
  const sale = S.sale.filter(s => s.status === 'open');
  const saleLate = sale.filter(s => s.publishBy && s.publishBy < t0).length;
  const hDaily = DATA.habits.filter(h => h.freq === 'daily' && habitUnlocked(h));
  const hOpen  = hDaily.filter(h => !habitChecked(h)).length;
  const full   = S.containers.filter(c => c.capacity && c.used >= c.capacity).length;
  const rooms  = S.rooms.length;
  const rel    = S.wins.released || 0;

  const b  = (n, calm) => n ? '<span class="bdg'+(calm?' calm':'')+'">'+n+'</span>' : '';
  const it = (to, cls, title, sub, bdg) =>
    '<button class="'+cls+'" data-act="go" data-to="'+to+'">'+
    '<div class="ht">'+title+(bdg||'')+'</div><div class="hs">'+sub+'</div></button>';

  let h = '<div class="hub-h"><h2>הכול כאן</h2><span>בלחיצה אחת, בלי לחפש</span></div>';
  h += '<div class="hub">';

  // תוכנית הפינוי ברוחב מלא, עם מד ההתקדמות בתוכה
  h += '<button class="wide plan-hub" data-act="go" data-to="plan">'+
       '<div class="meter-top"><span class="ht">תוכנית הפינוי</span>'+
       '<span class="meter-n">'+st.pct+'%</span></div>'+bar(st.pct)+
       '<div class="hs">'+st.done+' מתוך '+st.total+' יחידות עבודה'+
       (st.doing ? (' · '+st.doing+' בתהליך') : '')+'</div></button>';

  h += it('scan', 'cool', 'סריקת חדר',
          rooms ? ('נסרקו '+rooms+' חדרים · להוסיף עוד') : 'צילום ← חלוקה מדויקת ליחידות',
          b(rooms, true));

  h += it('maybebox', '', 'קופסת ההתלבטות',
          mb.length ? (mb.length+' חפצים שומרים מקום'+(mbDue ? (' · '+mbDue+' לבדיקה') : ''))
                    : 'מה שעוד לא הוכרע מחכה כאן',
          b(mbDue));

  h += it('containers', '', 'עקרון המכל',
          S.containers.length ? (S.containers.length+' מכלים'+(full ? (' · '+full+' מלאים') : ''))
                              : 'כמה מקום הקצבתי לכל קטגוריה',
          b(full));

  h += it('habits', '', 'שומרת על מה שהשגתי',
          hDaily.length ? (hOpen ? (hOpen+' הרגלים מחכים להיום') : 'הכול מסומן להיום')
                        : 'ייפתחו לפי מה שכבר פונה',
          b(hOpen, true));

  h += it('wins', '', 'ההצלחות שלי',
          rel ? ('שוחררו '+rel+' חפצים מהבית') : 'מה כבר שוחרר, נתרם ויצא מהבית',
          b(rel, true));

  h += it('sale', '', 'אזור המכירה',
          sale.length ? (sale.length+' מתוך 5 פריטים'+(saleLate ? ' · עבר התאריך' : ''))
                      : 'עד חמישה פריטים, עם תאריך יעד',
          b(saleLate));

  h += it('anchors', '', 'משפטי העוגן שלי',
          'מה שאני אומרת לעצמי כשקשה', '');

  h += it('reminders', '', 'תזכורות וליווי',
          'שעה, נוסח והתראות', '');

  h += '</div>';
  return h;
}

/* ───────── המסכים ───────── */
const SCREENS = {};

/* ===== 1 · הבית שלי ===== */
SCREENS.home = function(){
  const d  = logDay();
  const a  = anchorOfDay();
  const nx = nextTask();
  let h = '';

  h += bannersHTML();
  h += '<div class="hello">'+esc(greet())+', <b>'+esc(S.profile.name)+'</b></div>';
  h += '<div class="today">'+esc(heDate())+'</div>';

  h += '<div class="anchor"><p>'+esc(a.t)+'</p>'+
       '<button class="again" data-act="anchor-next">משפט אחר</button></div>';

  if (S.active){
    const ph = { ready:'מחכה שתתחילי', prep:'בשלב ההכנה', work:'בשלב הפינוי', close:'בשלב הסגירה' }[S.active.phase] || '';
    h += '<div class="next-card"><div class="next-k">יחידת עבודה פתוחה · '+esc(ph)+'</div>'+
         '<div class="next-t">'+esc(S.active.area.title||'אזור קטן אחד')+'</div>'+
         '<div class="next-w">הטיימר ממשיך לפי זמן אמיתי, גם כשהמסך כבוי.</div>'+
         '<button class="btn" data-act="go" data-to="session">לחזור ליחידה</button></div>';
  } else if (d.closed){
    h += '<div class="next-card"><div class="next-k">סיימת להיום</div>'+
         '<div class="next-t">זה האחוז של היום.</div>'+
         '<div class="next-w">'+(d.units?('יחידות עבודה היום: '+d.units+'. '):'')+
         (d.five?('חמש דקות: '+d.five+'. '):'')+'מה שנשאר, יחכה למחר.</div>'+
         '<button class="btn ghost" data-act="day-undo">בכל זאת אני רוצה להמשיך</button></div>';
  } else if (nx){
    h += '<div class="next-card"><div class="next-k">המשימה הבאה המומלצת</div>'+
         '<div class="next-t">'+esc(nx.it.t)+'</div>'+
         '<div class="next-w">'+esc(nx.st.title.replace(/^שלב \S+ · /,''))+
         (nx.it.status==='doing' ? ' · בתהליך' : '')+'</div>'+
         '<button class="btn" data-act="sess-new" data-stage="'+nx.st.id+'" data-item="'+nx.it.id+'">מתחילה את האחוז שלי</button>'+
         '<div class="linkrow" style="margin-top:14px;margin-bottom:0">'+
         '<button class="link" data-act="skip-task" data-id="'+nx.it.id+'">משימה אחרת</button>'+
         '<button class="link" data-act="go" data-to="plan">כל התוכנית</button></div></div>';
  } else {
    h += '<div class="next-card"><div class="next-k">התוכנית</div>'+
         '<div class="next-t">סיימת את כל מה שבתוכנית.</div>'+
         '<div class="next-w">אפשר להוסיף אזורים חדשים, או לעבור לשמירה על מה שהשגת.</div>'+
         '<button class="btn ghost" data-act="go" data-to="habits">שומרת על מה שהשגתי</button></div>';
  }

  h += '<div class="btn-row">'+
       '<button class="btn rose" data-act="go" data-to="release">קשה לי לשחרר</button>'+
       '<button class="btn ghost" data-act="go" data-to="five">יש לי רק 5 דקות</button></div>';

  h += hubHTML();

  if (!d.closed && !S.active)
    h += '<button class="btn quiet" data-act="day-done" style="margin-bottom:22px">סיימתי להיום</button>';

  h += '<div class="linkrow">'+
       '<button class="link" data-act="go" data-to="principles">העקרונות שלי</button>'+
       '<button class="link" data-act="go" data-to="backup">גיבוי ופרטיות</button></div>';

  h += '<div class="quote">'+esc(DATA.central)+'</div>';
  return h;
};

/* ===== 2 · הכנה, טיימר וסגירה ===== */
SCREENS.session = function(){
  const a = S.active;
  if (!a) return sessionNew();
  if (a.phase === 'ready')  return sessionReady(a);
  if (a.phase === 'close')  return sessionClose(a);
  return sessionRun(a);
};

function sessionNew(){
  const nx = nextTask();
  let h = '<h1 class="h-page">יחידת עבודה</h1>'+
          '<p class="sub-page">אזור קטן אחד. מתחילות ומסיימות אותו, ולא פותחות שום דבר נוסף.</p>';
  h += '<div class="card"><div class="card-k">על מה אני עובדת</div>'+
       '<label class="f"><span>מגירה, מדף או אזור קטן אחד</span>'+
       '<input type="text" id="area" value="'+esc(nx?nx.it.t:'')+'" placeholder="למשל: המגירה העליונה בשידה"></label>'+
       '<div class="card-k">אורך היחידה</div><div class="pill-row">'+
       Object.keys(DATA.routes).map(m =>
         '<button class="pill" data-act="route-pick" data-min="'+m+'" aria-pressed="'+(String(view.route||30)===m)+'">'+esc(DATA.routes[m].label)+'</button>'
       ).join('')+'</div>'+
       '<div class="next-w">'+routeBreak(view.route||30)+'</div>'+
       '<button class="btn" data-act="sess-create" data-stage="'+(nx?nx.st.id:'')+'" data-item="'+(nx?nx.it.id:'')+'">לרשימת ההכנה</button>'+
       '</div>';
  h += '<button class="btn quiet" data-act="back">חזרה</button>';
  return h;
}
function routeBreak(min){
  const p = DATA.routes[min].parts;
  return p[0]+' דקות הכנה · '+p[1]+' דקות פינוי וקבלת החלטות · '+p[2]+' דקות סגירה';
}

function sessionReady(a){
  let h = '<h1 class="h-page">הכנה למשימה</h1>'+
          '<p class="sub-page">אזור קטן אחד. מתחילות ומסיימות אותו, ולא פותחות שום דבר נוסף.</p>';
  h += '<div class="card"><div class="card-k">על מה אני עובדת</div>'+
       '<label class="f" style="margin-bottom:16px"><span>מגירה, מדף או אזור קטן אחד</span>'+
       '<input type="text" data-chg="area" value="'+esc(a.area.title||'')+'" placeholder="למשל: המגירה העליונה בשידה"></label>'+
       '<div class="card-k">אורך היחידה</div><div class="pill-row">'+
       Object.keys(DATA.routes).map(m =>
         '<button class="pill" data-act="route-pick" data-min="'+m+'" aria-pressed="'+(String(a.route)===m)+'">'+esc(DATA.routes[m].label)+'</button>'
       ).join('')+'</div>'+
       '<div class="next-w" style="margin:0">'+routeBreak(a.route)+'</div></div>';
  h += '<div class="card"><div class="card-k">לפני שמתחילות</div><ul class="checks">'+
       DATA.prepChecks.map((t,i) =>
         '<li><button class="check" data-act="prep-tog" data-i="'+i+'" aria-checked="'+(!!a.prep[i])+'" role="checkbox">'+
         '<span class="box">✓</span><span class="lbl">'+esc(t)+'</span></button></li>').join('')+
       '</ul>';
  h += '<div class="btn-row" style="margin-top:14px">'+
       '<button class="btn ghost sm" data-act="prep-reset">איפוס הרשימה</button>'+
       '<button class="btn ghost sm" data-act="photo-pick" data-k="before">'+(a.before?'תמונת לפני נשמרה':'צילום לפני')+'</button>'+
       '</div>';
  if (a.before) h += '<div class="shot"><img data-ph="'+esc(a.before)+'" alt="לפני"><div class="next-w" style="margin:0">תמונת הלפני נשמרה במכשיר שלך בלבד.</div></div>';
  h += '</div>';
  h += '<button class="btn" data-act="sess-start">מתחילה את הטיימר</button>';
  h += '<button class="btn quiet" data-act="sess-cancel" style="margin-top:12px">לבטל את היחידה</button>';
  return h;
}

function sessionRun(a){
  const names = { prep:'שלב ההכנה', work:'שלב הפינוי וקבלת ההחלטות' };
  let h = '<div class="timer-wrap"><div class="phase-k">'+esc(names[a.phase])+'</div>'+
          '<div class="clock" id="clock">--:--</div>'+
          '<div class="phase-note" id="pnote"></div>'+
          '<div class="ring" id="ring">'+a.parts.map(()=> '<i></i>').join('')+'</div></div>';

  if (a.phase === 'prep'){
    h += '<div class="card"><div class="card-k">רשימת ההכנה</div><ul class="checks">'+
         DATA.prepChecks.map((t,i) =>
           '<li><button class="check" data-act="prep-tog" data-i="'+i+'" aria-checked="'+(!!a.prep[i])+'" role="checkbox">'+
           '<span class="box">✓</span><span class="lbl">'+esc(t)+'</span></button></li>').join('')+'</ul></div>';
    h += '<button class="btn" data-act="sess-phase" data-to="work">אני מוכנה, לעבור לפינוי</button>';
  } else {
    h += '<div class="nudge" id="nudge"></div>';
    h += '<div class="card"><div class="card-k">אני מתקדמת</div>'+
         (S.prefs.countItems ? counterRow('חפצים ששחררתי', a.released, 'sess-cnt', 'released') : '')+
         counterRow('חפצים שקיבלו כתובת', a.addressed, 'sess-cnt', 'addressed')+
         '</div>';
    h += '<div class="btn-row">'+
         '<button class="btn rose" data-act="go" data-to="release">קשה לי לשחרר</button>'+
         '<button class="btn ghost" data-act="sess-add5">עוד 5 דקות</button></div>';
    h += '<button class="btn quiet" data-act="sess-phase" data-to="close">לעבור לסגירה עכשיו</button>';
  }
  h += '<button class="btn quiet" data-act="sess-cancel" style="margin-top:12px">לעצור ולמחוק את היחידה</button>';
  return h;
}

function sessionClose(a){
  let h = '<div class="timer-wrap"><div class="phase-k">שלב הסגירה</div>'+
          '<div class="clock close" id="clock">--:--</div>'+
          '<div class="phase-note" id="pnote"></div></div>';
  h += '<div class="big-note">עכשיו סוגרות את המשימה.<br>לא פותחות שום דבר חדש.</div>';
  h += '<div class="card"><div class="card-k">סגירה</div><ul class="checks">'+
       DATA.closeChecks.map((t,i) =>
         '<li><button class="check" data-act="close-tog" data-i="'+i+'" aria-checked="'+(!!a.close[i])+'" role="checkbox">'+
         '<span class="box">✓</span><span class="lbl">'+esc(t)+'</span></button></li>').join('')+'</ul>';
  h += '<div class="btn-row" style="margin-top:14px">'+
       '<button class="btn ghost sm" data-act="photo-pick" data-k="after">'+(a.after?'תמונת אחרי נשמרה':'צילום אחרי')+'</button>'+
       '</div>';
  if (a.after) h += '<div class="shot"><img data-ph="'+esc(a.after)+'" alt="אחרי"></div>';
  h += '</div>';
  h += '<div class="card"><label class="f" style="margin:0"><span>איך אני מרגישה אחרי המשימה? (לא חייבת)</span>'+
       '<textarea id="feeling" data-chg="feeling" placeholder="שורה אחת, מה שבא">'+esc(a.feeling||'')+'</textarea></label></div>';
  h += '<div class="card"><div class="card-k">האזור הזה</div>'+
       '<div class="btn-row"><button class="btn" data-act="sess-finish" data-mark="done">הושלם</button>'+
       '<button class="btn ghost" data-act="sess-finish" data-mark="doing">בתהליך</button></div>'+
       '<button class="btn quiet" data-act="sess-finish" data-mark="none">לסיים בלי לסמן</button></div>';
  return h;
}

function counterRow(label, val, act, k){
  return '<div class="counter"><span class="cn">'+esc(label)+'</span><span class="cv">'+
         '<button class="mini" data-act="'+act+'" data-k="'+k+'" data-d="-1" aria-label="פחות">−</button>'+
         '<b>'+val+'</b>'+
         '<button class="mini" data-act="'+act+'" data-k="'+k+'" data-d="1" aria-label="עוד">+</button>'+
         '</span></div>';
}

/* ===== מסך הסיום ===== */
SCREENS.done = function(){
  const p = view.praise || pick(DATA.praise);
  const d = logDay();
  let h = '<div class="anchor" style="margin-top:20px"><p>'+esc(p)+'</p></div>';
  h += '<div class="card tealish"><h3>'+esc(DATA.stopNote.split('.')[0])+'.</h3>'+
       '<p style="margin:0;color:var(--ink-2)">'+esc(DATA.stopNote.split('. ').slice(1).join('. '))+'</p></div>';
  h += '<div class="stats">'+
       '<div class="stat"><b>'+d.units+'</b><span>יחידות עבודה היום</span></div>'+
       '<div class="stat rose"><b>'+(d.items||0)+'</b><span>חפצים ששוחררו היום</span></div></div>';
  h += '<button class="btn" data-act="day-done">סיימתי להיום</button>';
  h += '<button class="btn quiet" data-act="go" data-to="home" style="margin-top:12px">חזרה לבית שלי</button>';
  h += '<div class="quote">'+esc(DATA.central)+'</div>';
  return h;
};

/* ===== 3 · קשה לי לשחרר ===== */
SCREENS.release = function(){
  if (view.obj) return releaseOne(DATA.objections.find(o => o.id === view.obj));
  let h = '<h1 class="h-page">קשה לי לשחרר</h1>'+
          '<p class="sub-page">מה מקשה עלייך לשחרר את החפץ הזה?</p>';
  h += '<div class="card" style="padding:12px">'+
       DATA.objections.map(o =>
         '<div class="row"><button class="grow t" data-act="obj" data-id="'+o.id+'" style="text-align:right">'+esc(o.t)+'</button>'+
         '<span class="tag">›</span></div>').join('')+
       '</div>';
  h += '<button class="btn quiet" data-act="back">חזרה</button>';
  return h;
};
function releaseOne(o){
  if (!o) return SCREENS.home();
  let h = '<h1 class="h-page">'+esc(o.t)+'</h1>';
  if (o.anchors.length){
    h += '<div class="card tealish"><div class="card-k">משפטי עוגן</div>'+
         o.anchors.map(a => '<p style="font-size:18px;line-height:1.55;margin:0 0 .6em">'+esc(a)+'</p>').join('')+
         '</div>';
  }
  if (o.qs.length){
    h += '<div class="card"><div class="card-k">שאלות מנחות</div>'+
         o.qs.map(q => '<p style="margin:0 0 .6em;color:var(--ink-2)">'+esc(q)+'</p>').join('')+'</div>';
  }
  if (o.extra){
    h += '<div class="card rosish"><h3 style="color:var(--rose-deep)">'+esc(o.extra.t)+'</h3>'+
         '<p style="margin:0;color:var(--ink-2)">'+esc(o.extra.b)+'</p>'+
         (o.extra.to ? '<button class="btn ghost sm" style="margin-top:14px" data-act="go" data-to="'+esc(o.extra.to)+'">לפתוח</button>' : '')+
         '</div>';
  }
  h += '<div class="card"><div class="card-k">ההחלטה שלי לחפץ הזה</div>'+
       '<label class="f"><span>שם החפץ (לא חייבת)</span><input type="text" id="itemname" placeholder="למשל: המיקסר הקטן"></label>'+
       DATA.decisions.map(d =>
         '<button class="btn '+(d.id==='keep'?'ghost':(d.id==='maybe'?'ghost':''))+'" style="margin-bottom:10px" data-act="decide" data-d="'+d.id+'" data-obj="'+o.id+'">'+esc(d.t)+'</button>'
       ).join('')+'</div>';
  h += '<button class="btn quiet" data-act="go" data-to="release">להתנגדות אחרת</button>';
  return h;
}

/* ===== 4 · עקרון המכל ===== */
SCREENS.containers = function(){
  let h = '<h1 class="h-page">עקרון המכל</h1>'+
          '<p class="sub-page">אני מחליטה כמה מקום אני מוכנה להקדיש לקטגוריה, ואז בוחרת את החפצים החשובים לי ביותר בתוך המקום הזה. כשהמכל מתמלא, אני בוחרת מה חשוב לי יותר, במקום להגדיל את המכל.</p>';

  if (!S.containers.length){
    h += '<div class="empty">עוד לא הגדרת מכלים.<br>אפשר להתחיל מאחת ההצעות למטה, או להגדיר מכל משלך.</div>';
  }
  S.containers.forEach(c => {
    const pct = c.capacity ? Math.round((c.used / c.capacity) * 100) : 0;
    const full = c.capacity && c.used >= c.capacity;
    h += '<div class="card">'+
      '<div class="row" style="padding-top:0"><div class="grow"><div class="t">'+esc(c.name)+'</div>'+
      '<div class="s">'+esc(c.limitText||'')+'</div></div>'+
      '<button class="link" data-act="cont-del" data-id="'+c.id+'">מחיקה</button></div>'+
      bar(pct, full)+
      '<div class="counter" style="border:0"><span class="cn">תפוס '+c.used+' מתוך '+c.capacity+'</span><span class="cv">'+
      '<button class="mini" data-act="cont-used" data-id="'+c.id+'" data-d="-1" aria-label="פחות">−</button>'+
      '<b>'+c.used+'</b>'+
      '<button class="mini" data-act="cont-used" data-id="'+c.id+'" data-d="1" aria-label="עוד">+</button></span></div>'+
      (full ? '<div class="nudge" style="margin:8px 0 0">המכל מלא. מה חשוב לי יותר ממה שכבר בתוכו?</div>' : '')+
      (c.photo ? '<div class="shot" style="margin:12px 0 0"><img data-ph="'+esc(c.photo)+'" alt="'+esc(c.name)+'"></div>' : '')+
      '<div class="btn-row" style="margin:14px 0 0">'+
      '<button class="btn ghost sm" data-act="cont-photo" data-id="'+c.id+'">'+(c.photo?'תמונה אחרת':'להוסיף תמונה')+'</button>'+
      '<button class="btn ghost sm" data-act="cont-edit" data-id="'+c.id+'">לערוך</button></div>'+
      (c.note ? '<p class="s" style="margin:12px 0 0;color:var(--grey)">'+esc(c.note)+'</p>' : '')+
      '</div>';
  });

  h += '<details class="fold"><summary>להוסיף מכל<span class="fold-n">הצעות ומכל חופשי</span></summary><div class="inner">'+
       '<div class="pill-row">'+DATA.containerPresets.map((p,i) =>
         '<button class="pill" data-act="cont-preset" data-i="'+i+'">'+esc(p.name)+'</button>').join('')+'</div>'+
       '<label class="f"><span>שם המכל</span><input type="text" id="cn" placeholder="למשל: צעיפים"></label>'+
       '<label class="f"><span>הגבול שקבעתי</span><input type="text" id="cl" placeholder="למשל: מגירה אחת"></label>'+
       '<label class="f"><span>כמה פריטים או יחידות נכנסים</span><input type="number" id="cc" min="1" value="1" inputmode="numeric"></label>'+
       '<label class="f"><span>הערה (לא חייבת)</span><input type="text" id="cnote" placeholder=""></label>'+
       '<button class="btn" data-act="cont-add">להוסיף מכל</button></div></details>';
  h += '<button class="btn quiet" data-act="back">חזרה</button>';
  return h;
};

/* ===== 5 · קופסת ההתלבטות ===== */
SCREENS.maybebox = function(){
  const t = today();
  const inBox = S.maybeBox.filter(m => m.status === 'in');
  const dueNow = inBox.filter(m => m.reviewAt && m.reviewAt <= t);
  const later  = inBox.filter(m => !(m.reviewAt && m.reviewAt <= t));
  const closed = S.maybeBox.filter(m => m.status !== 'in');

  let h = '<h1 class="h-page">קופסת ההתלבטות</h1>'+
          '<p class="sub-page">קופסה פיזית אחת בבית. כאן רק הרשימה שלה, כדי שלא תצטרכי לפתוח אותה.</p>';

  if (dueNow.length){
    h += '<div class="card tealish"><div class="card-k">הגיע תאריך הבדיקה</div>'+
         dueNow.map(mbRow).join('')+'</div>';
  }
  h += '<div class="card"><div class="card-k">בקופסה עכשיו · '+inBox.length+' חפצים</div>'+
       (later.length ? later.map(mbRow).join('') : (dueNow.length ? '' : '<div class="empty" style="border:0;padding:14px 0">הקופסה ריקה. זה בסדר גמור.</div>'))+
       '</div>';

  h += '<details class="fold"><summary>להוסיף חפץ לקופסה<span class="fold-n">שם, סיבה ותאריך בדיקה</span></summary><div class="inner">'+
       '<label class="f"><span>מה החפץ</span><input type="text" id="mname" placeholder="למשל: שמלה כחולה"></label>'+
       '<label class="f"><span>מה ההתלבטות</span><input type="text" id="mreason" placeholder="למשל: אולי אחזור ללבוש"></label>'+
       '<label class="f"><span>תאריך בדיקה מחדש</span><input type="date" id="mdate" value="'+addMonths(null,3)+'"></label>'+
       '<div class="pill-row"><button class="pill" data-act="mb-season" data-m="3" aria-pressed="true">3 חודשים</button>'+
       '<button class="pill" data-act="mb-season" data-m="6">6 חודשים (עונתי)</button>'+
       '<button class="pill" data-act="mb-season" data-m="12">שנה</button></div>'+
       '<button class="btn ghost sm" style="margin-bottom:12px" data-act="mb-photo">'+(view.mbPhoto?'התמונה נשמרה':'לצלם את החפץ')+'</button>'+
       '<button class="btn" data-act="mb-add">להוסיף לקופסה</button></div></details>';

  h += '<details class="fold"><summary>הכללים של הקופסה<span class="fold-n">6 כללים</span></summary><div class="inner">'+
       DATA.maybeRules.map(r => '<p style="margin:0 0 .6em;color:var(--ink-2)">'+esc(r)+'</p>').join('')+'</div></details>';

  if (closed.length){
    h += '<details class="fold"><summary>היסטוריה<span class="fold-n">'+closed.length+' חפצים שהוכרעו</span></summary><div class="inner">'+
         closed.slice().reverse().map(m =>
           '<div class="row"><div class="grow"><div class="t">'+esc(m.name)+'</div>'+
           '<div class="s">'+esc({needed:'נזקקתי לו',given:'מסרתי',kept:'בחרתי לשמור'}[m.status]||'')+
           (m.decidedAt?(' · '+shortDate(m.decidedAt)):'')+'</div></div>'+
           '<button class="link" data-act="mb-del" data-id="'+m.id+'">מחיקה</button></div>').join('')+
         '</div></details>';
  }
  h += '<button class="btn quiet" data-act="back">חזרה</button>';
  return h;
};
function mbRow(m){
  const t = today();
  const due = m.reviewAt && m.reviewAt <= t;
  return '<div class="row"><div class="grow">'+
    '<div class="t">'+esc(m.name)+'</div>'+
    '<div class="s">'+(m.reason?esc(m.reason)+' · ':'')+'נכנס '+shortDate(m.enteredAt)+
    (m.reviewAt?(' · בדיקה '+shortDate(m.reviewAt)):'')+'</div>'+
    (m.photo?'<div class="shot" style="margin:8px 0 0"><img data-ph="'+esc(m.photo)+'" alt=""></div>':'')+
    '<div class="btn-row" style="margin:10px 0 0">'+
    '<button class="btn ghost sm" data-act="mb-set" data-id="'+m.id+'" data-s="needed">נזקקתי לו</button>'+
    '<button class="btn ghost sm" data-act="mb-set" data-id="'+m.id+'" data-s="given">מסרתי</button>'+
    '</div><div class="btn-row" style="margin:0">'+
    '<button class="btn ghost sm" data-act="mb-set" data-id="'+m.id+'" data-s="kept">בחרתי לשמור</button>'+
    '<button class="btn ghost sm" data-act="mb-extend" data-id="'+m.id+'">להאריך ב-3 חודשים</button>'+
    '</div></div>'+(due?'<span class="tag ready">לבדיקה</span>':'')+'</div>';
}

/* ===== 6 · תוכנית הפינוי ===== */
SCREENS.plan = function(){
  const st = planStats();
  let h = '<h1 class="h-page">תוכנית הפינוי שלי</h1>'+
          '<p class="sub-page">אין תאריכי יעד ואין פיגורים. אפשר להוסיף, לערוך, לפצל ולשנות סדר.</p>';
  h += '<div class="card"><div class="meter-top"><span class="card-k" style="margin:0">סך הכול</span>'+
       '<span class="meter-n">'+st.pct+'%</span></div>'+bar(st.pct)+'</div>';

  S.plan.forEach((s,si) => {
    const ss = stageStats(s);
    h += '<details class="fold"'+(view.open===s.id?' open':'')+'><summary>'+esc(s.title)+
         '<span class="fold-n">'+ss.pct+'%</span></summary><div class="inner">'+
         bar(ss.pct)+'<div class="next-w" style="margin:8px 0 10px">'+ss.done+' מתוך '+ss.total+
         (ss.doing?(' · '+ss.doing+' בתהליך'):'')+'</div>';
    s.items.forEach((i,ii) => {
      h += '<div class="row"><div class="grow">'+
        '<button class="t" data-act="item-cycle" data-s="'+s.id+'" data-i="'+i.id+'" style="text-align:right;width:100%">'+
        esc(i.t)+'</button>'+
        (i.note?'<div class="s">'+esc(i.note)+'</div>':'')+'</div>'+
        '<span class="tag '+(i.status==='done'?'done':(i.status==='doing'?'doing':''))+'">'+
        ({todo:'טרם',doing:'בתהליך',done:'הושלם'}[i.status])+'</span>'+
        '<button class="link" data-act="item-menu" data-s="'+s.id+'" data-i="'+i.id+'">⋯</button></div>';
      if (view.menu === i.id){
        h += '<div class="card plain" style="margin:6px 0 12px">'+
          '<div class="btn-row"><button class="btn ghost sm" data-act="item-up" data-s="'+s.id+'" data-i="'+i.id+'"'+(ii===0?' disabled':'')+'>למעלה</button>'+
          '<button class="btn ghost sm" data-act="item-down" data-s="'+s.id+'" data-i="'+i.id+'"'+(ii===s.items.length-1?' disabled':'')+'>למטה</button></div>'+
          '<div class="btn-row"><button class="btn ghost sm" data-act="item-rename" data-s="'+s.id+'" data-i="'+i.id+'">שינוי שם</button>'+
          '<button class="btn ghost sm" data-act="item-split" data-s="'+s.id+'" data-i="'+i.id+'">לפצל</button></div>'+
          '<div class="btn-row" style="margin:0"><button class="btn ghost sm" data-act="sess-new" data-stage="'+s.id+'" data-item="'+i.id+'">להתחיל יחידה</button>'+
          '<button class="btn ghost sm" data-act="item-del" data-s="'+s.id+'" data-i="'+i.id+'">מחיקה</button></div></div>';
      }
    });
    h += '<div class="btn-row" style="margin:14px 0 0">'+
         '<button class="btn ghost sm" data-act="item-add" data-s="'+s.id+'">להוסיף יחידה</button></div>';
    h += '</div></details>';
  });

  h += '<button class="btn ghost" style="margin:4px 0 14px" data-act="go" data-to="scan">לצלם חדר ולקבל חלוקה מדויקת</button>';
  h += '<details class="fold"><summary>להוסיף שלב<span class="fold-n">אזור חדש בבית</span></summary><div class="inner">'+
       '<label class="f"><span>שם השלב</span><input type="text" id="stname" placeholder="למשל: שלב שביעי · המרפסת"></label>'+
       '<button class="btn" data-act="stage-add">להוסיף</button></div></details>';
  h += '<div class="quote">לחיצה על שם היחידה מחליפה בין טרם, בתהליך והושלם.</div>';
  return h;
};

/* ===== 7 · יש לי רק חמש דקות ===== */
SCREENS.five = function(){
  const f = S.five;
  if (f && f.endsAt > Date.now()){
    return '<div class="timer-wrap"><div class="phase-k">חמש דקות</div>'+
      '<div class="clock" id="clock">--:--</div>'+
      '<div class="phase-note">'+esc(f.task)+'</div></div>'+
      '<div class="nudge">רק המשימה הזאת. לא מתחילות משהו נוסף.</div>'+
      '<button class="btn" data-act="five-done">סיימתי</button>'+
      '<button class="btn quiet" data-act="five-cancel" style="margin-top:12px">לעצור</button>';
  }
  const task = view.task || pick(DATA.fiveTasks, new Date().getMinutes());
  let h = '<h1 class="h-page">יש לי רק חמש דקות</h1>'+
          '<p class="sub-page">משימה אחת קטנה. גם זה נחשב.</p>';
  h += '<div class="next-card"><div class="next-k">המשימה</div>'+
       '<div class="next-t">'+esc(task)+'</div>'+
       '<div class="next-w">חמש דקות, טיימר אמיתי, ואז עוצרות.</div>'+
       '<button class="btn" data-act="five-start" data-task="'+esc(task)+'">להתחיל</button>'+
       '<div class="linkrow" style="margin:14px 0 0"><button class="link" data-act="five-other">משימה אחרת</button></div></div>';
  h += '<button class="btn quiet" data-act="back">חזרה</button>';
  return h;
};

/* ===== 8 · ההצלחות שלי ===== */
SCREENS.wins = function(){
  const w = S.wins, st = planStats();
  const units = Object.values(S.log).reduce((a,d)=>a+(d.units||0),0);
  const fives = Object.values(S.log).reduce((a,d)=>a+(d.five||0),0);
  const shots = S.sessions.filter(s => s.before || s.after);
  const feels = S.sessions.filter(s => s.feeling);

  let h = '<h1 class="h-page">ההצלחות שלי</h1>'+
          '<p class="sub-page">הכול מצטבר. יום שלא עבדת בו לא מוריד כלום.</p>';

  h += '<div class="stats">'+
    '<div class="stat"><b>'+st.done+'</b><span>משימות שהושלמו</span></div>'+
    '<div class="stat"><b>'+units+'</b><span>יחידות עבודה</span></div>'+
    (S.prefs.countItems ? '<div class="stat rose"><b>'+w.released+'</b><span>חפצים ששחררתי</span></div>' : '')+
    '<div class="stat"><b>'+w.bags+'</b><span>שקיות שיצאו מהבית</span></div>'+
    '<div class="stat"><b>'+w.drawers+'</b><span>מגירות ומדפים שהתפנו</span></div>'+
    '<div class="stat"><b>'+w.addressed+'</b><span>חפצים עם כתובת קבועה</span></div>'+
    '<div class="stat rose"><b>'+practiceDays()+'</b><span>ימים שתרגלתי</span></div>'+
    '<div class="stat"><b>'+fives+'</b><span>פעמים של חמש דקות</span></div>'+
    '</div>';

  h += '<div class="card"><div class="card-k">לעדכן בלחיצה</div>'+
    counterRow('שקית שיצאה מהבית', w.bags, 'win-cnt', 'bags')+
    counterRow('מגירה או מדף שהתפנו', w.drawers, 'win-cnt', 'drawers')+
    (S.prefs.countItems ? counterRow('חפצים ששחררתי', w.released, 'win-cnt', 'released') : '')+
    counterRow('חפצים שקיבלו כתובת', w.addressed, 'win-cnt', 'addressed')+
    '<div class="switch" role="switch" aria-checked="'+(!!S.prefs.countItems)+'" data-act="pref-tog" data-k="countItems" style="margin-top:6px">'+
    '<span>אני רוצה לספור חפצים</span><span class="sw"></span></div></div>';

  h += '<div class="card"><div class="card-k">הימים שתרגלתי בהם · 28 הימים האחרונים</div><div class="days">'+
       last28().map(d => '<i class="'+d.cls+'" title="'+d.k+'"></i>').join('')+
       '</div><div class="next-w" style="margin:12px 0 0">אין רצף ואין עונש על הפסקה.</div></div>';

  h += '<div class="card"><div class="card-k">התקדמות בכל אזור</div>'+
       S.plan.map(s => { const ss = stageStats(s);
         return '<div style="margin-bottom:14px"><div class="meter-top"><span class="t">'+
           esc(s.title.replace(/^שלב \S+ · /,''))+'</span><span class="s">'+ss.pct+'%</span></div>'+
           bar(ss.pct)+'</div>'; }).join('')+'</div>';

  if (shots.length){
    h += '<details class="fold"><summary>לפני ואחרי<span class="fold-n">'+shots.length+'</span></summary><div class="inner">'+
      shots.slice().reverse().map(s =>
        '<div style="margin-bottom:18px"><div class="s" style="margin-bottom:6px">'+esc(s.area||'')+' · '+shortDate(dayKey(s.startedAt))+'</div>'+
        '<div class="photos">'+
        (s.before?'<figure><img data-ph="'+esc(s.before)+'" alt="לפני"><figcaption>לפני</figcaption></figure>':'')+
        (s.after ?'<figure><img data-ph="'+esc(s.after)+'" alt="אחרי"><figcaption>אחרי</figcaption></figure>':'')+
        '</div></div>').join('')+'</div></details>';
  }
  if (feels.length){
    h += '<details class="fold"><summary>מה הרגשתי אחרי<span class="fold-n">'+feels.length+'</span></summary><div class="inner">'+
      feels.slice().reverse().map(s =>
        '<p style="margin:0 0 .9em"><span class="s">'+shortDate(dayKey(s.startedAt))+' · </span>'+esc(s.feeling)+'</p>').join('')+
      '</div></details>';
  }
  if (S.releaseLog.length){
    const n = {}; S.releaseLog.forEach(r => n[r.d] = (n[r.d]||0)+1);
    h += '<details class="fold"><summary>ההחלטות שקיבלתי<span class="fold-n">'+S.releaseLog.length+'</span></summary><div class="inner">'+
      DATA.decisions.map(d => '<div class="row"><span class="grow t">'+esc(d.t)+'</span><span class="tag">'+(n[d.id]||0)+'</span></div>').join('')+
      '</div></details>';
  }
  return h;
};
function last28(){
  const out = [];
  for (let i=27;i>=0;i--){
    const d = new Date(); d.setDate(d.getDate()-i);
    const k = dayKey(d), l = S.log[k];
    const score = l ? (l.units||0)*2 + (l.five||0) : 0;
    out.push({ k, cls: score>=2 ? 'on' : (score>0 ? 'some' : '') });
  }
  return out;
}

/* ===== 9 · שומרת על מה שהשגתי ===== */
SCREENS.habits = function(){
  const done = planStats().done;
  const open = DATA.habits.filter(habitUnlocked);
  const locked = DATA.habits.filter(h => !habitUnlocked(h));
  const daily = open.filter(h => h.freq==='daily');
  const weekly = open.filter(h => h.freq==='weekly');

  let h = '<h1 class="h-page">שומרת על מה שהשגתי</h1>'+
          '<p class="sub-page">ההרגלים נפתחים לפי מה שכבר פינית, לא הכול בבת אחת.</p>';

  h += '<div class="card"><div class="card-k">היום</div><ul class="checks">'+
    (daily.length ? daily.map(x =>
      '<li><button class="check" data-act="habit" data-id="'+x.id+'" aria-checked="'+habitChecked(x)+'" role="checkbox">'+
      '<span class="box">✓</span><span class="lbl">'+esc(x.t)+'</span></button></li>').join('')
      : '<li><div class="empty" style="border:0">עוד אין הרגלים יומיים פתוחים.</div></li>')+
    '</ul></div>';

  h += '<div class="card"><div class="card-k">השבוע</div><ul class="checks">'+
    (weekly.length ? weekly.map(x =>
      '<li><button class="check" data-act="habit" data-id="'+x.id+'" aria-checked="'+habitChecked(x)+'" role="checkbox">'+
      '<span class="box">✓</span><span class="lbl">'+esc(x.t)+'</span></button></li>').join('')
      : '<li><div class="empty" style="border:0">ההרגלים השבועיים ייפתחו אחרי יחידת העבודה הראשונה.</div></li>')+
    '</ul></div>';

  if (locked.length){
    h += '<details class="fold"><summary>הרגלים שייפתחו בהמשך<span class="fold-n">'+locked.length+'</span></summary><div class="inner">'+
      locked.map(x => '<div class="row"><span class="grow t" style="color:var(--grey)">'+esc(x.t)+'</span>'+
        '<span class="tag">אחרי '+x.unlock+' יחידות</span></div>').join('')+
      '<div class="next-w" style="margin:12px 0 0">סיימת עד כה '+done+' יחידות עבודה.</div></div></details>';
  }
  h += '<button class="btn quiet" data-act="back">חזרה</button>';
  return h;
};

/* ===== אזור המכירה ===== */
SCREENS.sale = function(){
  const act = S.sale.filter(s => s.status==='open');
  let h = '<h1 class="h-page">אזור המכירה</h1>'+
          '<p class="sub-page">עד חמישה פריטים. לכל אחד תאריך יעד לפרסום, ומה קורה אם לא נמכר.</p>';
  if (!act.length) h += '<div class="empty">אין פריטים שמחכים למכירה. זה מצב טוב.</div>';
  act.forEach(s => {
    const due = s.publishBy && s.publishBy <= today();
    h += '<div class="card"><div class="row" style="padding-top:0"><div class="grow">'+
      '<div class="t">'+esc(s.name)+'</div>'+
      '<div class="s">לפרסום עד '+shortDate(s.publishBy)+' · אם לא נמכר: '+esc(s.outcome)+'</div>'+
      '</div>'+(due?'<span class="tag ready">הגיע התאריך</span>':'')+'</div>'+
      '<div class="btn-row" style="margin:12px 0 0">'+
      '<button class="btn ghost sm" data-act="sale-set" data-id="'+s.id+'" data-s="sold">נמכר</button>'+
      '<button class="btn ghost sm" data-act="sale-set" data-id="'+s.id+'" data-s="fallback">'+esc(s.outcome)+'</button>'+
      '</div><div class="btn-row" style="margin:0">'+
      '<button class="btn ghost sm" data-act="sale-extend" data-id="'+s.id+'">לדחות בשבוע</button>'+
      '<button class="btn ghost sm" data-act="sale-del" data-id="'+s.id+'">מחיקה</button></div></div>';
  });
  if (act.length < 5){
    h += '<details class="fold" open><summary>להוסיף פריט<span class="fold-n">'+act.length+' מתוך 5</span></summary><div class="inner">'+
      '<label class="f"><span>מה הפריט</span><input type="text" id="sname" placeholder="למשל: עגלת תינוק"></label>'+
      '<label class="f"><span>תאריך יעד לפרסום</span><input type="date" id="sdate" value="'+addDays(null,7)+'"></label>'+
      '<label class="f"><span>אם לא נמכר עד אז</span><select id="sout">'+
      DATA.saleOutcomes.map(o => '<option>'+esc(o)+'</option>').join('')+'</select></label>'+
      '<button class="btn" data-act="sale-add">להוסיף</button></div></details>';
  } else {
    h += '<div class="nudge">חמישה פריטים זה הגבול. כדי להוסיף, קודם להכריע באחד מהקיימים.</div>';
  }
  const hist = S.sale.filter(s => s.status!=='open');
  if (hist.length){
    h += '<details class="fold"><summary>היסטוריה<span class="fold-n">'+hist.length+'</span></summary><div class="inner">'+
      hist.slice().reverse().map(s => '<div class="row"><div class="grow"><div class="t">'+esc(s.name)+'</div>'+
        '<div class="s">'+(s.status==='sold'?'נמכר':esc(s.outcome))+'</div></div></div>').join('')+'</div></details>';
  }
  h += '<button class="btn quiet" data-act="back">חזרה</button>';
  return h;
};

/* ===== 10 · תזכורות ===== */
SCREENS.reminders = function(){
  const perm = ('Notification' in window) ? Notification.permission : 'unsupported';
  const days = ['ראשון','שני','שלישי','רביעי','חמישי','שישי','שבת'];
  let h = '<h1 class="h-page">תזכורות וליווי</h1>'+
          '<p class="sub-page">קצרות, חמות, בלי שיפוט.</p>';

  h += '<div class="card">'+
    '<div class="switch" role="switch" aria-checked="'+S.prefs.daily.on+'" data-act="rem-tog" data-k="daily">'+
    '<span>תזכורת יומית</span><span class="sw"></span></div>'+
    '<label class="f" style="margin-top:12px"><span>שעה</span>'+
    '<input type="time" value="'+esc(S.prefs.daily.time)+'" data-chg="daily-time"></label>'+
    '<div class="next-w" style="margin:0">הנוסח מתחלף: "'+esc(DATA.reminderTexts[0])+'"</div></div>';

  h += '<div class="card">'+
    '<div class="switch" role="switch" aria-checked="'+S.prefs.weekly.on+'" data-act="rem-tog" data-k="weekly">'+
    '<span>תזכורת שבועית להוצאת תרומות</span><span class="sw"></span></div>'+
    '<label class="f" style="margin-top:12px"><span>יום</span><select data-chg="weekly-day">'+
    days.map((d,i)=>'<option value="'+i+'"'+(Number(S.prefs.weekly.day)===i?' selected':'')+'>'+d+'</option>').join('')+
    '</select></label>'+
    '<label class="f" style="margin:0"><span>שעה</span>'+
    '<input type="time" value="'+esc(S.prefs.weekly.time)+'" data-chg="weekly-time"></label></div>';

  h += '<div class="card">'+
    '<div class="switch" role="switch" aria-checked="'+S.prefs.maybeChk.on+'" data-act="rem-tog" data-k="maybeChk">'+
    '<span>תזכורת לבדיקת קופסת ההתלבטות</span><span class="sw"></span></div>'+
    '<div class="next-w" style="margin:10px 0 0">מופיעה כשיש חפץ שהגיע תאריך הבדיקה שלו.</div></div>';

  h += '<div class="card"><div class="card-k">התראות במכשיר</div>';
  if (perm === 'unsupported'){
    h += '<p style="margin:0;color:var(--ink-2)">הדפדפן הזה לא תומך בהתראות. התזכורות יחכו לך כהודעה בתוך האפליקציה.</p>';
  } else if (perm === 'granted'){
    h += '<p style="margin:0 0 12px;color:var(--ink-2)">ההרשאה ניתנה.</p>'+
         '<button class="btn ghost sm" data-act="rem-test">לשלוח התראת בדיקה</button>';
  } else if (perm === 'denied'){
    h += '<p style="margin:0;color:var(--ink-2)">ההתראות חסומות בהגדרות הדפדפן. אפשר לפתוח אותן בהגדרות האייפון, באתרים, במפנה מקום.</p>';
  } else {
    h += '<p style="margin:0 0 12px;color:var(--ink-2)">אפשר לאשר התראות כדי שהתזכורת תגיע כהתראה.</p>'+
         '<button class="btn ghost sm" data-act="rem-perm">לאשר התראות</button>';
  }
  h += '</div>';

  h += '<div class="warn">מה חשוב לדעת: אייפון מאפשר לאפליקציות כמו זו להתריע בזמן אמת בעיקר כשהיא פתוחה או פעילה ברקע. '+
       'לכן התזכורת תמיד גם מחכה לך כהודעה בראש המסך הראשי בפתיחה הבאה. '+
       'אם את רוצה צליל בשעה קבועה בכל יום בלי תלות באפליקציה, כדאי להוסיף במקביל תזכורת קבועה באפליקציית התזכורות של האייפון.</div>';
  h += '<button class="btn quiet" data-act="back">חזרה</button>';
  return h;
};

/* ===== משפטי העוגן ===== */
SCREENS.anchors = function(){
  let h = '<h1 class="h-page">משפטי העוגן שלי</h1>'+
          '<p class="sub-page">אחד מהם מופיע בכל יום במסך הבית. אפשר להסתיר, למחוק ולהוסיף משלך.</p>';
  h += '<div class="card"><div class="card-k">להוסיף משפט</div>'+
       '<label class="f"><span>המשפט שלי</span><textarea id="anew" placeholder="מה שאני רוצה לשמוע מעצמי"></textarea></label>'+
       '<button class="btn" data-act="anchor-add">להוסיף</button></div>';
  h += '<div class="card" style="padding:12px">'+S.anchors.map(a =>
    '<div class="row"><div class="grow"><div class="t" style="'+(a.hidden?'color:var(--grey)':'')+'">'+esc(a.t)+'</div>'+
    (a.custom?'<div class="s">שלי</div>':'')+'</div>'+
    '<button class="link" data-act="anchor-hide" data-id="'+a.id+'">'+(a.hidden?'להציג':'להסתיר')+'</button>'+
    (a.custom?'<button class="link" data-act="anchor-del" data-id="'+a.id+'">מחיקה</button>':'')+
    '</div>').join('')+'</div>';
  h += '<button class="btn quiet" data-act="back">חזרה</button>';
  return h;
};

/* ===== העקרונות ===== */
SCREENS.principles = function(){
  let h = '<h1 class="h-page">העקרונות שלי</h1>'+
          '<p class="sub-page">על מה התהליך הזה עומד.</p>';
  h += '<div class="anchor"><p>'+esc(DATA.central)+'</p></div>';
  h += '<div class="card">'+DATA.principles.map(p =>
    '<p style="margin:0 0 .85em;padding-right:14px;position:relative;line-height:1.55">'+
    '<span style="position:absolute;right:0;top:.55em;width:5px;height:5px;border-radius:50%;background:var(--teal)"></span>'+
    esc(p)+'</p>').join('')+'</div>';
  h += '<button class="btn quiet" data-act="back">חזרה</button>';
  return h;
};

/* ===== סריקת חדר: צילום → חלוקה מדויקת ליחידות ===== */
SCREENS.scan = function(){
  let h = '<h1 class="h-page">סריקת חדר</h1>'+
          '<p class="sub-page">'+esc(DATA.scanWhy)+'</p>';

  /* שלב א — הצילום */
  h += '<div class="card"><div class="card-k">שלב א · לצלם</div>'+
    '<label class="f"><span>איזה חדר או פינה</span>'+
    '<input type="text" id="rname" placeholder="למשל: חדר השינה שלנו" maxlength="60"></label>'+
    '<button class="btn" data-act="room-add">לצלם ולשמור</button>';

  /* המשפט לשליחה - גלוי כאן, בלי לפתוח כלום */
  if (!S.rooms.length){
    h += '<p class="s" style="margin:12px 0 0">אחרי השמירה יופיע כאן המשפט המדויק לשליחה בטלגרם, עם כפתור העתקה.</p>';
  } else {
    const last = S.rooms[S.rooms.length-1];
    const sent = DATA.scanRequestPrefix + last.t;
    h += '<div class="card plain" style="margin:14px 0 0"><div class="card-k">המשפט לשליחה בטלגרם</div>'+
      '<p style="color:var(--ink-1);margin:0 0 10px;font-size:17px">'+esc(sent)+'</p>'+
      '<button class="btn ghost sm" data-act="scan-copy" data-t="'+esc(sent)+'">להעתיק את המשפט</button>'+
      (S.rooms.length>1 ? '<p class="s" style="margin:10px 0 0">המשפט של כל חדר אחר נמצא בכרטיס שלו ב"הסריקות שלי".</p>' : '')+
      '</div>';
  }
  h += '</div>';

  /* שלב ב — הדבקת החלוקה */
  const pv = view.scanPv;
  h += '<div class="card"><div class="card-k">שלב ב · להדביק את החלוקה</div>'+
    '<textarea id="scanin" placeholder="להדביק כאן את החלוקה שחזרה בטלגרם. אפשר כמה חדרים ביחד." style="min-height:120px">'+
    esc(view.scanText||'')+'</textarea>'+
    '<button class="btn ghost" style="margin-top:10px" data-act="scan-read">לראות מה ייכנס</button>';
  if (pv){
    if (!pv.length){
      h += '<div class="warn" style="margin:14px 0 0">לא זיהיתי חלוקה בטקסט. צריך שורה שמתחילה ב"חדר:" ואחריה לפחות שורה אחת שמתחילה במקף.</div>';
    } else {
      pv.forEach(b => {
        h += '<div class="card tealish" style="margin:14px 0 0">'+
          '<div class="card-k">ייכנס לתוכנית</div><h3>'+esc(b.title)+'</h3>'+
          '<div class="next-w" style="margin:0 0 10px">'+b.fresh+' יחידות חדשות'+
          (b.exists ? ' · השלב כבר קיים, '+(b.items.length-b.fresh)+' כבר בפנים' : '')+'</div>'+
          '<ol style="margin:0;padding-inline-start:20px;color:var(--ink-2);font-size:16px;line-height:1.7">'+
          b.items.map(i => '<li>'+esc(i.t)+(i.note?'<div class="s">'+esc(i.note)+'</div>':'')+'</li>').join('')+
          '</ol></div>';
      });
      const tot = pv.reduce((n,b) => n + b.fresh, 0);
      h += '<button class="btn" style="margin-top:14px" data-act="scan-apply">'+
           'להוסיף '+tot+' יחידות לתוכנית</button>'+
           '<button class="btn quiet" style="margin-top:10px" data-act="scan-clear">ביטול</button>';
    }
  }
  h += '</div>';

  /* הסריקות ששמרתי */
  h += '<h2 class="h-page" style="font-size:19px;margin:26px 0 10px">הסריקות שלי</h2>';
  if (!S.rooms.length){
    h += '<div class="empty">עוד לא צילמת חדר. הצילום הראשון הוא גם תמונת ה"לפני" שלך.</div>';
  } else {
    S.rooms.slice().reverse().forEach(r => {
      const ph = (r.photos||[]).concat(r.after||[]);
      h += '<details class="fold"><summary>'+esc(r.t)+
           '<span class="fold-n">'+ph.length+' צילומים</span></summary><div class="inner">'+
        '<div class="photos">'+
        (r.photos||[]).map(id => '<figure><img data-ph="'+id+'" alt=""><figcaption>לפני</figcaption></figure>').join('')+
        (r.after||[]).map(id => '<figure><img data-ph="'+id+'" alt=""><figcaption>אחרי</figcaption></figure>').join('')+
        '</div>'+
        '<div class="card plain" style="margin:14px 0"><div class="card-k">מה לשלוח בטלגרם</div>'+
        '<p style="color:var(--ink-2);margin:0 0 10px;font-size:16px">'+esc(DATA.scanRequestPrefix + r.t)+'</p>'+
        '<button class="btn ghost sm" data-act="scan-copy" data-t="'+esc(DATA.scanRequestPrefix + r.t)+'">להעתיק את המשפט</button></div>'+
        '<div class="btn-row"><button class="btn ghost sm" data-act="room-photo" data-id="'+r.id+'">עוד צילום לפני</button>'+
        '<button class="btn ghost sm" data-act="room-after" data-id="'+r.id+'">צילום אחרי</button></div>'+
        '<button class="btn quiet" data-act="room-del" data-id="'+r.id+'">מחיקת הסריקה</button>'+
        '</div></details>';
    });
  }

  h += '<details class="fold" style="margin-top:18px"><summary>איך מצלמים<span class="fold-n">ארבעה צעדים</span></summary><div class="inner">'+
    '<ol style="margin:0;padding-inline-start:20px;color:var(--ink-2);line-height:1.8">'+
    DATA.scanSteps.map(t => '<li>'+esc(t)+'</li>').join('')+'</ol></div></details>';
  h += '<details class="fold"><summary>איך נראית החלוקה<span class="fold-n">הפורמט</span></summary><div class="inner">'+
    '<p style="color:var(--ink-2)">'+esc(DATA.scanFormatHelp)+'</p>'+
    '<pre style="white-space:pre-wrap;background:var(--line-2);border-radius:var(--r-s);padding:14px;'+
    'font-size:14.5px;line-height:1.7;margin:0;color:var(--ink-2)">'+esc(DATA.scanSample)+'</pre>'+
    '</div></details>';

  h += '<div class="quote">הצילומים נשמרים במכשיר בלבד. האפליקציה לא שולחת אותם לשום מקום — השליחה בטלגרם היא שלך ובידיים שלך.</div>';
  h += '<button class="btn quiet" data-act="back">חזרה</button>';
  return h;
};

/* קורא חלוקה שהודבקה. כל שורת "חדר:" פותחת בלוק חדש, אז אפשר כמה חדרים בהדבקה אחת.
   שורה שמתחילה במקף, בתבליט או במספור = יחידה. מה שאחרי | = הערה. */
function parseScan(txt){
  const lines = String(txt||'').split(/\r?\n/);
  const blocks = [];
  let cur = null;
  for (const raw of lines){
    const line = raw.replace(/‏|‎/g,'').trim();
    if (!line) continue;
    const mt = line.match(/^#{0,4}\s*(?:\*\*)?\s*חדר\s*[:：]\s*(.+?)\s*(?:\*\*)?$/);
    if (mt){
      cur = { title: mt[1].trim().slice(0,80), items: [] };
      blocks.push(cur);
      continue;
    }
    if (!cur) continue;
    const mi = line.match(/^(?:[-–—•*·]|\d{1,2}[.)])\s+(.+)$/);
    if (!mi) continue;
    let body = mi[1].replace(/\*\*/g,'').trim();
    let note = '';
    const cut = body.indexOf('|');
    if (cut > -1){ note = body.slice(cut+1).trim(); body = body.slice(0,cut).trim(); }
    if (!body) continue;
    if (cur.items.length >= 60) continue;
    cur.items.push({ t: body.slice(0,120), note: note.slice(0,160) });
  }
  return blocks.filter(b => b.title && b.items.length).slice(0,8);
}

/* מסמן לכל בלוק אם השלב כבר קיים וכמה יחידות באמת חדשות */
function markScan(blocks){
  blocks.forEach(b => {
    const st = S.plan.find(x => x.title === b.title);
    b.exists = !!st;
    b.fresh = st ? b.items.filter(i => !st.items.some(x => x.t === i.t)).length : b.items.length;
  });
  return blocks;
}

function applyScan(blocks){
  if (!blocks || !blocks.length) return null;
  let added = 0, skipped = 0, stages = 0, first = null;
  blocks.forEach(b => {
    let st = S.plan.find(x => x.title === b.title);
    if (!st){ st = { id:uid(), title:b.title, items:[] }; S.plan.push(st); stages++; }
    if (!first) first = st;
    b.items.forEach(it => {
      if (st.items.some(x => x.t === it.t)){ skipped++; return; }
      st.items.push({ id:uid(), t:it.t, status:'todo', note:it.note||'', at:0 });
      added++;
    });
    const room = S.rooms.find(r => r.t === b.title);
    if (room) room.stageId = st.id;
  });
  save();
  return { first, added, skipped, stages };
}

async function copyText(t){
  try {
    if (navigator.clipboard && window.isSecureContext){ await navigator.clipboard.writeText(t); return true; }
  } catch(e){}
  try {
    const ta = document.createElement('textarea');
    ta.value = t; ta.style.position='fixed'; ta.style.right='-9999px';
    document.body.appendChild(ta); ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch(e){ return false; }
}

/* ===== גיבוי ופרטיות ===== */
SCREENS.backup = function(){
  let h = '<h1 class="h-page">גיבוי, ייצוא ופרטיות</h1>'+
          '<p class="sub-page">הכול נשמר במכשיר שלך. שום נתון לא נשלח לשרת ולא לאף אחד.</p>';
  h += '<div class="card"><div class="card-k">ייצוא</div>'+
    '<p style="color:var(--ink-2)">קובץ אחד עם כל התוכנית, ההתקדמות, הקופסה והמכלים. כדאי לשמור אותו בדרייב או לשלוח לעצמך, כדי שהמידע לא יאבד בהחלפת טלפון.</p>'+
    '<button class="btn" data-act="export" data-ph="1">ייצוא כולל תמונות</button>'+
    '<button class="btn ghost" style="margin-top:10px" data-act="export" data-ph="">ייצוא בלי תמונות (קובץ קטן)</button></div>';
  h += '<div class="card"><div class="card-k">ייבוא</div>'+
    '<p style="color:var(--ink-2)">לטעון קובץ גיבוי. איחוד מוסיף ולא מוחק כלום, החלפה דורסת את מה שיש כאן עכשיו.</p>'+
    '<button class="btn ghost" data-act="import" data-mode="merge">ייבוא באיחוד</button>'+
    '<button class="btn ghost" style="margin-top:10px" data-act="import" data-mode="replace">ייבוא בהחלפה</button></div>';
  h += '<div class="card"><div class="card-k">שם</div>'+
    '<label class="f" style="margin:0"><span>איך לקרוא לי באפליקציה</span>'+
    '<input type="text" value="'+esc(S.profile.name)+'" data-chg="name"></label></div>';
  h += '<div class="card"><div class="card-k">מידע</div>'+
    '<p style="color:var(--ink-2);margin:0">גרסה 1.0 · '+Object.keys(S.log).length+' ימים ביומן · '+
    S.sessions.length+' יחידות עבודה · '+S.maybeBox.length+' חפצים בקופסה</p></div>';
  h += '<details class="fold"><summary>מחיקת כל הנתונים<span class="fold-n">זהירות</span></summary><div class="inner">'+
    '<p style="color:var(--ink-2)">מוחק את כל ההתקדמות, התמונות והרשימות מהמכשיר. אין דרך לשחזר בלי קובץ גיבוי.</p>'+
    '<button class="btn rose" data-act="wipe">למחוק הכול</button></div></details>';
  h += '<button class="btn quiet" data-act="back">חזרה</button>';
  return h;
};

/* ───────── הטיימר ───────── */
function partsOf(route){ return DATA.routes[route].parts.slice(); }

function sessCreate(stageId, itemId, minutes, areaText){
  const st = S.plan.find(s => s.id===stageId);
  const it = st && st.items.find(i => i.id===itemId);
  S.active = {
    id: uid(), route: Number(minutes)||30, parts: partsOf(Number(minutes)||30),
    phase: 'ready', endsAt: 0, startedAt: Date.now(),
    area: { stageId: st?st.id:'', itemId: it?it.id:'', title: areaText || (it?it.t:'אזור קטן אחד') },
    prep: [], close: [], before: null, after: null,
    released: 0, addressed: 0, feeling: '', closeRang: false
  };
  save();
}
function phaseStart(ph){
  const a = S.active; if (!a) return;
  const idx = { prep:0, work:1, close:2 }[ph];
  a.phase = ph;
  a.endsAt = Date.now() + a.parts[idx]*60000;
  a.closeRang = false;
  save();
}
function sessAdvance(){
  const a = S.active; if (!a) return;
  if (a.phase === 'prep'){
    phaseStart('work');
    buzz([30,60,30]);
    notify('מתחילות לפנות', 'לא מנקות, לא עוברות חדר, לא מתחילות משימה נוספת.');
    if (route==='session') render();
  } else if (a.phase === 'work'){
    phaseStart('close');
    buzz([60,80,60,80,60]);
    notify('עכשיו סוגרות את המשימה', 'לא פותחות שום דבר חדש.');
    if (route==='session') render();
  }
}
let tickT = null;
function startTick(){
  clearInterval(tickT);
  tickT = setInterval(tick, 500);
  tick();
}
function tick(){
  const a = S.active;
  if (a && (a.phase==='prep' || a.phase==='work')){
    if (Date.now() >= a.endsAt) { sessAdvance(); return; }
  }
  if (a && a.phase==='close' && !a.closeRang && Date.now() >= a.endsAt){
    a.closeRang = true; save(); buzz(40);
    notify('הזמן נגמר', 'סגרי בקצב שלך. אין למה למהר.');
  }
  if (S.five && !S.five.done && S.five.endsAt && Date.now() >= S.five.endsAt){
    S.five.done = true; save(); buzz([40,60,40]);
    notify('חמש הדקות נגמרו', 'מספיק להיום. זה נחשב.');
    if (route==='five') fiveFinish();
    return;
  }
  if (route==='session' || route==='five') paintClock();
}
function paintClock(){
  const c = $('#clock'); if (!c) return;
  const a = S.active;
  if (route==='five' && S.five && !S.five.done){
    c.textContent = mmss(S.five.endsAt - Date.now());
    return;
  }
  if (!a) return;
  c.textContent = mmss(a.endsAt - Date.now());
  const note = $('#pnote');
  if (note){
    note.textContent = a.phase==='prep' ? 'אוספות שקיות וסל מעבר, ובוחרות אזור קטן אחד.'
      : a.phase==='work' ? 'אזור אחד. החלטה אחרי החלטה.'
      : 'מחזירות, מפנות, מוציאות. ואז עוצרות.';
  }
  const nd = $('#nudge');
  if (nd && a.phase==='work'){
    const i = Math.floor((Date.now()-a.startedAt)/20000) % DATA.workNudges.length;
    nd.textContent = DATA.workNudges[i];
  }
  const ring = $('#ring');
  if (ring){
    const idx = { prep:0, work:1, close:2 }[a.phase];
    const total = a.parts[idx]*60000;
    const left = Math.max(0, a.endsAt - Date.now());
    const p = total ? Math.round((1 - left/total)*100) : 0;
    $$('i', ring).forEach((el,i) => {
      el.className = i < idx ? 'on' : (i === idx ? 'cur on' : '');
      if (i === idx) el.style.setProperty('--p', p+'%');
    });
  }
}
function sessFinish(mark){
  const a = S.active; if (!a) return;
  const rec = {
    id: a.id, route: a.route, startedAt: a.startedAt, endedAt: Date.now(),
    area: a.area.title, stageId: a.area.stageId, itemId: a.area.itemId,
    before: a.before, after: a.after, feeling: (a.feeling||'').trim(),
    released: a.released, addressed: a.addressed,
    prepDone: a.prep.filter(Boolean).length, closeDone: a.close.filter(Boolean).length
  };
  S.sessions.push(rec);
  const d = logDay(); d.units++; d.items += a.released;
  S.wins.released += a.released;
  S.wins.addressed += a.addressed;
  if (mark !== 'none' && a.area.stageId && a.area.itemId){
    const st = S.plan.find(s => s.id===a.area.stageId);
    const it = st && st.items.find(i => i.id===a.area.itemId);
    if (it){ it.status = mark; it.at = Date.now(); }
  }
  S.active = null;
  save();
  buzz([40,60,40]);
  go('done', { praise: pick(DATA.praise) });
}

/* ───────── חמש דקות ───────── */
function fiveFinish(){
  const d = logDay(); d.five++;
  S.five = null; save();
  go('done', { praise:'חמש דקות שנסגרו הן התקדמות אמיתית. זה נחשב בדיוק כמו יחידה גדולה.' });
}

/* ───────── בחירת תמונה ───────── */
let photoTarget = null;
function pickPhoto(cb){
  const inp = document.createElement('input');
  inp.type = 'file'; inp.accept = 'image/*';
  inp.style.position='fixed'; inp.style.right='-200px';
  document.body.appendChild(inp);
  inp.addEventListener('change', async () => {
    const f = inp.files && inp.files[0];
    document.body.removeChild(inp);
    if (!f) return;
    toast('שומרת את התמונה…');
    try { const id = await photoSave(f); cb(id); }
    catch(e){ toast('לא הצלחתי לשמור את התמונה'); }
  });
  inp.click();
}

/* ───────── גלריית התחתית ───────── */
function sheetOpen(){ $('#sheet').hidden = false; $('#sheet-back').hidden = false; }
function sheetClose(){ $('#sheet').hidden = true; $('#sheet-back').hidden = true; }
$('#sheet-back').addEventListener('click', sheetClose);

/* ───────── גיבוי ───────── */
async function doExport(withPhotos){
  toast('מכינה את הקובץ…');
  const data = await exportData(withPhotos);
  const blob = new Blob([JSON.stringify(data)], { type:'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = 'mefane-makom-' + today() + (withPhotos?'-im-tmunot':'') + '.json';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  toast('הקובץ ירד. כדאי לשמור אותו במקום שתמצאי.');
}
function doImport(mode){
  const inp = document.createElement('input');
  inp.type='file'; inp.accept='application/json,.json';
  inp.style.position='fixed'; inp.style.right='-200px';
  document.body.appendChild(inp);
  inp.addEventListener('change', async () => {
    const f = inp.files && inp.files[0];
    document.body.removeChild(inp);
    if (!f) return;
    if (mode==='replace' && !confirm('ייבוא בהחלפה ידרוס את כל מה שיש כאן עכשיו. להמשיך?')) return;
    try {
      const obj = JSON.parse(await f.text());
      await importData(obj, mode);
      toast('הגיבוי נטען.');
      go('home');
    } catch(e){ toast('הקובץ לא נקרא. ' + (e.message||'')); }
  });
  inp.click();
}

/* ───────── מאזין הפעולות ───────── */
document.addEventListener('click', async (ev) => {
  const b = ev.target.closest('[data-act]');
  if (!b) return;
  const act = b.dataset.act, D = b.dataset;
  const a = S.active;

  switch(act){

    case 'go':
      if (D.ban){ banDismiss(D.ban); go(D.goto); }
      else go(D.to);
      break;
    case 'back': goBack(); break;
    case 'ban-x': banDismiss(D.id); render(); break;
    case 'sheet-open': sheetOpen(); break;
    case 'sheet-close': sheetClose(); break;

    /* בית */
    case 'anchor-next': S.ui.anchorShift = (S.ui.anchorShift||0)+1; save(); render(); break;
    case 'skip-task':
      if (S.ui.skipped.day !== today()) S.ui.skipped = { day:today(), ids:[] };
      S.ui.skipped.ids.push(D.id); save(); render(); break;
    case 'day-done':
      logDay().closed = true; save();
      toast('סיימת להיום. זה האחוז של היום, והוא מספיק.');
      go('home'); break;
    case 'day-undo': logDay().closed = false; save(); render(); break;

    /* יחידת עבודה */
    case 'sess-new':
      if (!S.active) sessCreate(D.stage, D.item, 30, null);
      go('session'); break;
    case 'route-pick':
      if (S.active && S.active.phase==='ready'){
        S.active.route = Number(D.min);
        S.active.parts = partsOf(Number(D.min)); save();
      }
      view.route = Number(D.min); render(); break;
    case 'sess-create': {
      const txt = ($('#area')||{}).value || '';
      sessCreate(D.stage, D.item, view.route||30, txt.trim());
      render(); break; }
    case 'prep-tog':
      if (!a) break;
      a.prep[Number(D.i)] = !a.prep[Number(D.i)]; save();
      b.setAttribute('aria-checked', String(!!a.prep[Number(D.i)])); buzz(10); break;
    case 'prep-reset': if (a){ a.prep = []; save(); render(); } break;
    case 'close-tog':
      if (!a) break;
      a.close[Number(D.i)] = !a.close[Number(D.i)]; save();
      b.setAttribute('aria-checked', String(!!a.close[Number(D.i)])); buzz(10); break;
    case 'sess-start': phaseStart('prep'); startTick(); render(); break;
    case 'sess-phase':
      if (!a) break;
      if (D.to==='work'){ phaseStart('work'); } else { phaseStart('close'); buzz([60,80,60]); }
      render(); break;
    case 'sess-add5':
      if (a){ a.endsAt += 5*60000; save(); toast('עוד חמש דקות. ואז סוגרות.'); paintClock(); }
      break;
    case 'sess-cnt':
      if (!a) break;
      a[D.k] = Math.max(0, (a[D.k]||0) + Number(D.d)); save(); buzz(10); render(); break;
    case 'sess-cancel':
      if (confirm('לבטל את היחידה? ההתקדמות שלה לא תישמר.')){ S.active = null; save(); go('home'); }
      break;
    case 'sess-finish': sessFinish(D.mark); break;
    case 'photo-pick':
      photoTarget = D.k;
      pickPhoto(id => {
        if (!S.active) return;
        if (photoTarget==='before'){ if (S.active.before) photoDel(S.active.before); S.active.before = id; }
        else { if (S.active.after) photoDel(S.active.after); S.active.after = id; }
        save(); render();
      });
      break;

    /* קשה לי לשחרר */
    case 'obj': go('release', { obj:D.id }); break;
    case 'decide': {
      const name = (($('#itemname')||{}).value||'').trim();
      S.releaseLog.push({ at:Date.now(), d:D.d, obj:D.obj, name });
      const d = logDay();
      if (D.d==='keep') S.wins.addressed++;
      if (D.d==='donate'){ S.wins.donated++; S.wins.released++; d.items++; }
      if (D.d==='out'){ S.wins.out++; S.wins.released++; d.items++; }
      if (S.active){
        if (D.d==='keep') S.active.addressed++;
        if (D.d==='donate'||D.d==='out') S.active.released++;
      }
      save();
      if (D.d==='maybe'){
        S.maybeBox.push({ id:uid(), name:name||'חפץ בהתלבטות', reason:'', photo:null,
          enteredAt:today(), reviewAt:addMonths(null,3), status:'in' });
        save();
        toast('נכנס לקופסת ההתלבטות. לא לשכוח לשים אותו בקופסה הפיזית.');
        go('maybebox');
      } else {
        toast('החלטה נרשמה. ' + (D.d==='keep' ? 'עכשיו לתת לו את הכתובת הקבועה.' : 'יישר כוח.'));
        go(S.active ? 'session' : 'home');
      }
      break; }

    /* תוכנית */
    case 'item-cycle': {
      const st = S.plan.find(s=>s.id===D.s), it = st && st.items.find(i=>i.id===D.i);
      if (!it) break;
      it.status = it.status==='todo' ? 'doing' : (it.status==='doing' ? 'done' : 'todo');
      it.at = Date.now(); save(); buzz(12);
      view.open = D.s; render(); break; }
    case 'item-menu': view.menu = (view.menu===D.i ? null : D.i); view.open = D.s; render(); break;
    case 'item-add': {
      const t = prompt('שם היחידה החדשה');
      if (t && t.trim()){
        S.plan.find(s=>s.id===D.s).items.push({ id:uid(), t:t.trim(), status:'todo', note:'', at:0 });
        save(); view.open = D.s; render();
      } break; }
    case 'item-rename': {
      const st = S.plan.find(s=>s.id===D.s), it = st.items.find(i=>i.id===D.i);
      const t = prompt('שם חדש', it.t);
      if (t && t.trim()){ it.t = t.trim(); save(); }
      view.open = D.s; view.menu=null; render(); break; }
    case 'item-split': {
      const st = S.plan.find(s=>s.id===D.s), ix = st.items.findIndex(i=>i.id===D.i);
      const it = st.items[ix];
      const t = prompt('לפצל את "'+it.t+'". איך לקרוא לחלק הנוסף?', it.t + ' · חלק ב');
      if (t && t.trim()){
        st.items.splice(ix+1, 0, { id:uid(), t:t.trim(), status:'todo', note:'', at:0 });
        save();
      }
      view.open = D.s; view.menu=null; render(); break; }
    case 'item-del': {
      const st = S.plan.find(s=>s.id===D.s), ix = st.items.findIndex(i=>i.id===D.i);
      if (confirm('למחוק את "'+st.items[ix].t+'" מהתוכנית?')){ st.items.splice(ix,1); save(); }
      view.open = D.s; view.menu=null; render(); break; }
    case 'item-up': case 'item-down': {
      const st = S.plan.find(s=>s.id===D.s), ix = st.items.findIndex(i=>i.id===D.i);
      const to = act==='item-up' ? ix-1 : ix+1;
      if (to>=0 && to<st.items.length){
        const [x] = st.items.splice(ix,1); st.items.splice(to,0,x); save();
      }
      view.open = D.s; render(); break; }
    case 'stage-add': {
      const t = (($('#stname')||{}).value||'').trim();
      if (!t){ toast('צריך שם לשלב'); break; }
      S.plan.push({ id:'u'+uid(), title:t, items:[] }); save(); render(); break; }

    /* מכלים */
    case 'cont-preset': {
      const p = DATA.containerPresets[Number(D.i)];
      S.containers.push({ id:uid(), name:p.name, limitText:p.limitText, capacity:p.capacity, used:0, photo:null, note:'' });
      save(); render(); break; }
    case 'cont-add': {
      const n = (($('#cn')||{}).value||'').trim();
      if (!n){ toast('צריך שם למכל'); break; }
      S.containers.push({ id:uid(), name:n,
        limitText: (($('#cl')||{}).value||'').trim(),
        capacity: Math.max(1, Number(($('#cc')||{}).value||1)),
        used:0, photo:null, note:(($('#cnote')||{}).value||'').trim() });
      save(); render(); break; }
    case 'cont-used': {
      const c = S.containers.find(x=>x.id===D.id);
      c.used = Math.max(0, c.used + Number(D.d)); save(); buzz(10); render(); break; }
    case 'cont-edit': {
      const c = S.containers.find(x=>x.id===D.id);
      const n = prompt('שם המכל', c.name); if (n===null) break;
      const l = prompt('הגבול שקבעתי', c.limitText||''); if (l===null) break;
      const cap = prompt('כמה נכנסים', String(c.capacity)); if (cap===null) break;
      c.name = n.trim()||c.name; c.limitText = l.trim();
      c.capacity = Math.max(1, Number(cap)||c.capacity);
      save(); render(); break; }
    case 'cont-photo': {
      const c = S.containers.find(x=>x.id===D.id);
      pickPhoto(id => { if (c.photo) photoDel(c.photo); c.photo = id; save(); render(); });
      break; }
    case 'cont-del': {
      const i = S.containers.findIndex(x=>x.id===D.id);
      if (confirm('למחוק את המכל "'+S.containers[i].name+'"?')){
        if (S.containers[i].photo) photoDel(S.containers[i].photo);
        S.containers.splice(i,1); save(); render();
      } break; }

    /* קופסת ההתלבטות */
    /* ───── סריקת חדר ───── */
    case 'room-add': {
      const el = $('#rname');
      const nm = (el ? el.value : '').trim();
      if (!nm){ toast('קודם שם לחדר, ואז מצלמים.'); if (el) el.focus(); break; }
      pickPhoto(id => {
        S.rooms.push({ id:uid(), t:nm.slice(0,60), photos:[id], after:[], stageId:'', at:Date.now() });
        save(); view.scanPv = null; render();
        toast('נשמר. עכשיו לשלוח לי את הצילום בטלגרם עם המשפט שמופיע בשלב א.');
      });
      break;
    }
    case 'room-photo': case 'room-after': {
      const r = S.rooms.find(x => x.id === D.id);
      if (!r) break;
      const k = (act === 'room-after') ? 'after' : 'photos';
      pickPhoto(id => { if (!Array.isArray(r[k])) r[k] = []; r[k].push(id); save(); render(); });
      break;
    }
    case 'room-del': {
      const i = S.rooms.findIndex(x => x.id === D.id);
      if (i < 0) break;
      if (!confirm('למחוק את הסריקה ואת הצילומים שלה? היחידות שכבר נכנסו לתוכנית יישארו.')) break;
      const r = S.rooms[i];
      (r.photos||[]).concat(r.after||[]).forEach(id => { photoDel(id).catch(()=>{}); });
      S.rooms.splice(i,1); save(); render();
      break;
    }
    case 'scan-copy': {
      const ok = await copyText(D.t || '');
      toast(ok ? 'הועתק. אפשר להדביק בטלגרם.' : 'ההעתקה לא עבדה. אפשר לסמן את המשפט ולהעתיק ידנית.');
      break;
    }
    case 'scan-read': {
      const el = $('#scanin');
      view.scanText = el ? el.value : '';
      view.scanPv = markScan(parseScan(view.scanText));
      render();
      break;
    }
    case 'scan-clear': view.scanPv = null; render(); break;
    case 'scan-apply': {
      const res = applyScan(view.scanPv);
      if (!res){ toast('אין מה להוסיף.'); break; }
      view.scanPv = null; view.scanText = '';
      go('plan', { open: res.first.id });
      toast(res.added + ' יחידות נכנסו' +
            (res.stages > 1 ? ' ב-' + res.stages + ' שלבים' : ' ל"' + res.first.title + '"') +
            (res.skipped ? ' · ' + res.skipped + ' כבר היו שם' : ''));
      break;
    }

    case 'mb-season': {
      const el = $('#mdate'); if (el) el.value = addMonths(null, Number(D.m));
      $$('[data-act="mb-season"]').forEach(x => x.setAttribute('aria-pressed', String(x===b)));
      break; }
    /* בלי render, כדי לא לאבד את מה שהיא כבר הקלידה בטופס */
    case 'mb-photo': pickPhoto(id => { view.mbPhoto = id; b.textContent = 'התמונה נשמרה'; }); break;
    case 'mb-add': {
      const n = (($('#mname')||{}).value||'').trim();
      if (!n){ toast('צריך שם לחפץ'); break; }
      S.maybeBox.push({ id:uid(), name:n,
        reason:(($('#mreason')||{}).value||'').trim(),
        photo: view.mbPhoto||null, enteredAt: today(),
        reviewAt: (($('#mdate')||{}).value||addMonths(null,3)), status:'in' });
      view.mbPhoto = null; save();
      toast('נוסף לרשימה. עכשיו לשים אותו בקופסה הפיזית ולסגור אותה.');
      render(); break; }
    case 'mb-set': {
      const m = S.maybeBox.find(x=>x.id===D.id);
      m.status = D.s; m.decidedAt = today();
      if (D.s==='given'){ S.wins.released++; S.wins.donated++; logDay().items++; }
      save(); toast(D.s==='needed'?'טוב שהיה שם.':(D.s==='given'?'יצא מהבית.':'נשאר, ועכשיו עם כתובת.'));
      if (D.s==='kept') S.wins.addressed++;
      save(); render(); break; }
    case 'mb-extend': {
      const m = S.maybeBox.find(x=>x.id===D.id);
      m.reviewAt = addMonths(m.reviewAt||today(), 3); save();
      toast('נדחה לבדיקה ב-'+shortDate(m.reviewAt)); render(); break; }
    case 'mb-del': {
      const i = S.maybeBox.findIndex(x=>x.id===D.id);
      if (S.maybeBox[i].photo) photoDel(S.maybeBox[i].photo);
      S.maybeBox.splice(i,1); save(); render(); break; }

    /* מכירה */
    case 'sale-add': {
      const n = (($('#sname')||{}).value||'').trim();
      if (!n){ toast('צריך שם לפריט'); break; }
      if (S.sale.filter(s=>s.status==='open').length >= 5){ toast('חמישה פריטים זה הגבול'); break; }
      S.sale.push({ id:uid(), name:n, publishBy:(($('#sdate')||{}).value||today()),
        outcome:(($('#sout')||{}).value||DATA.saleOutcomes[0]), status:'open', at:today() });
      save(); render(); break; }
    case 'sale-set': {
      const s = S.sale.find(x=>x.id===D.id);
      if (D.s==='sold'){ s.status='sold'; toast('נמכר. יפה.'); }
      else {
        s.status='fallback';
        if (s.outcome==='לתרומה'){ S.wins.released++; S.wins.donated++; logDay().items++; }
        else if (s.outcome==='להוציא מהבית'){ S.wins.released++; S.wins.out++; logDay().items++; }
        else S.maybeBox.push({ id:uid(), name:s.name, reason:'חיכה למכירה', photo:null,
          enteredAt:today(), reviewAt:addMonths(null,3), status:'in' });
        toast('הוכרע לפי מה שקבעת מראש.');
      }
      save(); render(); break; }
    case 'sale-extend': {
      const s = S.sale.find(x=>x.id===D.id);
      const d = new Date(s.publishBy||today()); d.setDate(d.getDate()+7);
      s.publishBy = dayKey(d); save(); render(); break; }
    case 'sale-del': {
      const i = S.sale.findIndex(x=>x.id===D.id);
      S.sale.splice(i,1); save(); render(); break; }

    /* חמש דקות */
    case 'five-other': view.task = pick(DATA.fiveTasks.filter(t => t!==view.task)); render(); break;
    case 'five-start':
      S.five = { task: D.task, endsAt: Date.now()+5*60000, done:false };
      save(); startTick(); render(); break;
    case 'five-done': fiveFinish(); break;
    case 'five-cancel': S.five = null; save(); go('home'); break;

    /* הצלחות */
    case 'win-cnt':
      S.wins[D.k] = Math.max(0, (S.wins[D.k]||0) + Number(D.d));
      if (D.k==='released' && Number(D.d)>0) logDay().items++;
      save(); buzz(10); render(); break;
    case 'pref-tog':
      S.prefs[D.k] = !S.prefs[D.k]; save(); render(); break;

    /* הרגלים */
    case 'habit': {
      const hh = DATA.habits.find(x=>x.id===D.id);
      habitToggle(hh); buzz(10);
      b.setAttribute('aria-checked', String(habitChecked(hh))); break; }

    /* תזכורות */
    case 'rem-tog':
      S.prefs[D.k].on = !S.prefs[D.k].on; save();
      if (S.prefs[D.k].on && 'Notification' in window && Notification.permission==='default'){
        Notification.requestPermission().then(()=>render());
      } else render();
      break;
    case 'rem-perm':
      if ('Notification' in window){
        const p = await Notification.requestPermission();
        toast(p==='granted' ? 'אושר. אשלח התראת בדיקה.' : 'לא אושר. התזכורות יחכו באפליקציה.');
        if (p==='granted') notify('מפנה מקום', 'אלית, מה האחוז האחד שלך היום?');
        render();
      }
      break;
    case 'rem-test': notify('מפנה מקום', pick(DATA.reminderTexts)); toast('נשלחה התראה'); break;

    /* עוגנים */
    case 'anchor-add': {
      const t = (($('#anew')||{}).value||'').trim();
      if (!t){ toast('צריך לכתוב משפט'); break; }
      S.anchors.push({ id:uid(), t, custom:true, hidden:false }); save();
      toast('נוסף למשפטים שלך'); render(); break; }
    case 'anchor-hide': {
      const x = S.anchors.find(y=>y.id===D.id); x.hidden = !x.hidden; save(); render(); break; }
    case 'anchor-del': {
      const i = S.anchors.findIndex(y=>y.id===D.id);
      S.anchors.splice(i,1); save(); render(); break; }

    /* גיבוי */
    case 'export': doExport(!!D.ph); break;
    case 'import': doImport(D.mode); break;
    case 'wipe':
      if (confirm('למחוק את כל הנתונים מהמכשיר? אין שחזור.') &&
          confirm('בטוחה? כדאי קודם לייצא גיבוי.')){
        const keys = await photoKeys();
        for (const k of keys) await photoDel(k);
        localStorage.removeItem(KEY);
        S = freshState(); save(); go('home'); toast('הכול נמחק.');
      }
      break;
  }
});

/* שינויי שדות */
document.addEventListener('change', (ev) => {
  const el = ev.target.closest('[data-chg]');
  if (!el) return;
  const k = el.dataset.chg, v = el.value;
  if (k==='daily-time'){ S.prefs.daily.time = v; save(); toast('שעת התזכורת עודכנה'); }
  if (k==='weekly-time'){ S.prefs.weekly.time = v; save(); }
  if (k==='weekly-day'){ S.prefs.weekly.day = Number(v); save(); }
  if (k==='name'){ S.profile.name = v.trim() || 'אלית'; save(); }
  if (k==='feeling' && S.active){ S.active.feeling = v; saveSoon(); }
  if (k==='area' && S.active){ S.active.area.title = v.trim(); saveSoon(); }
});
document.addEventListener('input', (ev) => {
  const el = ev.target.closest('[data-chg="feeling"]');
  if (el && S.active){ S.active.feeling = el.value; saveSoon(); }
});

/* ───────── תזכורות והתראות ───────── */
function reminderSweep(){
  const bs = banners();
  bs.forEach(x => {
    const seen = S.prefs.lastNotified['n_'+x.id];
    const k = x.id==='weekly' ? weekKey() : today();
    if (seen !== k){
      S.prefs.lastNotified['n_'+x.id] = k; save();
      notify('מפנה מקום', x.text);
    }
  });
  if (route==='home' && bs.length) render();
}

/* ───────── עלייה ───────── */
function boot(){
  /* תמיד נפתחות בבית. יחידה שמחכה או טיימר שרץ מופיעים ככרטיס בבית,
     כדי שהאפליקציה לא תיפתח כל פעם על אותו מסך תקוע. */
  route = 'home'; view = {}; depth = 0;
  /* חריג אחד: טיימר שבאמת רץ. יחידה שרק מחכה להתחלה נשארת ככרטיס בבית. */
  const a = S.active;
  if (a && (a.phase==='prep' || a.phase==='work' || a.phase==='close')) route = 'session';
  history.replaceState({ route, view:{}, depth:0 }, '', '#/'+route);
  render();
  startTick();
  reminderSweep();
  setInterval(reminderSweep, 60000);

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden){ tick(); reminderSweep(); if (route==='home') render(); }
  });

  if ('serviceWorker' in navigator){
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js', { updateViaCache:'none' }).then(reg => {
        /* בודקות עדכון בכל פתיחה ובכל חזרה לאפליקציה, אחרת גרסה מותקנת
           ממשיכה להגיש לנצח את הקוד הישן מהמטמון. */
        const look = () => { try { reg.update(); } catch(e){} };
        look();
        document.addEventListener('visibilitychange', () => { if (!document.hidden) look(); });
      }).catch(()=>{});
    });
  }
}
boot();
