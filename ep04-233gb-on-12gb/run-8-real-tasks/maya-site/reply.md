<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Project Lazarus — Captain Maya Rao</title>
<style>
  :root {
    --bg: #14110e;
    --panel: #1c1814;
    --panel2: #221d17;
    --ink: #d8cfc0;
    --ink-dim: #9a8f7d;
    --amber: #d98a2b;
    --amber-soft: #b96f1e;
    --rust: #8a3b1d;
    --line: #3a322a;
    --paper: #2a241d;
  }

  * { box-sizing: border-box; }

  html, body {
    margin: 0;
    padding: 0;
    background: var(--bg);
    color: var(--ink);
    font-family: "Courier New", Courier, monospace;
    font-size: 15px;
    line-height: 1.55;
  }

  body {
    background-image:
      repeating-linear-gradient(0deg, rgba(255,255,255,0.012) 0 1px, transparent 1px 3px),
      radial-gradient(circle at 20% 10%, rgba(217,138,43,0.05), transparent 55%),
      radial-gradient(circle at 85% 90%, rgba(138,59,29,0.06), transparent 60%);
    background-color: var(--bg);
    min-height: 100vh;
  }

  /* ---------- Header ---------- */
  header {
    position: sticky;
    top: 0;
    z-index: 50;
    background: linear-gradient(180deg, #1b1611 0%, #16120e 100%);
    border-bottom: 2px solid var(--line);
    box-shadow: 0 4px 14px rgba(0,0,0,0.6);
    padding: 10px 14px;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 14px;
  }

  header h1 {
    font-size: 1.05rem;
    letter-spacing: 0.18em;
    text-transform: uppercase;
    margin: 0;
    color: var(--amber);
    text-shadow: 0 0 12px rgba(217,138,43,0.35);
    flex: 1 1 auto;
    white-space: nowrap;
  }

  header h1::before {
    content: "▚ ";
    color: var(--rust);
  }

  nav {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  nav a {
    color: var(--ink-dim);
    text-decoration: none;
    font-size: 0.72rem;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    padding: 4px 8px;
    border: 1px solid var(--line);
    border-radius: 2px;
    background: rgba(255,255,255,0.02);
    transition: color .15s, border-color .15s, background .15s;
  }

  nav a:hover, nav a:focus {
    color: var(--amber);
    border-color: var(--amber-soft);
    background: rgba(217,138,43,0.08);
  }

  /* ---------- Layout ---------- */
  main {
    max-width: 1000px;
    margin: 0 auto;
    padding: 18px 14px 40px;
  }

  section {
    margin-bottom: 34px;
    padding: 18px 16px;
    background:
      linear-gradient(180deg, rgba(255,255,255,0.02), transparent 40%),
      var(--panel);
    border: 1px solid var(--line);
    border-radius: 3px;
    box-shadow: inset 0 0 0 1px rgba(0,0,0,0.4), 0 6px 18px rgba(0,0,0,0.35);
    position: relative;
  }

  /* torn-paper edge hint */
  section::after {
    content: "";
    position: absolute;
    left: 0; right: 0; bottom: -1px;
    height: 6px;
    background: repeating-linear-gradient(90deg, var(--line) 0 6px, transparent 6px 12px);
    opacity: .5;
  }

  h2 {
    font-size: 0.9rem;
    letter-spacing: 0.22em;
    text-transform: uppercase;
    color: var(--amber);
    margin: 0 0 14px;
    padding-bottom: 8px;
    border-bottom: 1px dashed var(--line);
    font-weight: bold;
  }

  h2::before {
    content: "§ ";
    color: var(--rust);
  }

  p { margin: 0 0 12px; }

  /* ---------- Hero ---------- */
  #hero {
    display: grid;
    grid-template-columns: 120px 1fr;
    gap: 16px;
    align-items: start;
  }

  #hero .portrait {
    width: 120px;
    height: 120px;
    object-fit: cover;
    border: 2px solid var(--line);
    border-radius: 2px;
    filter: saturate(0.85) contrast(1.05) sepia(0.15);
    box-shadow: 0 0 0 3px rgba(0,0,0,0.4), 0 4px 12px rgba(0,0,0,0.5);
  }

  #hero .id-block h3 {
    margin: 0 0 4px;
    font-size: 1.4rem;
    letter-spacing: 0.06em;
    color: var(--ink);
    text-shadow: 0 0 8px rgba(217,138,43,0.2);
  }

  #hero .role {
    display: inline-block;
    font-size: 0.72rem;
    letter-spacing: 0.18em;
    text-transform: uppercase;
    color: var(--amber);
    border: 1px solid var(--amber-soft);
    padding: 2px 8px;
    border-radius: 2px;
    margin-bottom: 10px;
    background: rgba(217,138,43,0.08);
  }

  #hero .tagline {
    font-style: italic;
    color: var(--ink-dim);
    border-left: 3px solid var(--rust);
    padding-left: 10px;
    margin-top: 6px;
  }

  /* ---------- About ---------- */
  .about-grid {
    display: grid;
    grid-template-columns: 1fr 160px;
    gap: 18px;
    align-items: start;
  }

  .about-grid img {
    width: 160px;
    height: 160px;
    object-fit: cover;
    border: 2px solid var(--line);
    border-radius: 2px;
    filter: saturate(0.9) contrast(1.05) sepia(0.1);
    box-shadow: 0 0 0 3px rgba(0,0,0,0.4), 0 4px 12px rgba(0,0,0,0.5);
  }

  ul.facts {
    list-style: none;
    margin: 0;
    padding: 0;
  }

  ul.facts li {
    position: relative;
    padding: 6px 0 6px 20px;
    border-bottom: 1px dotted var(--line);
    color: var(--ink);
  }

  ul.facts li:last-child { border-bottom: none; }

  ul.facts li::before {
    content: "▸";
    position: absolute;
    left: 0;
    color: var(--amber);
    font-size: 0.9rem;
    top: 7px;
  }

  /* ---------- Field guide cards ---------- */
  .cards {
    display: grid;
    grid-template-columns: 1fr;
    gap: 12px;
  }

  .card {
    background: var(--panel2);
    border: 1px solid var(--line);
    border-left: 4px solid var(--rust);
    border-radius: 2px;
    cursor: pointer;
    transition: border-color .15s, background .15s;
    overflow: hidden;
  }

  .card:hover { border-left-color: var(--amber); background: #262019; }

  .card .card-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 10px 12px;
  }

  .card .card-head h3 {
    margin: 0;
    font-size: 0.95rem;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: var(--amber);
  }

  .card .card-head .tag {
    font-size: 0.68rem;
    color: var(--ink-dim);
    letter-spacing: 0.1em;
    text-transform: uppercase;
  }

  .card .card-head .chev {
    color: var(--ink-dim);
    font-size: 0.9rem;
    transition: transform .2s;
  }

  .card[aria-expanded="true"] .chev { transform: rotate(90deg); color: var(--amber); }

  .card .card-body {
    display: none;
    padding: 0 12px 12px;
    border-top: 1px dashed var(--line);
    color: var(--ink);
    font-size: 0.9rem;
  }

  .card[aria-expanded="true"] .card-body { display: block; }

  .card .card-body p { margin: 8px 0; }

  .card .card-body .label {
    color: var(--amber);
    font-size: 0.7rem;
    letter-spacing: 0.16em;
    text-transform: uppercase;
    display: block;
    margin-top: 10px;
  }

  /* ---------- Route ---------- */
  .progress-wrap {
    margin-bottom: 14px;
  }

  .progress-bar {
    height: 10px;
    background: #0e0b08;
    border: 1px solid var(--line);
    border-radius: 2px;
    overflow: hidden;
    position: relative;
  }

  .progress-fill {
    height: 100%;
    width: 0%;
    background: linear-gradient(90deg, var(--rust), var(--amber));
    transition: width .3s ease;
    box-shadow: 0 0 10px rgba(217,138,43,0.5);
  }

  .progress-text {
    font-size: 0.72rem;
    letter-spacing: 0.14em;
    text-transform: uppercase;
    color: var(--ink-dim);
    margin-top: 6px;
    display: block;
  }

  ol.route {
    list-style: none;
    margin: 0;
    padding: 0;
    counter-reset: sector;
    position: relative;
  }

  ol.route li {
    counter-increment: sector;
    position: relative;
    padding: 10px 12px 10px 46px;
    margin-bottom: 8px;
    border: 1px solid var(--line);
    border-radius: 2px;
    background: rgba(255,255,255,0.02);
    cursor: pointer;
    transition: border-color .15s, background .15s;
  }

  ol.route li:hover { border-color: var(--amber-soft); background: rgba(217,138,43,0.06); }

  ol.route li::before {
    content: counter(sector);
    position: absolute;
    left: 12px;
    top: 50%;
    transform: translateY(-50%);
    width: 24px;
    height: 24px;
    line-height: 24px;
    text-align: center;
    font-size: 0.8rem;
    font-weight: bold;
    color: var(--amber);
    border: 1px solid var(--amber-soft);
    border-radius: 50%;
    background: #0e0b08;
  }

  ol.route li .name {
    display: block;
    font-weight: bold;
    color: var(--ink);
    letter-spacing: 0.04em;
  }

  ol.route li .setting {
    display: block;
    font-size: 0.8rem;
    color: var(--ink-dim);
  }

  ol.route li .stamp {
    position: absolute;
    right: 12px;
    top: 50%;
    transform: translateY(-50%) rotate(-6deg);
    font-size: 0.68rem;
    letter-spacing: 0.18em;
    text-transform: uppercase;
    color: var(--amber);
    border: 1px solid var(--amber-soft);
    padding: 1px 6px;
    border-radius: 2px;
    opacity: 0;
    transition: opacity .2s;
  }

  ol.route li.reached {
    border-color: var(--amber-soft);
    background: rgba(217,138,43,0.07);
  }

  ol.route li.reached .stamp { opacity: 1; }

  ol.route li.reached::before {
    background: var(--amber);
    color: #0e0b08;
  }

  /* ---------- Footer ---------- */
  footer {
    text-align: center;
    padding: 26px 14px 40px;
    border-top: 1px solid var(--line);
    margin-top: 10px;
  }

  footer p {
    font-size: 0.78rem;
    letter-spacing: 0.22em;
    text-transform: uppercase;
    color: var(--amber);
    margin: 0;
    text-shadow: 0 0 14px rgba(217,138,43,0.35);
  }

  footer p::before { content: "▚ "; color: var(--rust); }
  footer p::after { content: " ▚"; color: var(--rust); }

  /* ---------- Responsive ---------- */
  @media (max-width: 640px) {
    header { padding: 8px 10px; }
    header h1 { font-size: 0.9rem; letter-spacing: 0.1em; }
    nav a { font-size: 0.62rem; padding: 3px 6px; }
    #hero { grid-template-columns: 90px 1fr; }
    #hero .portrait { width: 90px; height: 90px; }
    #hero .id-block h3 { font-size: 1.15rem; }
    .about-grid { grid-template-columns: 1fr; }
    .about-grid img { width: 100%; height: auto; max-width: 200px; }
    section { padding: 14px 12px; margin-bottom: 24px; }
    main { padding: 12px 10px 30px; }
  }

  @media (min-width: 720px) {
    .cards { grid-template-columns: 1fr 1fr; }
    .cards .card:last-child { grid-column: 1 / -1; }
  }

  @media (min-width: 960px) {
    #hero { grid-template-columns: 140px 1fr; }
    #hero .portrait { width: 140px; height: 140px; }
    .about-grid { grid-template-columns: 1fr 200px; }
    .about-grid img { width: 200px; height: 200px; }
  }
