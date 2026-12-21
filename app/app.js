/* Kanaal-app: schermen en navigatie */

const $ = sel => document.querySelector(sel);
const scherm = $('#scherm');

const STATUS = {
  idee: { label: 'Idee', ico: '💡' },
  script: { label: 'Script', ico: '📝' },
  video: { label: 'Video in de maak', ico: '🎞️' },
  wacht: { label: 'Wacht op jou', ico: '👀' },
  goedgekeurd: { label: 'Goedgekeurd', ico: '✅' },
  gepland: { label: 'Gepland', ico: '🗓️' },
  online: { label: 'Online', ico: '🚀' },
  afgekeurd: { label: 'Afgekeurd', ico: '↩️' },
  teruggetrokken: { label: 'Teruggetrokken', ico: '⏸️' },
};
const PIJPLIJN_VOLGORDE = ['idee', 'script', 'video', 'wacht', 'goedgekeurd', 'gepland', 'online'];
const AFKEUR_CHIPS = ['Hook te traag', 'Niet grappig', 'Feit klopt niet', 'Stem raar', 'Te lang', 'Saai onderwerp', 'Beeld klopt niet'];

/* ---------- hulpjes ---------- */

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function getal(n) { return (n ?? 0).toLocaleString('nl-NL'); }
function wanneer(iso) {
  if (!iso) return '';
  const d = new Date(iso), diff = (d - Date.now()) / 60000;
  const abs = Math.abs(diff);
  let t;
  if (abs < 60) t = `${Math.round(abs)} min`;
  else if (abs < 60 * 24) t = `${Math.round(abs / 60)} uur`;
  else t = `${Math.round(abs / 1440)} dagen`;
  return diff < 0 ? `${t} geleden` : `over ${t}`;
}
function datumTijd(iso) {
  return iso ? new Date(iso).toLocaleString('nl-NL', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';
}
function deltaHtml(nu, vorige) {
  if (vorige == null) return '';
  const d = nu - vorige;
  if (d === 0) return '<span class="delta">gelijk</span>';
  return `<span class="delta ${d > 0 ? 'plus' : 'min'}">${d > 0 ? '▲' : '▼'} ${getal(Math.abs(d))} t.o.v. vorige week</span>`;
}
let toastTimer;
function toast(tekst) {
  const t = $('#toast'); t.textContent = tekst; t.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.hidden = true, 3200);
}
function markdown(md) {
  // Kleine, veilige markdown: koppen, lijsten, vet, cursief
  const regels = esc(md || '').split('\n');
  let html = '', inLijst = false;
  for (const r of regels) {
    const inline = s => s.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\*(.+?)\*/g, '<i>$1</i>');
    if (/^\s*[-*] /.test(r)) { if (!inLijst) { html += '<ul>'; inLijst = true; } html += `<li>${inline(r.replace(/^\s*[-*] /, ''))}</li>`; continue; }
    if (inLijst) { html += '</ul>'; inLijst = false; }
    if (/^#{1,4} /.test(r)) html += `<h3>${inline(r.replace(/^#+ /, ''))}</h3>`;
    else if (r.trim()) html += `<p>${inline(r)}</p>`;
  }
  if (inLijst) html += '</ul>';
  return html;
}
async function bezig(knop, fn) {
  const oud = knop.innerHTML; knop.disabled = true; knop.textContent = 'Bezig…';
  try { await fn(); } catch (e) { console.error(e); toast('Mislukt: ' + e.message); knop.disabled = false; knop.innerHTML = oud; }
}
function demoNotitie() { if (Data.cache.demo) toast('Demomodus: dit wordt niet echt opgeslagen'); }

/* ---------- laden ---------- */

let D = null;
async function laad(forceer = false) {
  if (D && !forceer) return D;
  try {
    D = await Data.laadAlles();
  } catch (e) {
    console.error(e);
    const oud = Data.laatsteCache();
    if (oud) { Data.cache = oud; D = oud; toast('Geen verbinding, je ziet de laatst bekende gegevens'); }
    else throw e;
  }
  updateKop();
  return D;
}
function updateKop() {
  const i = Instellingen.lees();
  $('#kanaalnaam').textContent = i.kanaalnaam || 'Jouw Kanaal';
  $('#modus').textContent = D.demo ? 'Demomodus · voorbeelddata' : (D.geladen ? 'Bijgewerkt ' + wanneer(D.geladen) : '');
  const n = D.kaarten.filter(k => k.status === 'wacht').length;
  const b = $('#badge'); b.hidden = n === 0; b.textContent = n;
  if ('setAppBadge' in navigator) { n ? navigator.setAppBadge(n).catch(() => {}) : navigator.clearAppBadge().catch(() => {}); }
}

/* ---------- router ---------- */

