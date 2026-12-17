const form = document.getElementById('finder');
const out = document.getElementById('recommendations');
const count = document.getElementById('count');
const checked = document.getElementById('checked');
const serviceField = document.getElementById('services');
let catalogue = [];
const freshness = { subscription: 7, rental: 7, theatres: 7 };
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const day = s => /^\d{4}-\d{2}-\d{2}$/.test(s ?? '') ? Date.parse(s + 'T12:00:00Z') : NaN;
function currentDate() {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone:'America/Toronto', year:'numeric', month:'2-digit', day:'2-digit'
  }).formatToParts(new Date()).map(x => [x.type, x.value]));
  return parts.year + '-' + parts.month + '-' + parts.day;
}
function valid(a, today) {
  const age = (day(today) - day(a.checked)) / 86400000;
  return a.region === 'CA' && Object.hasOwn(freshness, a.access) &&
    a.source?.startsWith('https://') && a.verificationStatus === 'verified' &&
    age >= 0 && age <= freshness[a.access] &&
    (!a.startsOn || (Number.isFinite(day(a.startsOn)) && a.startsOn <= today)) &&
    (!a.endsOn || (Number.isFinite(day(a.endsOn)) && today <= a.endsOn));
}
function options(t) {
  return Array.isArray(t.availability) ? t.availability : t.availability ? [t.availability] : [];
}
function serviceKey(a) {
  if (a.access === 'rental') return 'PVOD rental';
  if (['Apple TV', 'Apple TV+'].includes(a.service)) return 'Apple TV+';
  return a.service;
}
function addProviderFilters(today) {
  const row = serviceField.querySelector('.service-row');
  const known = new Set([...row.querySelectorAll('input')].map(i => i.value));
  for (const t of catalogue) for (const a of options(t)) {
    if (a.access !== 'subscription' || !valid(a, today)) continue;
    const service = serviceKey(a);
    if (!service || known.has(service)) continue;
    known.add(service);
    const label = document.createElement('label');
    const input = document.createElement('input');
    Object.assign(input, {type:'checkbox',name:'service',value:service,checked:true,defaultChecked:true});
    label.append(input, document.createTextNode(' ' + service));
    row.append(label);
  }
}
function render() {
  const today = currentDate();
  const fd = new FormData(form);
  const type = fd.get('type'), mood = fd.get('mood'), viewing = fd.get('viewing');
  const services = new Set(fd.getAll('service'));
  serviceField.hidden = viewing === 'theatres';
  const matches = catalogue.map(t => ({t, available: options(t).filter(a =>
    valid(a, today) && (a.access === 'theatres' ? viewing !== 'home' :
      viewing !== 'theatres' && services.has(serviceKey(a)))
  )})).filter(x => x.available.length &&
    (type === 'either' || x.t.type === type) &&
    (mood === 'either' || !x.t.mood || x.t.mood === mood || x.t.mood === 'either')
  ).sort((a,b) => Math.max(...b.available.map(x=>x.score||0))-Math.max(...a.available.map(x=>x.score||0)) ||
    a.t.title.localeCompare(b.t.title));
  checked.textContent = 'Canadian availability · ' + today;
  count.textContent = matches.length + (matches.length === 1 ? ' title' : ' titles') + ' with recent listings';
  if (!matches.length) {
    out.innerHTML = '<div class="empty">No current Canadian listings match these filters. Try another filter or check back after the catalogue is refreshed.</div>';
    return;
  }
  out.innerHTML = matches.map(({t,available}) =>
    '<article class="tonight-card"><div class="tonight-poster">'+(t.poster?'<img src="'+esc(t.poster)+'" alt="'+esc(t.title)+' promotional artwork" loading="lazy" referrerpolicy="no-referrer">':'')+'</div><div><h3>'+esc(t.title)+'</h3>'+
    available.map(a => '<div class="availability-option"><span class="provider">'+esc(a.access==='theatres'?'IN CANADIAN THEATRES':a.access==='rental'?(a.service&&a.service!=='PVOD rental'?a.service+' · PAID RENTAL':'PVOD · PAID RENTAL'):serviceKey(a)+' · SUBSCRIPTION')+'</span><p>'+esc(a.note||'')+'</p><p class="date">Listing checked '+esc(a.checked)+'</p><a href="'+esc(a.source)+'" target="_blank" rel="noopener noreferrer">Verify Canadian availability ↗</a></div>').join('')+'</div></article>').join('');
  out.querySelectorAll('img').forEach(img=>img.onerror=()=>img.remove());
}
const initial = new URLSearchParams(location.search).get('view');
if (['theatres','either','home'].includes(initial)) form.querySelector('input[name="viewing"][value="' + initial + '"]').checked = true;
form.addEventListener('change',render);
fetch('data.json', {cache:'no-cache'}).then(r=>{
  if(!r.ok) throw Error('Catalogue unavailable');
  return r.json();
}).then(d=>{
  catalogue=d.titles;
  addProviderFilters(currentDate());
  render();
}).catch(()=>{
  count.textContent='Availability temporarily unavailable';
  out.innerHTML='<div class="empty">We couldn’t verify the catalogue, so no recommendations are shown.</div>';
});
