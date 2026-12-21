/* Datalaag: leest en schrijft het prikbord (privé GitHub-repo).
   Zonder instellingen draait de app in demomodus met voorbeelddata.
   Er staat bewust NIETS geheims of herleidbaars in deze code: repo-naam,
   token en kanaalnaam staan alleen op je eigen telefoon (localStorage). */

const Instellingen = {
  lees() {
    try { return JSON.parse(localStorage.getItem('kanaal.instellingen') || '{}'); }
    catch { return {}; }
  },
  bewaar(obj) { localStorage.setItem('kanaal.instellingen', JSON.stringify(obj)); },
  isDemo() { const i = this.lees(); return !(i.repo && i.token); },
};

/* ---------- GitHub ---------- */

const GitHub = {
  basis() {
    const i = Instellingen.lees();
    return { repo: i.repo, token: i.token, branch: i.branch || 'main' };
  },
  async verzoek(pad, opties = {}) {
    const { token } = this.basis();
    const res = await fetch('https://api.github.com' + pad, {
      ...opties,
      headers: {
        'Authorization': 'Bearer ' + token,
        'Accept': opties.accept || 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        ...(opties.body ? { 'Content-Type': 'application/json' } : {}),
      },
      cache: 'no-store',
    });
    if (!res.ok) {
      const fout = new Error(`GitHub ${res.status} bij ${pad}`);
      fout.status = res.status;
      throw fout;
    }
    return res;
  },
  async leesJSON(bestand, standaard = null) {
    const { repo, branch } = this.basis();
    try {
      const res = await this.verzoek(`/repos/${repo}/contents/${encodePad(bestand)}?ref=${branch}`,
        { accept: 'application/vnd.github.raw+json' });
      return await res.json();
    } catch (e) {
      if (e.status === 404) return standaard;
      throw e;
    }
  },
  async leesBlob(bestand) {
    const { repo, branch } = this.basis();
    const res = await this.verzoek(`/repos/${repo}/contents/${encodePad(bestand)}?ref=${branch}`,
      { accept: 'application/vnd.github.raw+json' });
    return await res.blob();
  },
  /* Schrijf JSON. `wijzig` krijgt de huidige inhoud en geeft de nieuwe terug,
     zodat we bij een gelijktijdige wijziging (409) opnieuw kunnen proberen. */
  async wijzigJSON(bestand, wijzig, bericht) {
    const { repo, branch } = this.basis();
    for (let poging = 0; poging < 3; poging++) {
      let huidig = null, sha;
      try {
        const res = await this.verzoek(`/repos/${repo}/contents/${encodePad(bestand)}?ref=${branch}`);
        const meta = await res.json();
        sha = meta.sha;
        huidig = JSON.parse(b64NaarTekst(meta.content));
      } catch (e) {
        if (e.status !== 404) throw e;
      }
      const nieuw = wijzig(huidig);
      try {
        await this.verzoek(`/repos/${repo}/contents/${encodePad(bestand)}`, {
          method: 'PUT',
          body: JSON.stringify({
            message: `app: ${bericht}`,
            content: tekstNaarB64(JSON.stringify(nieuw, null, 2) + '\n'),
            branch, ...(sha ? { sha } : {}),
          }),
        });
        return nieuw;
      } catch (e) {
        if (e.status === 409 || e.status === 422) continue;
        throw e;
      }
    }
    throw new Error('Opslaan lukte niet na 3 pogingen, probeer het zo nog eens.');
  },
  async kaartPaden() {
    const { repo, branch } = this.basis();
    const res = await this.verzoek(`/repos/${repo}/git/trees/${branch}?recursive=1`);
    const boom = await res.json();
    // Versie per bestand, zodat een vernieuwde video niet uit het geheugen komt.
    this.versies = Object.fromEntries(boom.tree.map(t => [t.path, t.sha]));
    return boom.tree.filter(t => /^prikbord\/[^/]+\/kaart\.json$/.test(t.path)).map(t => t.path);
  },
  async stuurDispatch(type, payload) {
    const { repo } = this.basis();
    await this.verzoek(`/repos/${repo}/dispatches`, {
      method: 'POST',
      body: JSON.stringify({ event_type: type, client_payload: payload }),
    });
  },
};