</style>
</head>
<body>

<header>
  <h1>Project Lazarus</h1>
  <nav aria-label="Section links">
    <a href="#hero">ID</a>
    <a href="#world">World</a>
    <a href="#about">About</a>
    <a href="#guide">Field guide</a>
    <a href="#route">Route</a>
    <a href="#footer">Footer</a>
  </nav>
</header>

<main>

  <!-- 2. Hero -->
  <section id="hero" aria-label="Captain Maya Rao">
    <img class="portrait" src="maya-portrait.jpg" alt="Portrait of Captain Maya Rao">
    <div class="id-block">
      <h3>Captain Maya Rao</h3>
      <span class="role">Army medic</span>
      <p class="tagline">A medic trained to save everyone, in a world where almost no one can be saved.</p>
    </div>
  </section>

  <!-- 3. The world -->
  <section id="world" aria-label="The world">
    <h2>The world</h2>
    <p>A forgotten government nanite weapon turned 98% of humanity into the walking dead in a single day — Day Zero. The trigger was a tone just above adult hearing. About 2% survived, and a bite can still turn them. Maya crosses six sectors of a ruined Earth to reach the orbital station the signal came from.</p>
  </section>

  <!-- 4. About Maya -->
  <section id="about" aria-label="About Maya">
    <h2>About Maya</h2>
    <div class="about-grid">
      <ul class="facts">
        <li>She is about thirty.</li>
        <li>She is calm under pressure and thinks in triage.</li>
        <li>She speaks in short, practical sentences, with dry humour under stress.</li>
        <li>She can hear the tone.</li>
        <li>She carries her field medical kit and her mother's first voice tape.</li>
      </ul>
      <img src="maya-at-work.jpg" alt="Maya in an amber jacket at a desk of screens showing sound waves">
    </div>
  </section>

  <!-- 5. Field guide -->
  <section id="guide" aria-label="Field guide to the dead">
    <h2>Field guide to the dead</h2>
    <div class="cards" id="cards">

      <article class="card" aria-expanded="false" tabindex="0">
        <div class="card-head">
          <h3>Husk</h3>
          <span class="tag">Common</span>
          <span class="chev">▸</span>
        </div>
        <div class="card-body">
          <span class="label">What it is</span>
          <p>The common dead. Slow, bruised, and aimless. They wander until a sound draws them in.</p>
          <span class="label">How survivors deal with it</span>
          <p>Avoid them. Stay silent. Never fight a crowd.</p>
        </div>
      </article>

      <article class="card" aria-expanded="false" tabindex="0">
        <div class="card-head">
          <h3>Runner</h3>
          <span class="tag">Recent</span>
          <span class="chev">▸</span>
        </div>
        <div class="card-body">
          <span class="label">What it is</span>
          <p>The recently turned. Fast, frantic, and burning out within weeks.</p>
          <span class="label">How survivors deal with it</span>
          <p>Outlast them, or trap them. They cannot be outrun forever.</p>
        </div>
      </article>

      <article class="card" aria-expanded="false" tabindex="0">
        <div class="card-head">
          <h3>Siren</h3>
          <span class="tag">Caller</span>
          <span class="chev">▸</span>
        </div>
        <div class="card-body">
          <span class="label">What it is</span>
          <p>Its throat emits the tone, and every Husk within range answers.</p>
          <span class="label">How survivors deal with it</span>
          <p>Kill it first, from a distance. Never let it sing twice.</p>
        </div>
      </article>

      <article class="card" aria-expanded="false" tabindex="0">
        <div class="card-head">
          <h3>Bloomer</h3>
          <span class="tag">Volatile</span>
          <span class="chev">▸</span>
        </div>
        <div class="card-body">
          <span class="label">What it is</span>
          <p>Swollen with nanite colonies. It bursts when damaged and pulls every Husk nearby.</p>
          <span class="label">How survivors deal with it</span>
          <p>Never strike it at close range. Pop it from cover, then move.</p>
        </div>
      </article>

      <article class="card" aria-expanded="false" tabindex="0">
        <div class="card-head">
          <h3>Conductor</h3>
          <span class="tag">Rare</span>
          <span class="chev">▸</span>
        </div>
        <div class="card-body">
          <span class="label">What it is</span>
          <p>Rare. Hordes around it move with tactics, not instinct.</p>
          <span class="label">How survivors deal with it</span>
          <p>Destroy the Conductor and its horde scatters. Kill it once, and the crowd becomes a crowd again.</p>
        </div>
      </article>

    </div>
  </section>

  <!-- 6. Route -->
  <section id="route" aria-label="The route">
    <h2>The route</h2>
    <div class="progress-wrap">
      <div class="progress-bar" role="progressbar" aria-valuemin="0" aria-valuemax="6" aria-valuenow="0">
        <div class="progress-fill" id="progressFill"></div>
      </div>
      <span class="progress-text" id="progressText">Sector 0 of 6</span>
    </div>
    <ol class="route" id="routeList">
      <li data-sector="1">
        <span class="name">1. The Drowned Coast</span>
        <span class="setting">Maya's flooded home town.</span>
        <span class="stamp">Reached</span>
      </li>
      <li data-sector="2">
        <span class="name">2. The Silent Belt</span>
        <span class="setting">Farmland. Quiet enough to hear the tone.</span>
        <span class="stamp">Reached</span>
      </li>
      <li data-sector="3">
        <span class="name">3. The Grid</span>
        <span class="setting">A ruined city of collapsed towers.</span>
        <span class="stamp">Reached</span>
      </li>
      <li data-sector="4">
        <span class="name">4. The Deep Site</span>
        <span class="setting">A buried facility. The weapon's cradle.</span>
        <span class="stamp">Reached</span>
      </li>
      <li data-sector="5">
        <span class="name">5. The Spire</span>
        <span class="setting">A launch complex, half stripped for parts.</span>
        <span class="stamp">Reached</span>
      </li>
      <li data-sector="6">
        <span class="name">6. Halcyon Station</span>
        <span class="setting">Low Earth orbit. Where the signal began.</span>
        <span class="stamp">Reached</span>
      </li>
    </ol>
  </section>

  <!-- 7. Footer -->
  <footer id="footer">
    <p>Silence is safety. Sound is danger.</p>
  </footer>

