/* Kantoor: de agents als poppetjes aan hun bureau, gekleurd naar status uit agents/status.json */

const KANTOOR_ROLLEN = {
  Kanaalmanager: { shirt: '#ffb020', prop: '📋', taak: 'Houdt het overzicht: pijplijn, voorraad en de lessen uit jouw feedback.' },
  Trendspotter: { shirt: '#338ced', prop: '🔭', taak: 'Zoekt op maandag en donderdag onderwerpen die nu spelen.' },
  Scriptschrijver: { shirt: '#e85d9a', prop: '✏️', taak: 'Schrijft het script en bedenkt de scènes.' },
  Feitenchecker: { shirt: '#2fbf5b', prop: '🔍', taak: 'Controleert elke bewering met twee bronnen.' },
  Studio: { shirt: '#9b6bff', prop: '🎬', taak: 'Maakt de video: tekeningen, stem en ondertitels.' },
  Verpakker: { shirt: '#ff7a45', prop: '📦', taak: 'Schrijft titels, beschrijvingen en hashtags.' },
  Planner: { shirt: '#36c3c3', prop: '🗓️', taak: 'Zet goedgekeurde video\'s klaar om te posten.' },
  Analist: { shirt: '#c8c8d0', prop: '📊', taak: 'Haalt elke ochtend cijfers en reacties op.' },
};
const KANTOOR_STAAT = {
  werkt: { label: 'Aan het werk', pill: 'ok' },
  klaar: { label: 'Klaar', pill: 'ok' },
  slaapt: { label: 'Slaapt (klaar)', pill: '' },
  wacht: { label: 'Wacht', pill: 'wacht' },
  fout: { label: 'Er ging iets mis', pill: 'fout' },
};
const kantoorNacht = () => { const u = new Date().getHours(); return u >= 22 || u < 7; };

function kantoorStaat(a) {
  if (a.status === 'fout') return 'fout';
  if (a.status === 'wacht') return 'wacht';
  const recent = a.laatst && (Date.now() - new Date(a.laatst)) < 3 * 3600e3;
  if (recent) return 'werkt';
  return kantoorNacht() ? 'slaapt' : 'klaar';
}

function kantoorBureau(a, i) {
  const rol = KANTOOR_ROLLEN[a.naam] || { shirt: '#8a8a94', prop: '🤖', taak: '' };
  const st = kantoorStaat(a);
  const x = (i % 2) * 180, y = Math.floor(i / 2) * 130;
  const scherm = { werkt: '#7fe0ff', klaar: '#3b4a5a', slaapt: '#1d232b', wacht: '#ffd166', fout: '#ff6b6b' }[st];
  const teken = {
    werkt: '<g class="k-dots"><circle cx="-8" cy="0" r="2.6"/><circle cx="0" cy="0" r="2.6"/><circle cx="8" cy="0" r="2.6"/></g>',
    klaar: '<text class="k-ico" x="0" y="5">☕</text>',
    slaapt: '<text class="k-zz" x="0" y="5">z<tspan dy="-5" font-size="10">z</tspan></text>',
    wacht: '<g class="k-alarm"><circle r="10" fill="#ffd166"/><text x="0" y="5" fill="#1a1200">!</text></g>',
    fout: '<g class="k-alarm"><circle r="10" fill="#ff6b6b"/><text x="0" y="5" fill="#fff">✕</text></g>',
  }[st];
  // Armen: werkt = typen, wacht = zwaaien, fout = handen op het hoofd, anders rustig
  const armen = {
    werkt: '<path class="k-arm k-typ" d="M-11 66 L6 80"/><path class="k-arm k-typ2" d="M11 66 L24 80"/>',
    wacht: '<path class="k-arm" d="M-11 66 L-4 80"/><path class="k-arm k-zwaai" d="M11 64 L24 44"/>',
    fout: '<path class="k-arm" d="M-11 64 L-14 40"/><path class="k-arm" d="M11 64 L14 40"/>',
  }[st] || '<path class="k-arm" d="M-11 66 L-6 82"/><path class="k-arm" d="M11 66 L20 80"/>';
  const ogen = st === 'slaapt'
    ? '<path d="M-6 40 h4 M3 40 h4" stroke="#2b2b2b" stroke-width="1.8" stroke-linecap="round"/>'
    : st === 'fout'
      ? '<path d="M-7 38 l3 3 m0 -3 l-3 3 M3 38 l3 3 m0 -3 l-3 3" stroke="#2b2b2b" stroke-width="1.6" stroke-linecap="round"/>'
      : '<circle cx="-4" cy="40" r="1.8" fill="#2b2b2b"/><circle cx="5" cy="40" r="1.8" fill="#2b2b2b"/>';
  const mond = st === 'fout' ? '<path d="M-4 49 q4 -4 8 0" stroke="#2b2b2b" stroke-width="1.6" fill="none"/>'
    : st === 'slaapt' ? '<circle cx="1" cy="48" r="1.6" fill="#2b2b2b"/>'
    : '<path d="M-4 46 q4 4 8 0" stroke="#2b2b2b" stroke-width="1.6" fill="none"/>';
  const rook = st === 'fout' ? '<g class="k-rook"><circle cx="118" cy="44" r="5"/><circle cx="124" cy="36" r="6"/><circle cx="116" cy="28" r="5"/></g>' : '';
  return `
  <g class="k-bureau k-${st}" transform="translate(${x},${y})" data-i="${i}" role="button" tabindex="0"
     aria-label="${esc(a.naam)}: ${esc(KANTOOR_STAAT[st].label)}">
    <rect class="k-vak" x="6" y="4" width="168" height="122" rx="14"/>
    <g class="k-persoon" transform="translate(58,0)">
      <g class="k-lijf">
        <rect x="-13" y="56" width="26" height="34" rx="10" fill="${rol.shirt}"/>
        ${armen}
        <g class="k-hoofd"><circle cx="0" cy="42" r="13" fill="#f3d2b3"/>${ogen}${mond}</g>
      </g>
      <g transform="translate(0,14)">${teken}</g>
    </g>
    <rect x="96" y="50" width="46" height="32" rx="4" fill="#2a2a30"/>
    <rect class="k-scherm" x="99" y="53" width="40" height="26" rx="2" fill="${scherm}"/>
    <rect x="115" y="82" width="8" height="6" fill="#2a2a30"/>
    ${rook}
    <rect x="16" y="86" width="148" height="10" rx="3" fill="#8b5e3c"/>
    <rect x="22" y="96" width="6" height="16" fill="#6b4529"/><rect x="152" y="96" width="6" height="16" fill="#6b4529"/>
    <text x="30" y="84" font-size="16">${rol.prop}</text>
    <text class="k-naam" x="90" y="120">${esc(a.naam)}</text>
  </g>`;
}