function encodePad(p) { return p.split('/').map(encodeURIComponent).join('/'); }
function tekstNaarB64(t) {
  const bytes = new TextEncoder().encode(t);
  let s = ''; bytes.forEach(b => s += String.fromCharCode(b));
  return btoa(s);
}
function b64NaarTekst(b) {
  const s = atob(b.replace(/\n/g, ''));
  return new TextDecoder().decode(Uint8Array.from(s, c => c.charCodeAt(0)));
}

/* ---------- Gegevens (demo of echt) ---------- */

const Data = {
  cache: null,

  async laadAlles() {
    if (Instellingen.isDemo()) {
      this.cache = this.cache && this.cache.demo ? this.cache : { demo: true, ...structuredClone(DEMO) };
      return this.cache;
    }
    const paden = await GitHub.kaartPaden();
    const [kaarten, stats, agents, reacties, onderwerpen, instellingen] = await Promise.all([
      Promise.all(paden.map(p => GitHub.leesJSON(p).then(k => k && ({ ...k, _pad: p })).catch(() => null))),
      GitHub.leesJSON('cijfers/stats.json', {}),
      GitHub.leesJSON('agents/status.json', { agents: [] }),
      GitHub.leesJSON('reacties/reacties.json', { reacties: [] }),
      GitHub.leesJSON('onderwerpen/week.json', null),
      GitHub.leesJSON('instellingen.json', {}),
    ]);
    this.cache = {
      demo: false,
      kaarten: kaarten.filter(Boolean),
      stats: stats || {}, agents: agents || { agents: [] },
      reacties: reacties || { reacties: [] }, onderwerpen, instellingen: instellingen || {},
      geladen: new Date().toISOString(),
    };
    try { localStorage.setItem('kanaal.cache', JSON.stringify(this.cache)); } catch {}
    return this.cache;
  },

  laatsteCache() {
    try { return JSON.parse(localStorage.getItem('kanaal.cache')); } catch { return null; }
  },

  kaart(id) { return this.cache && this.cache.kaarten.find(k => k.id === id); },

  /* Kaart bijwerken: status + geschiedenis */
  async zetStatus(id, status, extra = {}, bericht) {
    const geschiedenisRegel = { wanneer: new Date().toISOString(), status, door: 'jij', ...(extra.feedback ? { feedback: extra.feedback } : {}), ...(extra.opmerking ? { opmerking: extra.opmerking } : {}) };
    const pas = k => ({ ...k, ...extra, status, geschiedenis: [...(k.geschiedenis || []), geschiedenisRegel] });
    if (this.cache.demo) {
      const k = this.kaart(id); Object.assign(k, pas(k)); return k;
    }
    const k = this.kaart(id);
    const nieuw = await GitHub.wijzigJSON(k._pad, huidig => pas(huidig || k), bericht || `${id} -> ${status}`);
    Object.assign(k, nieuw);
    return k;
  },

  async schrapOnderwerp(onderwerpId, geschrapt) {
    // Terugzetten haalt ook de reden weg: die geldt dan niet meer.
    await this.wijzigOnderwerp(onderwerpId, ({ schrap_reden, schrap_verwerkt, ...o }) =>
      geschrapt ? { ...o, geschrapt, ...(schrap_reden ? { schrap_reden, schrap_verwerkt } : {}) } : { ...o, geschrapt },
      `onderwerp ${onderwerpId} ${geschrapt ? 'geschrapt' : 'teruggezet'}`);
  },

  /* Waarom een onderwerp geschrapt is; de Redactie en de Trendspotter maken er een les van. */
  async bewaarSchrapReden(onderwerpId, tekst) {
    await this.wijzigOnderwerp(onderwerpId, ({ schrap_reden, schrap_verwerkt, ...o }) =>
      tekst ? { ...o, schrap_reden: tekst, schrap_verwerkt: false } : o,
      `reden bij geschrapt onderwerp ${onderwerpId}`);
  },

  async wijzigOnderwerp(onderwerpId, wijzig, bericht) {
    const pas = w => ({ ...w, onderwerpen: w.onderwerpen.map(o => o.id === onderwerpId ? wijzig(o) : o) });
    if (this.cache.demo) { this.cache.onderwerpen = pas(this.cache.onderwerpen); return; }
    this.cache.onderwerpen = await GitHub.wijzigJSON('onderwerpen/week.json', w => pas(w || this.cache.onderwerpen), bericht);
  },

  async markeerReactie(id, beantwoord) {
    const pas = r => ({ ...r, reacties: r.reacties.map(x => x.id === id ? { ...x, beantwoord } : x) });
    if (this.cache.demo) { this.cache.reacties = pas(this.cache.reacties); return; }
    this.cache.reacties = await GitHub.wijzigJSON('reacties/reacties.json', r => pas(r || this.cache.reacties), `reactie ${id} gemarkeerd`);
  },

  async bewaarKanaalInstellingen(wijzigingen) {
    if (this.cache.demo) { Object.assign(this.cache.instellingen, wijzigingen); return; }
    this.cache.instellingen = await GitHub.wijzigJSON('instellingen.json', i => ({ ...(i || {}), ...wijzigingen }), 'instellingen bijgewerkt');
  },

  async vapidSleutel() {
    if (this.cache.demo) return null;
    const { repo, branch } = GitHub.basis();
    try {
      const res = await GitHub.verzoek(`/repos/${repo}/contents/app/vapid-public.txt?ref=${branch}`, { accept: 'application/vnd.github.raw+json' });
      return (await res.text()).trim();
    } catch { return null; }
  },

  async bewaarPushAbonnement(abonnement, apparaat) {
    const regel = { ...abonnement, apparaat, toegevoegd: new Date().toISOString() };
    await GitHub.wijzigJSON('app/push-abonnementen.json', lijst => {
      const huidig = (lijst && lijst.abonnementen) || [];
      return { abonnementen: [...huidig.filter(a => a.endpoint !== abonnement.endpoint), regel] };
    }, 'pushmeldingen aangezet op ' + apparaat);
  },
};