const ROUTES = {
  vandaag: schermVandaag,
  goedkeuren: schermGoedkeuren,
  pijplijn: schermPijplijn,
  cijfers: schermCijfers,
  reacties: schermReacties,
  kantoor: schermKantoor,
  instellingen: schermInstellingen,
};
async function router() {
  const [naam, ...rest] = (location.hash.replace(/^#\/?/, '') || 'vandaag').split('/');
  const fn = ROUTES[naam] || schermVandaag;
  document.querySelectorAll('.tabbar a').forEach(a => a.classList.toggle('actief', a.dataset.tab === naam));
  if (!D) scherm.innerHTML = '<div class="laden">Laden…</div>';
  try {
    await laad();
    scherm.innerHTML = '';
    await fn(rest.map(decodeURIComponent));
    window.scrollTo(0, 0);
  } catch (e) {
    console.error(e);
    scherm.innerHTML = `<div class="card"><h3>Kon niets laden</h3><p class="muted">${esc(e.message)}</p>
      <p class="small muted">Klopt je repo-naam en token? Kijk bij Instellingen.</p>
      <a class="btn primair" href="#/instellingen">Naar instellingen</a></div>`;
  }
}
window.addEventListener('hashchange', router);

/* ---------- 1. Vandaag ---------- */

function schermVandaag() {
  const wachtend = D.kaarten.filter(k => k.status === 'wacht');
  const voorraad = D.kaarten.filter(k => ['goedgekeurd', 'gepland'].includes(k.status)).length;
  const s = D.stats || {};
  const doel = s.doelen || { abonnees: 1000, kijkuren: 8000 };
  const pct = (a, b) => Math.min(100, Math.round(((a || 0) / b) * 100));
  const agents = (D.agents.agents || []);
  const fouten = agents.filter(a => a.status === 'fout').length;
  const ond = D.onderwerpen;
  const openOnderwerpen = ond && ond.automatisch_door_op && new Date(ond.automatisch_door_op) > Date.now();

  scherm.innerHTML = `
    ${meldingBanner()}
    <div class="card hero ${wachtend.length ? '' : 'rustig'}">
      ${wachtend.length ? `
        <div class="hero-getal">${wachtend.length}</div>
        <p><b>${wachtend.length === 1 ? 'video wacht' : "video's wachten"} op jou</b></p>
        <a class="btn primair vol groot" href="#/goedkeuren">Bekijken</a>` : `
        <h3>Niets te doen 🎉</h3>
        <p class="muted">Geen video's die op je wachten. De agents zijn bezig.</p>`}
      <p class="small muted" style="margin-top:10px">Voorraad: ${voorraad} ${voorraad === 1 ? 'video' : "video's"} goedgekeurd of gepland${voorraad < 2 ? ' · <b style="color:var(--warn)">bijna op</b>' : ''}</p>
    </div>

    ${openOnderwerpen ? `<a class="card lijst-item" href="#/pijplijn" style="display:flex">
      <div class="mini">🗒️</div><div><b>Onderwerpen van deze week</b><div class="small muted">Gaan ${wanneer(ond.automatisch_door_op)} automatisch door. Tik om er een te schrappen.</div></div></a>` : ''}

    <h2>Afgelopen 7 dagen</h2>
    <div class="grid2">
      <div class="tegel"><div class="label">Nieuwe abonnees</div><div class="waarde">${getal(s.abonnees_7d)}</div>${deltaHtml(s.abonnees_7d, s.abonnees_7d_vorige)}</div>
      <div class="tegel"><div class="label">Totaal abonnees</div><div class="waarde">${getal(s.abonnees)}</div></div>
      <div class="tegel"><div class="label">Views Shorts</div><div class="waarde">${getal(s.views_shorts_7d)}</div>${deltaHtml(s.views_shorts_7d, s.views_shorts_7d_vorige)}</div>
      <div class="tegel"><div class="label">Views lange video's</div><div class="waarde">${getal(s.views_lang_7d)}</div>${deltaHtml(s.views_lang_7d, s.views_lang_7d_vorige)}</div>
    </div>

    <h2>Doelen</h2>
    <div class="card">
      <div class="rij"><span>Abonnees</span><span class="muted small">${getal(s.abonnees)} / ${getal(doel.abonnees)}</span></div>
      <div class="balk" role="progressbar" aria-valuenow="${pct(s.abonnees, doel.abonnees)}" aria-valuemin="0" aria-valuemax="100"><span style="width:${pct(s.abonnees, doel.abonnees)}%"></span></div>
      <div class="rij" style="margin-top:12px"><span>Kijkuren (lange video's)</span><span class="muted small">${getal(s.kijkuren_totaal)} / ${getal(doel.kijkuren)}</span></div>
      <div class="balk" role="progressbar" aria-valuenow="${pct(s.kijkuren_totaal, doel.kijkuren)}" aria-valuemin="0" aria-valuemax="100"><span style="width:${pct(s.kijkuren_totaal, doel.kijkuren)}%"></span></div>
      <p class="small muted" style="margin-top:8px">Nodig voor geld van YouTube: 1.000 abonnees en 8.000 kijkuren. Shorts-views tellen niet mee voor de kijkuren.</p>
    </div>

    <h2>Agents ${fouten ? `<span class="pill fout">${fouten} fout</span>` : ''} <a href="#/kantoor" class="small" style="float:right;font-weight:400">Naar het kantoor ›</a></h2>
    <div class="card">
      ${agents.length ? agents.map(a => `
        <div class="agent">
          <span class="bol ${esc(a.status)}" aria-hidden="true"></span>
          <div style="flex:1"><b>${esc(a.naam)}</b><div class="small muted">${esc(a.bericht || '')}</div></div>
          <div style="text-align:right"><div class="status-tekst">${{ ok: 'Loopt', wacht: 'Wacht', fout: 'Fout' }[a.status] || esc(a.status)}</div><div class="small muted">${wanneer(a.laatst)}</div></div>
        </div>`).join('') : '<p class="leeg">Nog geen agents actief.</p>'}
    </div>
    <button class="btn vol" id="ververs">↻ Vernieuwen</button>
  `;
  $('#ververs').onclick = e => bezig(e.target, async () => { await laad(true); router(); });
  koppelMeldingBanner();
}

function meldingBanner() {
  if (D.demo) return `<div class="card melding-banner"><b>Je bekijkt voorbeelddata</b><p class="small">Kanaalnaam en personages liggen nog niet vast. Koppel het prikbord bij Instellingen zodra het er is.</p></div>`;
  const ondersteund = 'Notification' in window && 'serviceWorker' in navigator && 'PushManager' in window;
  if (!ondersteund) {
    const ios = /iPhone|iPad/.test(navigator.userAgent);
    return ios && !navigator.standalone ? `<div class="card melding-banner"><b>Meldingen aanzetten?</b><p class="small">Open deze pagina in Safari, tik op Deel ⬆️ en kies <b>Zet op beginscherm</b>. Open de app daarna vanaf je beginscherm.</p></div>` : '';
  }
  if (Notification.permission === 'default') return `<div class="card melding-banner"><b>Meldingen staan nog uit</b><p class="small">Dan krijg je een berichtje als er een video klaarstaat.</p><button class="btn primair" id="zetMeldingenAan">Meldingen aanzetten</button></div>`;
  return '';
}
function koppelMeldingBanner() {
  const k = $('#zetMeldingenAan');
  if (k) k.onclick = () => bezig(k, async () => { await Push.aanzetten(); router(); });
}

/* ---------- 2. Goedkeuren ---------- */

async function schermGoedkeuren([id]) {
  const wachtend = D.kaarten.filter(k => k.status === 'wacht');
  if (!id) {
    if (wachtend.length === 1) { location.replace('#/goedkeuren/' + encodeURIComponent(wachtend[0].id)); return; }
    const gepland = D.kaarten.filter(k => ['goedgekeurd', 'gepland'].includes(k.status));
    scherm.innerHTML = `<h1>Goedkeuren</h1>
      ${wachtend.length ? wachtend.map(kaartItem).join('') : '<div class="card"><p class="muted">Niets om te keuren. Je krijgt een melding zodra er iets klaarstaat.</p></div>'}
      <h2>Goedgekeurd en gepland</h2>
      ${gepland.length ? gepland.map(kaartItem).join('') : '<p class="leeg">Nog niets gepland.</p>'}`;
    return;
  }
  const k = Data.kaart(id);
  if (!k) { scherm.innerHTML = '<div class="card">Deze video bestaat niet (meer).</div>'; return; }
  const fc = k.feitencheck;
  const verticaal = k.type !== 'lang';
  const kanKeuren = k.status === 'wacht';
  const kanTerugtrekken = ['goedgekeurd', 'gepland'].includes(k.status) && (!k.gepland_op || new Date(k.gepland_op) > Date.now());

  scherm.innerHTML = `
    <a href="#/goedkeuren" class="small">‹ Terug</a>
    <div class="video-wrap ${verticaal ? 'verticaal' : ''}" id="videoVak"><div class="video-leeg">Video laden…</div></div>
    <div class="card">
      <span class="pill ${k.status === 'wacht' ? 'wacht' : ''}">${STATUS[k.status]?.ico || ''} ${esc(STATUS[k.status]?.label || k.status)}</span>
      <span class="pill">${esc(k.serie || '')}</span> <span class="pill">${k.type === 'lang' ? 'Lange video' : 'Short'}${k.duur ? ' · ' + k.duur + ' s' : ''}</span>
      <h3 style="margin-top:10px">${esc(k.titel)}</h3>
      ${k.titel_b ? `<p class="small muted">Titel B (A/B-test): ${esc(k.titel_b)}</p>` : ''}
      <p class="small" style="white-space:pre-wrap">${esc(k.beschrijving || '')}</p>
      ${k.thumbnail ? `<img class="thumb" id="thumb" alt="Thumbnail">` : ''}
      ${fc ? `<details><summary>✔️ Feitencheck: ${fc.claims ?? '?'} claims, ${fc.bronnen_per_claim ?? '?'} bronnen per claim</summary>
        <ul>${(fc.items || []).map(i => `<li>${esc(i.claim)}<br>${(i.bronnen || []).map(b => `<a href="${esc(b)}" target="_blank" rel="noopener">${esc(new URL(b, location.href).hostname)}</a>`).join(' · ')}</li>`).join('')}</ul></details>` : ''}
      ${k.gepland_op ? `<p class="small" style="margin-top:10px">🗓️ Gepland: <b>${datumTijd(k.gepland_op)}</b> (${wanneer(k.gepland_op)})</p>` : ''}
      ${k.handmatig_uploaden ? handmatigBlok(k) : ''}
    </div>

    ${kanKeuren ? `
      <div class="card">
        <label class="veld" for="tijd">Publiceren op</label>
        <input type="datetime-local" id="tijd" value="${k.voorstel_publicatie ? lokaal(k.voorstel_publicatie) : ''}">
        <p class="small muted">Voorstel van de Planner. Leeg laten = de Planner kiest het beste moment.</p>
        <label class="veld" for="opmerking">Opmerking voor de agents (mag leeg)</label>
        <textarea id="opmerking" class="kort" placeholder="Bijvoorbeeld: leuk, maar volgende keer een kortere hook"></textarea>
        <div class="knoppen">
          <button class="btn rood groot" id="afkeuren">❌ Afkeuren</button>
          <button class="btn groen groot" id="goedkeuren">✅ Goedkeuren</button>
        </div>
      </div>
      <div class="card" id="afkeurVak" hidden>
        <h3>Wat moet er anders?</h3>
        <div class="chips">${AFKEUR_CHIPS.map(c => `<button class="chip" data-chip="${esc(c)}">${esc(c)}</button>`).join('')}</div>
        <textarea id="feedback" placeholder="Eén zin is genoeg, bijvoorbeeld: de grap aan het eind valt niet goed"></textarea>
        <button class="btn primair vol" id="verstuurAfkeur" style="margin-top:10px">Terugsturen naar de agents</button>
      </div>` : ''}
    ${kanTerugtrekken ? `<button class="btn rood vol" id="terugtrekken">⏸️ Toch niet publiceren (terugtrekken)</button>` : ''}
    ${k.youtube_url ? `<a class="btn vol" href="${esc(k.youtube_url)}" target="_blank" rel="noopener">Bekijk op YouTube</a>` : ''}
  `;

  laadMedia(k);
  if (k.handmatig_uploaden) koppelHandmatig(k);

  if (kanKeuren) {
    $('#goedkeuren').onclick = e => bezig(e.target, async () => {
      const t = $('#tijd').value;
      const opmerking = $('#opmerking').value.trim();
      await Data.zetStatus(k.id, 'goedgekeurd', {
        ...(t ? { gewenste_publicatie: new Date(t).toISOString() } : {}),
        ...(opmerking ? { opmerking, opmerking_verwerkt: false } : {}),
      }, `${k.id} goedgekeurd`);
      demoNotitie(); updateKop();
      toast(opmerking ? 'Goedgekeurd! De agents lezen je opmerking.' : 'Goedgekeurd! De Planner pakt hem op.');
      volgende();
    });
    $('#afkeuren').onclick = () => {
      // Al iets getypt bij de opmerking? Neem dat mee, zodat het niet verloren gaat.
      if (!$('#feedback').value.trim()) $('#feedback').value = $('#opmerking').value;
      $('#afkeurVak').hidden = false; $('#afkeurVak').scrollIntoView({ behavior: 'smooth' });
    };
    scherm.querySelectorAll('.chip').forEach(c => c.onclick = () => c.classList.toggle('aan'));
    $('#verstuurAfkeur').onclick = e => {
      const chips = [...scherm.querySelectorAll('.chip.aan')].map(c => c.dataset.chip);
      const tekst = $('#feedback').value.trim();
      if (!chips.length && !tekst) { toast('Kies een reden of typ een zin'); return; }
      bezig(e.target, async () => {
        await Data.zetStatus(k.id, 'afgekeurd', { feedback: { redenen: chips, tekst }, feedback_verwerkt: false }, `${k.id} afgekeurd`);
        demoNotitie(); updateKop();
        toast('Teruggestuurd met je feedback.');
        volgende();
      });
    };
  }
  if (kanTerugtrekken) {
    $('#terugtrekken').onclick = e => {
      if (!confirm('Deze video niet publiceren?')) return;
      bezig(e.target, async () => {
        await Data.zetStatus(k.id, 'teruggetrokken', {}, `${k.id} teruggetrokken`);
        demoNotitie(); toast('Teruggetrokken. Hij gaat niet online.'); router();
      });
    };
  }
  scherm.querySelectorAll('[data-kopieer]').forEach(b => b.onclick = async () => {
    await navigator.clipboard.writeText(b.dataset.kopieer); toast('Gekopieerd');
  });
}
function volgende() {
  const nog = D.kaarten.find(k => k.status === 'wacht');
  location.hash = nog ? '#/goedkeuren/' + encodeURIComponent(nog.id) : '#/vandaag';
}
function lokaal(iso) {
  const d = new Date(iso); d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
}
function hashtags(k) {
  const lijst = (k.hashtags && k.hashtags.length ? k.hashtags : (k.tags || []).slice(0, 3));
  const h = lijst.map(t => '#' + String(t).replace(/^#/, '').replace(/\s+/g, ''));
  if (k.type !== 'lang' && !h.some(t => t.toLowerCase() === '#shorts')) h.push('#shorts');
  return h.join(' ');
}
function uploadTekst(k) {
  const b = k.beschrijving || '';
  return /(^|\s)#\w/.test(b) ? b : (b + '\n\n' + hashtags(k)).trim();
}
function handmatigBlok(k) {
  if (!['goedgekeurd', 'gepland'].includes(k.status)) return '';
  const tijd = k.gewenste_publicatie || k.voorstel_publicatie;
  return `<details open><summary>📲 Zelf uploaden (2 minuten)</summary>
    <div class="chips" style="margin:8px 0">
      <button class="chip" id="bewaarVideo">💾 Bewaar video</button>
      ${k.type === 'lang' && k.thumbnail ? '<button class="chip" id="bewaarThumb">🖼️ Bewaar thumbnail</button>' : ''}
      <button class="chip" data-kopieer="${esc(k.titel)}">📋 Kopieer titel</button>
      <button class="chip" data-kopieer="${esc(uploadTekst(k))}">📋 Kopieer beschrijving + hashtags</button>
    </div>
    <ol class="small" style="padding-left:18px">
      <li>Tik <b>Bewaar video</b> › <b>Bewaar video</b> (komt in Foto's).</li>
      <li>Open de YouTube-app en kies rechtsboven het kanaal <b>Explained Badly</b>.</li>
      <li>Tik <b>+</b> › <b>Een video uploaden</b> › kies de video › <b>Volgende</b>.</li>
      <li>Plak de titel. Tik op beschrijving en plak de beschrijving.</li>
      <li>Zichtbaarheid: ${tijd ? `<b>Plannen</b> op ${datumTijd(tijd)}` : '<b>Openbaar</b>'}.</li>
      <li>Doelgroep: <b>Nee, niet speciaal voor kinderen</b>. Tik <b>Video uploaden</b>.</li>
    </ol>
    <p class="small muted">Ondertitels zitten al in de video${k.type === 'lang' ? '. Thumbnail instellen kan in de YouTube Studio-app.' : ' en een thumbnail is bij Shorts niet nodig.'}</p>
    <button class="btn groen vol" id="geupload" style="margin-top:8px">✅ Geüpload</button>
  </details>`;
}
async function maakBestand(bron, naam) {
  const url = await mediaUrl(bron);
  if (!url) return null;
  const blob = await (await fetch(url)).blob();
  return { url, file: new File([blob], naam, { type: blob.type || (naam.endsWith('.jpg') ? 'image/jpeg' : 'video/mp4') }) };
}
async function bewaarBestand(klaar, naam) {
  const r = await klaar;
  if (!r) { toast('Geen bestand gevonden'); return; }
  if (navigator.canShare && navigator.canShare({ files: [r.file] })) {
    try { await navigator.share({ files: [r.file] }); } catch (e) { if (e.name !== 'AbortError') toast('Delen mislukt'); }
  } else {
    const a = document.createElement('a'); a.href = r.url; a.download = naam; document.body.appendChild(a); a.click(); a.remove();
  }
}
function koppelHandmatig(k) {
  const bv = $('#bewaarVideo');
  if (bv) { const klaar = maakBestand(k.video, `${k.id}.mp4`).catch(() => null); bv.onclick = () => bewaarBestand(klaar, `${k.id}.mp4`); }
  const bt = $('#bewaarThumb');
  if (bt) { const klaar = maakBestand(k.thumbnail, `${k.id}-thumbnail.jpg`).catch(() => null); bt.onclick = () => bewaarBestand(klaar, `${k.id}-thumbnail.jpg`); }
  const gu = $('#geupload'); if (gu) gu.onclick = e => {
    const link = prompt('Geüpload! Plak eventueel de YouTube-link (mag leeg):', '') ;
    if (link === null) return;
    bezig(e.target, async () => {
      await Data.zetStatus(k.id, 'online', link.trim() ? { youtube_url: link.trim() } : {}, `${k.id} handmatig geüpload`);
      demoNotitie(); updateKop(); toast('Top! Staat nu op online.'); router();
    });
  };
}
const blobCache = new Map();
async function mediaUrl(bron) {
  if (!bron) return null;
  if (/^https?:\/\//.test(bron)) return bron;
  if (Data.cache.demo) return null;
  // Per versie bewaren: dezelfde bestandsnaam kan intussen een nieuwe video zijn.
  const sleutel = bron + '@' + ((GitHub.versies || {})[bron] || '');
  if (!blobCache.has(sleutel)) blobCache.set(sleutel, URL.createObjectURL(await GitHub.leesBlob(bron)));
  return blobCache.get(sleutel);
}
async function laadMedia(k) {
  const vak = $('#videoVak');
  try {
    const url = await mediaUrl(k.video);
    if (!url) {
      vak.innerHTML = `<div class="video-leeg">${Data.cache.demo ? '🎬 Hier speelt straks de video af<br><span class="small">(demo, er is nog geen echte video)</span>' : 'Geen video gevonden bij deze kaart.'}</div>`;
    } else {
      vak.innerHTML = `<video src="${esc(url)}" controls playsinline preload="metadata"></video>`;
    }
    if (k.thumbnail) { const t = await mediaUrl(k.thumbnail); if (t) $('#thumb').src = t; else $('#thumb').remove(); }
  } catch (e) {
    vak.innerHTML = `<div class="video-leeg">Video laden mislukt: ${esc(e.message)}</div>`;
  }
}
function kaartItem(k) {
  const st = STATUS[k.status] || { ico: '•', label: k.status };
  const tijd = k.gepland_op ? datumTijd(k.gepland_op) : (k.aangemaakt ? wanneer(k.aangemaakt) : '');
  const klik = ['wacht', 'goedgekeurd', 'gepland', 'online', 'afgekeurd', 'teruggetrokken'].includes(k.status);
  const inhoud = `<div class="mini">${st.ico}</div>
    <div style="flex:1;min-width:0"><b style="display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(k.titel)}</b>
    <div class="small muted">${esc(k.serie || '')} · ${k.type === 'lang' ? 'Lang' : 'Short'}${tijd ? ' · ' + esc(tijd) : ''}</div></div>
    ${k.status === 'wacht' ? '<span class="pill wacht">Keuren</span>' : ''}`;
  return klik ? `<a class="card lijst-item" href="#/goedkeuren/${encodeURIComponent(k.id)}">${inhoud}</a>` : `<div class="card lijst-item">${inhoud}</div>`;
}

/* ---------- 3. Pijplijn ---------- */

function schermPijplijn() {
  const ond = D.onderwerpen;
  const groepen = PIJPLIJN_VOLGORDE.map(s => ({ s, kaarten: D.kaarten.filter(k => k.status === s) }));
  const terug = D.kaarten.filter(k => ['afgekeurd', 'teruggetrokken'].includes(k.status));
  scherm.innerHTML = `
    <h1>Pijplijn</h1>
    ${ond ? `<div class="card">
      <div class="rij"><h3>Onderwerpen ${esc(ond.week || '')}</h3>${ond.automatisch_door_op ? `<span class="small muted">door ${wanneer(ond.automatisch_door_op)}</span>` : ''}</div>
      <p class="small muted">Veeg naar links of tik ✕ om een onderwerp te schrappen. Doe je niets, dan gaan ze automatisch door.</p>
      <div id="onderwerpen">${ond.onderwerpen.map(o => `
        <div class="onderwerp ${o.geschrapt ? 'geschrapt' : ''}" data-id="${esc(o.id)}">
          <div class="titel"><div>${esc(o.titel)}</div><div class="small muted">${esc(o.serie || '')}${o.score ? ' · score ' + o.score : ''}</div></div>
          <button class="chip" data-schrap="${esc(o.id)}" aria-label="${o.geschrapt ? 'Terugzetten' : 'Schrappen'}">${o.geschrapt ? '↺' : '✕'}</button>
        </div>
        ${o.geschrapt ? `<div class="schrap-reden">
          <label class="veld" for="reden-${esc(o.id)}">Waarom niet? (mag leeg)</label>
          <textarea id="reden-${esc(o.id)}" class="kort" placeholder="Bijvoorbeeld: saai, of al te vaak gezien">${esc(o.schrap_reden || '')}</textarea>
          <button class="btn vol" data-reden="${esc(o.id)}">Reden bewaren</button>
        </div>` : ''}`).join('')}</div>
    </div>` : ''}
    ${groepen.map(g => `
      <div class="kolom-kop">${STATUS[g.s].ico} ${STATUS[g.s].label} <span class="aantal">${g.kaarten.length}</span></div>
      ${g.kaarten.length ? g.kaarten.map(kaartItem).join('') : '<div class="leeg">Leeg</div>'}`).join('')}
    ${terug.length ? `<div class="kolom-kop">↩️ Terug naar de agents <span class="aantal">${terug.length}</span></div>${terug.map(kaartItem).join('')}` : ''}
  `;
  const wissel = async (id, el) => {
    const o = ond.onderwerpen.find(x => x.id === id);
    try { await Data.schrapOnderwerp(id, !o.geschrapt); demoNotitie(); schermPijplijn(); }
    catch (e) { toast('Mislukt: ' + e.message); if (el) el.style.transform = ''; }
  };
  scherm.querySelectorAll('[data-schrap]').forEach(b => b.onclick = () => wissel(b.dataset.schrap));
  scherm.querySelectorAll('[data-reden]').forEach(b => b.onclick = () => {
    const tekst = document.getElementById('reden-' + b.dataset.reden).value.trim();
    bezig(b, async () => {
      await Data.bewaarSchrapReden(b.dataset.reden, tekst);
      toast(tekst ? 'Bewaard. De agents leren hiervan.' : 'Reden weggehaald.'); demoNotitie(); schermPijplijn();
    });
  });
  // veeg-om-te-schrappen
  scherm.querySelectorAll('.onderwerp').forEach(el => {
    let x0 = null, dx = 0;
    el.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; dx = 0; }, { passive: true });
    el.addEventListener('touchmove', e => { if (x0 == null) return; dx = Math.min(0, e.touches[0].clientX - x0); el.style.transform = `translateX(${dx}px)`; }, { passive: true });
    el.addEventListener('touchend', () => {
      if (dx < -90) { el.style.opacity = '.4'; wissel(el.dataset.id, el); } else el.style.transform = '';
      x0 = null;
    });
  });
}

/* ---------- 4. Cijfers ---------- */

function staafGrafiek(id, titel, reeks, sleutel) {
  const w = 340, h = 160, l = 40, b = 22, t = 8;
  const max = Math.max(1, ...reeks.map(r => r[sleutel] || 0));
  const stap = niceStap(max), top = Math.ceil(max / stap) * stap;
  const bw = (w - l) / reeks.length;
  const y = v => t + (h - t - b) * (1 - v / top);
  let rooster = '';
  for (let v = 0; v <= top; v += stap) rooster += `<line class="rooster" x1="${l}" x2="${w}" y1="${y(v)}" y2="${y(v)}"/><text class="as" x="${l - 6}" y="${y(v) + 4}" text-anchor="end">${kort(v)}</text>`;
  const staven = reeks.map((r, i) => {
    const v = r[sleutel] || 0, x = l + i * bw + bw * 0.2, bwi = bw * 0.6, yy = y(v), hh = Math.max(0, y(0) - yy);
    const rr = Math.min(4, bwi / 2, hh);
    const pad = hh > 0 ? `M${x},${y(0)} V${yy + rr} Q${x},${yy} ${x + rr},${yy} H${x + bwi - rr} Q${x + bwi},${yy} ${x + bwi},${yy + rr} V${y(0)} Z` : '';
    return `<g data-i="${i}" class="staafgroep"><rect x="${l + i * bw}" y="${t}" width="${bw}" height="${h - t}" fill="transparent"/>
      ${pad ? `<path d="${pad}" fill="var(--chart)" class="staafpad"/>` : ''}
      <text class="as" x="${l + i * bw + bw / 2}" y="${h - 6}" text-anchor="middle">${esc(r.week)}</text></g>`;
  }).join('');
  return `<div class="card"><h3>${esc(titel)}</h3>
    <svg class="grafiek" id="${id}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(titel)} per week">${rooster}${staven}</svg>
    <div class="grafiek-tip" id="${id}-tip">Tik op een staaf voor het getal</div>
    <details><summary>Als tabel</summary><table><tr><th>Week</th><th class="getal">${esc(titel)}</th></tr>
    ${reeks.map(r => `<tr><td>${esc(r.week)}</td><td class="getal">${getal(r[sleutel])}</td></tr>`).join('')}</table></details></div>`;
}
function koppelGrafiek(id, reeks, sleutel, eenheid) {
  const svg = document.getElementById(id);
  svg.querySelectorAll('.staafgroep').forEach(g => {
    const toon = () => {
      svg.querySelectorAll('.staafpad').forEach(p => p.setAttribute('fill', 'var(--chart)'));
      const p = g.querySelector('.staafpad'); if (p) p.setAttribute('fill', '#6fb0f5');
      const r = reeks[g.dataset.i];
      document.getElementById(id + '-tip').innerHTML = `<b style="color:var(--text)">${esc(r.week)}</b>: ${getal(r[sleutel])} ${eenheid}`;
    };
    g.addEventListener('click', toon); g.addEventListener('mouseenter', toon);
  });
}
function niceStap(max) {
  const ruw = max / 4, mag = Math.pow(10, Math.floor(Math.log10(ruw)));
  const n = ruw / mag;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * mag;
}
function kort(v) { return v >= 1e6 ? (v / 1e6).toFixed(1).replace('.0', '') + 'm' : v >= 1000 ? (v / 1000).toFixed(v >= 10000 ? 0 : 1).replace('.0', '') + 'k' : v; }

function schermCijfers() {
  const s = D.stats || {};
  const reeks = s.per_week || [];
  scherm.innerHTML = `
    <h1>Cijfers</h1>
    ${s.bijgewerkt ? `<p class="small muted">Door de Analist bijgewerkt ${wanneer(s.bijgewerkt)}</p>` : ''}
    ${(s.videos || []).length ? `<h2>Per video</h2><div class="card">${s.videos.slice(0, 20).map(videoStand).join('')}</div><p class="small muted"><b>Blijft hangen</b>: kijkt verder dan het eerste beeld (benadering). <b>Afgekeken</b>: hoeveel van de video mensen gemiddeld zien.</p>` : ''}
    ${reeks.length ? '<p class="small muted">De grafieken lopen 2 tot 3 dagen achter op YouTube.</p>' : ''}
    ${reeks.length ? staafGrafiek('g-abo', 'Nieuwe abonnees', reeks, 'abonnees') + staafGrafiek('g-shorts', 'Views Shorts', reeks, 'views_shorts') + staafGrafiek('g-lang', "Views lange video's", reeks, 'views_lang')
      : '<div class="card muted">Nog geen cijfers. De Analist begint zodra er video\'s online staan.</div>'}
    ${(s.top || []).length ? `<h2>Top 5</h2><div class="card">${s.top.map((v, i) => videoRegel(v, i + 1)).join('')}</div>` : ''}
    ${(s.flop || []).length ? `<h2>Minst goed</h2><div class="card">${s.flop.map(v => videoRegel(v)).join('')}</div>` : ''}
    ${s.rapport ? `<h2>Weekrapport</h2><div class="card rapport"><p class="small muted">${datumTijd(s.rapport.datum)}</p>${markdown(s.rapport.tekst)}</div>` : ''}
  `;
  if (reeks.length) {
    koppelGrafiek('g-abo', reeks, 'abonnees', 'nieuwe abonnees');
    koppelGrafiek('g-shorts', reeks, 'views_shorts', 'views');
    koppelGrafiek('g-lang', reeks, 'views_lang', 'views');
  }
}
function videoStand(v) {
  return `<a class="agent" href="${esc(v.url)}" target="_blank" rel="noopener" style="color:inherit;text-decoration:none"><div style="flex:1"><b>${esc(v.titel)}</b><div class="small muted">${wanneer(v.gepubliceerd)} · ${getal(v.reacties)} ${v.reacties === 1 ? 'reactie' : 'reacties'}</div>${kijkStand(v)}</div><div class="small" style="white-space:nowrap;text-align:right">${getal(v.views)} views<br>${getal(v.likes)} likes</div></a>`;
}
function kijkStand(v) {
  if (v.afgekeken_pct == null) return '<div class="small muted">Kijkgedrag volgt na 2 tot 3 dagen</div>';
  return `<div class="small muted">${v.blijft_pct}% blijft hangen · ${v.afgekeken_pct}% afgekeken${v.gemeten_views < 500 ? ' (nog weinig views)' : ''}</div>`;
}
function videoRegel(v, nr) {
  return `<div class="agent"><div style="flex:1"><b>${nr ? nr + '. ' : ''}${esc(v.titel)}</b><div class="small muted">${esc(v.uitleg || '')}</div></div><div class="small" style="white-space:nowrap">${getal(v.views)} views</div></div>`;
}

/* ---------- 5. Reacties ---------- */

let alleenIdeeen = false;
function schermReacties() {
  const lijst = (D.reacties.reacties || []).filter(r => !alleenIdeeen || r.idee)
    .sort((a, b) => (a.beantwoord - b.beantwoord) || (new Date(b.wanneer) - new Date(a.wanneer)));
  const open = (D.reacties.reacties || []).filter(r => !r.beantwoord).length;
  scherm.innerHTML = `
    <h1>Reacties</h1>
    <p class="small muted">${open} nog niet beantwoord. 💡 = goed idee voor een nieuwe video (gemarkeerd door de Analist).</p>
    <div class="chips"><button class="chip ${alleenIdeeen ? '' : 'aan'}" id="f-alle">Alles</button><button class="chip ${alleenIdeeen ? 'aan' : ''}" id="f-idee">💡 Alleen ideeën</button></div>
    <div class="card">${lijst.length ? lijst.map(r => `
      <div class="reactie ${r.beantwoord ? 'beantwoord' : ''}">
        <div class="rij"><b>${r.idee ? '💡 ' : ''}${esc(r.auteur)}</b><span class="small muted">${wanneer(r.wanneer)}</span></div>
        <div class="small muted">bij: ${esc(r.video_titel)}</div>
        <p>${esc(r.tekst)}</p>
        <div class="chips">
          ${r.link ? `<a class="chip" href="${esc(r.link)}" target="_blank" rel="noopener">Beantwoorden in YouTube</a>` : ''}
          <button class="chip" data-reactie="${esc(r.id)}">${r.beantwoord ? '↺ Toch niet gedaan' : '✓ Gedaan'}</button>
        </div>
      </div>`).join('') : '<p class="leeg">Geen reacties.</p>'}</div>`;
  $('#f-alle').onclick = () => { alleenIdeeen = false; schermReacties(); };
  $('#f-idee').onclick = () => { alleenIdeeen = true; schermReacties(); };
  scherm.querySelectorAll('[data-reactie]').forEach(b => b.onclick = () => bezig(b, async () => {
    const r = D.reacties.reacties.find(x => x.id === b.dataset.reactie);
    await Data.markeerReactie(r.id, !r.beantwoord); demoNotitie(); schermReacties();
  }));
}

/* ---------- 6. Instellingen ---------- */

function schermInstellingen() {
  const i = Instellingen.lees();
  const k = D.instellingen || {};
  const el = k.elevenlabs || {};
  const elPct = el.minuten_totaal ? Math.min(100, Math.round((el.minuten_gebruikt || 0) / el.minuten_totaal * 100)) : 0;
  const pushStatus = !('Notification' in window) ? 'Niet beschikbaar in deze browser. Op iPhone: eerst op beginscherm zetten.'
    : Notification.permission === 'granted' ? 'Aan ✅' : Notification.permission === 'denied' ? 'Geblokkeerd. Zet ze aan bij iPhone-instellingen › Meldingen › Kanaal.' : 'Uit';

  scherm.innerHTML = `
    <h1>Instellingen</h1>

    <h2>Uploadritme</h2>
    <div class="card">
      <div class="grid2">
        <div><label class="veld" for="shorts">Shorts per week</label><input id="shorts" type="number" min="0" max="14" value="${k.shorts_per_week ?? 3}"></div>
        <div><label class="veld" for="lang">Lange video's per week</label><input id="lang" type="number" min="0" max="7" value="${k.lang_per_week ?? 1}"></div>
      </div>
    </div>

    <h2>Meldingen</h2>
    <div class="card">
      <p>Status: <b>${pushStatus}</b></p>
      <label class="veld">Stille uren (geen meldingen, behalve fouten)</label>
      <div class="grid2"><input id="stilVan" type="time" value="${k.stille_uren?.van || '22:00'}"><input id="stilTot" type="time" value="${k.stille_uren?.tot || '08:00'}"></div>
      <label style="display:flex;gap:10px;align-items:center;margin-top:12px"><input type="checkbox" id="werkStil" style="width:auto" ${k.werktijd_stil ? 'checked' : ''}> Ook stil tijdens werktijd (ma-vr)</label>
      <div class="grid2" style="margin-top:6px"><input id="werkVan" type="time" value="${k.werktijd?.van || '09:00'}"><input id="werkTot" type="time" value="${k.werktijd?.tot || '17:00'}"></div>
      <div class="knoppen">
        <button class="btn" id="pushAan">${window.Notification?.permission === 'granted' ? 'Opnieuw koppelen' : 'Meldingen aanzetten'}</button>
        <button class="btn" id="pushTest">Testmelding</button>
      </div>
    </div>
    <button class="btn primair vol" id="bewaarKanaal">Ritme en meldingen opslaan</button>

    <h2>Stem (ElevenLabs)</h2>
    <div class="card">
      <div class="rij"><span>Deze maand gebruikt</span><span class="small muted">${el.minuten_gebruikt ?? 0} van ${el.minuten_totaal ?? 30} min</span></div>
      <div class="balk"><span style="width:${elPct}%;${elPct > 85 ? 'background:var(--bad)' : ''}"></span></div>
      <p class="small muted">Nog ${Math.max(0, (el.minuten_totaal ?? 30) - (el.minuten_gebruikt ?? 0)).toFixed(1).replace('.0', '')} minuten over. Bijgehouden door de Studio-agent.</p>
    </div>

    <h2>Koppeling met het prikbord</h2>
    <div class="card">
      <p class="small muted">Deze gegevens blijven alleen op deze telefoon. Zonder repo en token zie je voorbeelddata.</p>
      <label class="veld" for="naam">Kanaalnaam (alleen voor de kop van de app)</label>
      <input id="naam" value="${esc(i.kanaalnaam || '')}" placeholder="Jouw Kanaal">
      <label class="veld" for="repo">Prikbord-repo</label>
      <input id="repo" value="${esc(i.repo || '')}" placeholder="gebruikersnaam/prikbord" autocapitalize="off" autocorrect="off" spellcheck="false">
      <label class="veld" for="token">GitHub-token</label>
      <input id="token" type="password" value="${esc(i.token || '')}" placeholder="github_pat_…" autocapitalize="off" autocorrect="off" spellcheck="false">
      <div class="knoppen">
        <button class="btn" id="ontkoppel">Ontkoppelen</button>
        <button class="btn primair" id="bewaarKoppeling">Opslaan</button>
      </div>
    </div>
    <p class="small muted" style="text-align:center">Kanaal-app v1.0</p>
  `;

  $('#bewaarKanaal').onclick = e => bezig(e.target, async () => {
    await Data.bewaarKanaalInstellingen({
      shorts_per_week: +$('#shorts').value, lang_per_week: +$('#lang').value,
      stille_uren: { van: $('#stilVan').value, tot: $('#stilTot').value },
      werktijd_stil: $('#werkStil').checked, werktijd: { van: $('#werkVan').value, tot: $('#werkTot').value },
    });
    demoNotitie(); if (!D.demo) toast('Opgeslagen. De agents gebruiken dit vanaf nu.');
    schermInstellingen();
  });
  $('#bewaarKoppeling').onclick = e => bezig(e.target, async () => {
    const nieuw = { ...i, kanaalnaam: $('#naam').value.trim(), repo: $('#repo').value.trim().replace(/^https:\/\/github\.com\//, '').replace(/\/$/, ''), token: $('#token').value.trim() };
    Instellingen.bewaar(nieuw);
    Data.cache = null; D = null;
    await laad(true);
    toast(D.demo ? 'Opgeslagen (nog demomodus)' : 'Gekoppeld! ' + D.kaarten.length + ' kaarten gevonden.');
    schermInstellingen();
  });
  $('#ontkoppel').onclick = () => {
    if (!confirm('Repo en token van deze telefoon verwijderen?')) return;
    const { kanaalnaam } = Instellingen.lees();
    Instellingen.bewaar({ kanaalnaam }); localStorage.removeItem('kanaal.cache');
    Data.cache = null; D = null; router();
  };
  $('#pushAan').onclick = e => bezig(e.target, async () => { await Push.aanzetten(); schermInstellingen(); });
  $('#pushTest').onclick = e => bezig(e.target, async () => { await Push.test(); e.target.disabled = false; e.target.textContent = 'Testmelding'; });
}

/* ---------- Pushmeldingen ---------- */

const Push = {
  async aanzetten() {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
      throw new Error('Kan hier niet. Op iPhone: zet de app eerst op je beginscherm via Safari en open hem van daaruit.');
    }
    const toestemming = await Notification.requestPermission();
    if (toestemming !== 'granted') throw new Error('Geen toestemming gegeven voor meldingen');
    if (D.demo) { toast('Meldingen staan aan. Koppel het prikbord om echte meldingen te krijgen.'); return; }
    const sleutel = await Data.vapidSleutel();
    if (!sleutel) throw new Error('app/vapid-public.txt ontbreekt in het prikbord');
    const reg = await navigator.serviceWorker.ready;
    let ab = await reg.pushManager.getSubscription();
    if (ab) await ab.unsubscribe();
    ab = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64urlNaarBytes(sleutel) });
    const apparaat = /iPhone/.test(navigator.userAgent) ? 'iPhone' : /iPad/.test(navigator.userAgent) ? 'iPad' : /Android/.test(navigator.userAgent) ? 'Android' : 'Computer';
    await Data.bewaarPushAbonnement(ab.toJSON(), apparaat);
    toast('Meldingen staan aan 🔔');
  },
  async test() {
    if (!('Notification' in window) || Notification.permission !== 'granted') throw new Error('Zet eerst meldingen aan');
    if (D.demo) {
      const reg = await navigator.serviceWorker.ready;
      await reg.showNotification('🎬 Nieuwe video klaar: Flag Roast #12', { body: 'Tik om te bekijken en goed te keuren (demo)', icon: 'icons/icon-192.png', data: { url: '#/goedkeuren' } });
      return;
    }
    await GitHub.stuurDispatch('melding', { titel: '🔔 Testmelding', tekst: 'Meldingen werken! Zo krijg je straks bericht als een video klaarstaat.', url: '#/vandaag', soort: 'test' });
    toast('Verstuurd via GitHub. De melding komt binnen ±30 seconden.');
  },
};
function b64urlNaarBytes(s) {
  const pad = '='.repeat((4 - s.length % 4) % 4);
  const raw = atob((s + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, c => c.charCodeAt(0));
}

/* ---------- start ---------- */

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(console.error);
navigator.serviceWorker?.addEventListener('message', e => {
  if (e.data && e.data.type === 'open') location.hash = e.data.url;
});
document.addEventListener('visibilitychange', () => {
  const hier = location.hash.replace(/^#\/?/, '').split('/')[0] || 'vandaag';
  if (document.visibilityState === 'visible' && D && !D.demo && ['vandaag', 'pijplijn', 'cijfers', 'goedkeuren'].includes(hier) && !location.hash.match(/goedkeuren\/./))
    laad(true).then(router).catch(() => {});
});
router();