</main>

<script>
  (function () {
    // --- Field guide accordion ---
    var cards = document.querySelectorAll('.card');

    cards.forEach(function (card) {
      card.addEventListener('click', function () {
        var isOpen = card.getAttribute('aria-expanded') === 'true';

        // Close every other open card
        cards.forEach(function (other) {
          if (other !== card) {
            other.setAttribute('aria-expanded', 'false');
          }
        });

        // Toggle this one
        card.setAttribute('aria-expanded', isOpen ? 'false' : 'true');
      });

      // Keyboard support
      card.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          card.click();
        }
      });
    });

    // --- Route progress ---
    var routeItems = document.querySelectorAll('#routeList li');
    var fill = document.getElementById('progressFill');
    var text = document.getElementById('progressText');
    var reached = new Set();

    function updateProgress() {
      var count = reached.size;
      var pct = (count / 6) * 100;
      fill.style.width = pct + '%';
      text.textContent = 'Sector ' + count + ' of 6';
      document.querySelector('.progress-bar').setAttribute('aria-valuenow', count);
    }

    routeItems.forEach(function (item) {
      item.addEventListener('click', function () {
        var sector = item.getAttribute('data-sector');
        if (reached.has(sector)) {
          reached.delete(sector);
          item.classList.remove('reached');
        } else {
          reached.add(sector);
          item.classList.add('reached');
        }
        updateProgress();
      });
    });

    // Init
    updateProgress();
  })();
</script>
</body>
</html>