/* ---------- Demodata (placeholders, kanaalnaam/personages liggen nog niet vast) ---------- */

const nu = Date.now();
const dagen = d => new Date(nu + d * 86400000).toISOString();

const DEMO = {
  kaarten: [
    { id: 'flag-roast-012', titel: 'This flag is basically a math test', serie: 'Flag Roast', type: 'short', status: 'wacht',
      beschrijving: 'Nepal has the only non-rectangular national flag, and the constitution explains how to draw it step by step. #shorts #flags',
      tags: ['flags', 'nepal', 'geography'], duur: 42, video: '', thumbnail: '',
      feitencheck: { claims: 4, bronnen_per_claim: 2, items: [
        { claim: 'Nepal heeft de enige niet-rechthoekige nationale vlag', bronnen: ['https://en.wikipedia.org/wiki/Flag_of_Nepal', 'https://www.britannica.com/topic/flag-of-Nepal'] },
        { claim: 'De grondwet beschrijft de constructie in 24 stappen', bronnen: ['https://en.wikipedia.org/wiki/Flag_of_Nepal', 'https://lawcommission.gov.np'] },
      ] },
      voorstel_publicatie: dagen(1), aangemaakt: dagen(-1), geschiedenis: [] },
    { id: 'weird-history-007', titel: 'Rome had a fire brigade that haggled while your house burned', serie: 'Weird History', type: 'short', status: 'wacht',
      beschrijving: 'Marcus Licinius Crassus ran a private fire brigade with a very questionable business model. #shorts #history',
      duur: 51, video: '', thumbnail: '',
      feitencheck: { claims: 3, bronnen_per_claim: 2, items: [
        { claim: 'Crassus had een eigen brandweer van slaven', bronnen: ['https://en.wikipedia.org/wiki/Marcus_Licinius_Crassus', 'https://www.worldhistory.org/Crassus/'] },
      ] },
      voorstel_publicatie: dagen(2), aangemaakt: dagen(-1), geschiedenis: [] },
    { id: 'lang-003', titel: 'Every flag in Africa, ranked by how weird the story is', serie: 'Lange video', type: 'lang', status: 'video', aangemaakt: dagen(-3) },
    { id: 'brain-bugs-004', titel: 'Why you remember embarrassing moments at 2 AM', serie: 'Brain Bugs', type: 'short', status: 'script', aangemaakt: dagen(-1) },
    { id: 'rocks-002', titel: 'This rock floats', serie: 'Rocks Are Wild', type: 'short', status: 'idee', aangemaakt: dagen(0) },
    { id: 'how-x-005', titel: 'How does VAR know it is offside?', serie: 'How Does X Work?', type: 'short', status: 'idee', aangemaakt: dagen(0) },
    { id: 'who-invented-003', titel: 'The guy who invented the elevator brake was laughed at', serie: 'Who Invented This?', type: 'short', status: 'goedgekeurd', gewenste_publicatie: dagen(0.2), handmatig_uploaden: true, beschrijving: 'Elisha Otis showed off his safety brake by cutting the rope under himself. People still laughed.', tags: ['history', 'inventions'], aangemaakt: dagen(-4) },
    { id: 'flag-roast-011', titel: 'Why does this flag have a gun on it?', serie: 'Flag Roast', type: 'short', status: 'gepland', gepland_op: dagen(1.2), aangemaakt: dagen(-5) },
    { id: 'flag-roast-010', titel: 'The flag that is upside down half the time', serie: 'Flag Roast', type: 'short', status: 'online', youtube_url: 'https://youtube.com', aangemaakt: dagen(-8) },
  ],
  stats: {
    bijgewerkt: dagen(-0.3),
    abonnees: 184, abonnees_7d: 37, abonnees_7d_vorige: 22,
    views_shorts_7d: 12840, views_shorts_7d_vorige: 9100,
    views_lang_7d: 610, views_lang_7d_vorige: 420,
    kijkuren_totaal: 96,
    doelen: { abonnees: 1000, kijkuren: 8000 },
    per_week: [
      { week: 'W46', abonnees: 4, views_shorts: 1200, views_lang: 0 },
      { week: 'W47', abonnees: 9, views_shorts: 3100, views_lang: 0 },
      { week: 'W48', abonnees: 15, views_shorts: 5400, views_lang: 80 },
      { week: 'W49', abonnees: 22, views_shorts: 9100, views_lang: 420 },
      { week: 'W50', abonnees: 37, views_shorts: 12840, views_lang: 610 },
    ],
    videos: [
      { id: 'demo1', titel: 'The flag that is upside down half the time', gepubliceerd: dagen(-3), views: 6200, likes: 310, reacties: 24, blijft_pct: 74, afgekeken_pct: 81, gemeten_views: 5900, url: 'https://youtube.com' },
      { id: 'demo2', titel: 'Napoleon was not short (sort of)', gepubliceerd: dagen(-5), views: 4100, likes: 190, reacties: 41, url: 'https://youtube.com' },
    ],
    top: [
      { titel: 'The flag that is upside down half the time', views: 6200, uitleg: '78% kijkt tot het eind: de hook stelt meteen een vraag.' },
      { titel: 'Napoleon was not short (sort of)', views: 4100, uitleg: 'Mythe ontkrachten werkt; veel reacties met discussie.' },
      { titel: 'Why is Antarctica not a country?', views: 2900, uitleg: 'Goed gedeeld, titel als vraag.' },
      { titel: 'This rock is older than the Moon', views: 2100, uitleg: 'Sterke thumbnail-still.' },
      { titel: 'How does a toilet actually flush?', views: 1700, uitleg: 'Lang bekeken, weinig doorgestuurd.' },
    ],
    flop: [
      { titel: 'The history of the stapler', views: 240, uitleg: 'Kijkers haken af na 4 seconden: hook te lang.' },
      { titel: 'Why the Dutch are tall', views: 310, uitleg: 'Onderwerp al vaak gedaan door grote kanalen.' },
      { titel: 'Geology of Iceland', views: 380, uitleg: 'Titel te algemeen, geen verrassing.' },
    ],
    rapport: { datum: dagen(-4), tekst: '### Wat werkte\n- **Vragen als hook** ("Why does…") scoorden 2x beter dan stellingen.\n- Flag Roast blijft de sterkste serie.\n\n### Wat niet\n- Shorts langer dan 55 seconden verliezen de helft van de kijkers voor het eind.\n\n### Volgende week anders\n- Alle Shorts onder de 50 seconden.\n- Eerste lange video: *Every flag in Africa, ranked*.' },
  },
  agents: { agents: [
    { naam: 'Kanaalmanager', status: 'ok', bericht: 'Weekritme op schema', laatst: dagen(-0.1) },
    { naam: 'Trendspotter', status: 'ok', bericht: '5 onderwerpen voor deze week', laatst: dagen(-2) },
    { naam: 'Scriptschrijver', status: 'ok', bericht: 'Brain Bugs #4 geschreven', laatst: dagen(-0.5) },
    { naam: 'Feitenchecker', status: 'ok', bericht: 'Alles groen', laatst: dagen(-0.4) },
    { naam: 'Studio', status: 'wacht', bericht: 'Rendert lange video (40%)', laatst: dagen(-0.05) },
    { naam: 'Verpakker', status: 'ok', bericht: '2 thumbnails klaar', laatst: dagen(-0.3) },
    { naam: 'Planner', status: 'wacht', bericht: 'Wacht op jouw goedkeuring', laatst: dagen(-0.3) },
    { naam: 'Analist', status: 'ok', bericht: 'Cijfers van vannacht binnen', laatst: dagen(-0.3) },
  ] },
  reacties: { reacties: [
    { id: 'r1', video_titel: 'The flag that is upside down half the time', auteur: '@flagnerd', tekst: 'Do Nepal next!! Its flag is insane', wanneer: dagen(-0.2), idee: true, beantwoord: false, link: 'https://studio.youtube.com' },
    { id: 'r2', video_titel: 'Napoleon was not short (sort of)', auteur: '@histbuff', tekst: 'Actually the French inch was longer, great video', wanneer: dagen(-0.6), idee: false, beantwoord: false, link: 'https://studio.youtube.com' },
    { id: 'r3', video_titel: 'Why is Antarctica not a country?', auteur: '@penguinfan', tekst: 'Can you explain who owns the Moon?', wanneer: dagen(-1), idee: true, beantwoord: true, link: 'https://studio.youtube.com' },
  ] },
  onderwerpen: { week: 'W51', automatisch_door_op: dagen(0.6), onderwerpen: [
    { id: 'o1', titel: 'Why Ohio\'s flag is not a rectangle either', serie: 'Flag Roast', score: 8.6, geschrapt: false },
    { id: 'o2', titel: 'The town that is in two countries at once', serie: 'Weird History', score: 8.1, geschrapt: false },
    { id: 'o3', titel: 'How noise-cancelling headphones work', serie: 'How Does X Work?', score: 7.7, geschrapt: false },
    { id: 'o4', titel: 'Why you can\'t tickle yourself', serie: 'Brain Bugs', score: 7.4, geschrapt: false },
    { id: 'o5', titel: 'The rock that sings in the desert', serie: 'Rocks Are Wild', score: 6.9, geschrapt: false },
  ] },
  instellingen: {
    shorts_per_week: 3, lang_per_week: 1,
    stille_uren: { van: '22:00', tot: '08:00' },
    werktijd_stil: false, werktijd: { van: '09:00', tot: '17:00' },
    elevenlabs: { minuten_totaal: 30, minuten_gebruikt: 11.5 },
  },
};