function schermKantoor() {
  const agents = (D.agents.agents || []);
  const staten = agents.map(kantoorStaat);
  const tel = s => staten.filter(x => x === s).length;
  const nacht = kantoorNacht();
  const hoogte = Math.ceil(agents.length / 2) * 130 + 10;
  scherm.innerHTML = `
    <h1>Kantoor</h1>
    <p class="muted small">${tel('werkt')} aan het werk · ${tel('klaar') + tel('slaapt')} klaar · ${tel('wacht')} wacht · ${tel('fout')} fout${nacht ? ' · het is nacht, de lampen zijn gedimd' : ''}</p>
    ${agents.length ? `
    <div class="kantoor ${nacht ? 'nacht' : ''}">
      <svg viewBox="0 0 360 ${hoogte}" role="group" aria-label="Kantoor met ${agents.length} agents">
        ${agents.map(kantoorBureau).join('')}
      </svg>
    </div>
    <div class="card" id="kantoorInfo"><p class="muted small">Tik op een bureau om te zien wat die agent doet.</p></div>
    <p class="small muted">Blauw scherm met typende handen: de agent was de afgelopen 3 uur bezig. Geel uitroepteken: wacht ergens op. Rood met rook: er ging iets mis.</p>
    ` : '<div class="card"><p class="leeg">Nog geen agents actief.</p></div>'}
    <button class="btn vol" id="ververs">↻ Vernieuwen</button>
  `;
  const toon = i => {
    const a = agents[i], st = staten[i], rol = KANTOOR_ROLLEN[a.naam] || {};
    document.querySelectorAll('.k-bureau').forEach(g => g.classList.toggle('gekozen', g.dataset.i == i));
    $('#kantoorInfo').innerHTML = `
      <div class="rij"><h3>${esc(rol.prop || '🤖')} ${esc(a.naam)}</h3><span class="pill ${KANTOOR_STAAT[st].pill}">${esc(KANTOOR_STAAT[st].label)}</span></div>
      ${rol.taak ? `<p class="small muted">${esc(rol.taak)}</p>` : ''}
      <p>${esc(a.bericht || 'Geen bericht.')}</p>
      <p class="small muted">${a.laatst ? 'Laatst actief ' + wanneer(a.laatst) : 'Nog niet actief geweest'}</p>`;
  };
  document.querySelectorAll('.k-bureau').forEach(g => {
    g.onclick = () => toon(+g.dataset.i);
    g.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toon(+g.dataset.i); } };
  });
  const eerst = staten.findIndex(s => s === 'fout' || s === 'wacht');
  if (eerst >= 0) toon(eerst);
  $('#ververs').onclick = e => bezig(e.target, async () => { await laad(true); router(); });
}
