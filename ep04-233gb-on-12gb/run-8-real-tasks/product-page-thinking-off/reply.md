```html
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>AuraPods X — Wireless Headphones</title>
<style>
  :root {
    --bg: #f4f6fb;
    --card: #ffffff;
    --ink: #1b1f2a;
    --muted: #5b6472;
    --accent: #2f6df6;
    --accent-dark: #1f52c9;
    --star: #ffb400;
    --line: #e2e6ef;
    --radius: 16px;
    --shadow: 0 10px 30px rgba(20, 30, 60, 0.08);
  }

  * { box-sizing: border-box; }

  html, body {
    margin: 0;
    padding: 0;
  }

  body {
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
    background: var(--bg);
    color: var(--ink);
    line-height: 1.5;
    -webkit-font-smoothing: antialiased;
  }

  /* ---------- Header ---------- */
  header.site-header {
    position: sticky;
    top: 0;
    z-index: 10;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    padding: 14px 20px;
    background: #ffffff;
    border-bottom: 1px solid var(--line);
    box-shadow: 0 2px 10px rgba(20, 30, 60, 0.05);
  }

  .brand {
    display: flex;
    align-items: center;
    gap: 10px;
    font-weight: 800;
    font-size: 1.1rem;
    letter-spacing: -0.01em;
    color: var(--ink);
  }

  .brand-mark {
    width: 28px;
    height: 28px;
    border-radius: 9px;
    background: linear-gradient(135deg, #2f6df6, #7d4dff);
    display: inline-block;
  }

  .cart-pill {
    display: flex;
    align-items: center;
    gap: 8px;
    background: #eef3ff;
    color: var(--accent-dark);
    border: 1px solid #d6e2ff;
    padding: 8px 14px;
    border-radius: 999px;
    font-weight: 700;
    font-size: 0.95rem;
    transition: background 0.2s ease, transform 0.15s ease;
  }

  .cart-pill.bump {
    animation: bump 0.35s ease;
  }

  @keyframes bump {
    0% { transform: scale(1); }
    40% { transform: scale(1.12); }
    100% { transform: scale(1); }
  }

  .cart-icon {
    width: 18px;
    height: 18px;
    display: inline-block;
  }

  /* ---------- Layout ---------- */
  main {
    max-width: 1080px;
    margin: 0 auto;
    padding: 24px 16px 56px;
  }

  .product-card {
    background: var(--card);
    border-radius: var(--radius);
    box-shadow: var(--shadow);
    border: 1px solid var(--line);
    overflow: hidden;
  }

  .product-grid {
    display: grid;
    grid-template-columns: 1fr;
    gap: 0;
  }

  @media (min-width: 860px) {
    .product-grid {
      grid-template-columns: 1.05fr 1fr;
    }
  }

  /* ---------- Gallery ---------- */
  .gallery {
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 28px;
    background: radial-gradient(circle at 50% 35%, #eef4ff 0%, #e6ecf7 70%, #dfe6f2 100%);
    min-height: 320px;
  }

  .gallery svg {
    width: 100%;
    max-width: 380px;
    height: auto;
    display: block;
    transition: filter 0.25s ease;
  }

  /* ---------- Info panel ---------- */
  .info {
    padding: 28px;
    display: flex;
    flex-direction: column;
    gap: 18px;
  }

  .eyebrow {
    font-size: 0.72rem;
    font-weight: 800;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: var(--accent);
  }

  h1 {
    margin: 0;
    font-size: 1.65rem;
    line-height: 1.2;
    letter-spacing: -0.02em;
  }

  .price-row {
    display: flex;
    align-items: baseline;
    gap: 12px;
    flex-wrap: wrap;
  }

  .price {
    font-size: 1.6rem;
    font-weight: 800;
    color: var(--ink);
  }

  .price-note {
    font-size: 0.85rem;
    color: var(--muted);
  }

  .description {
    margin: 0;
    color: var(--muted);
    font-size: 0.95rem;
  }

  .divider {
    height: 1px;
    background: var(--line);
    border: 0;
    margin: 4px 0;
  }

  .section-label {
    font-size: 0.78rem;
    font-weight: 800;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--muted);
    margin-bottom: 10px;
  }

  /* ---------- Colour swatches ---------- */
  .swatches {
    display: flex;
    gap: 12px;
    flex-wrap: wrap;
  }

  .swatch {
    width: 44px;
    height: 44px;
    border-radius: 50%;
    border: 2px solid transparent;
    cursor: pointer;
    padding: 0;
    position: relative;
    transition: transform 0.15s ease, border-color 0.15s ease;
    background-clip: padding-box;
  }

  .swatch:hover {
    transform: translateY(-2px);
  }

  .swatch[aria-pressed="true"] {
    border-color: var(--ink);
    box-shadow: 0 0 0 3px #fff, 0 0 0 4px var(--accent);
  }

  .swatch:focus-visible {
    outline: 3px solid var(--accent);
    outline-offset: 3px;
  }

  /* ---------- Quantity + button ---------- */
  .buy-row {
    display: flex;
    gap: 14px;
    flex-wrap: wrap;
    align-items: stretch;
  }

  .qty {
    display: inline-flex;
    align-items: center;
    border: 1px solid var(--line);
    border-radius: 12px;
    overflow: hidden;
    background: #fff;
  }

  .qty button {
    width: 42px;
    height: 46px;
    border: 0;
    background: transparent;
    color: var(--ink);
    font-size: 1.1rem;
    font-weight: 700;
    cursor: pointer;
    transition: background 0.15s ease;
  }

  .qty button:hover {
    background: #f0f4ff;
  }

  .qty button:disabled {
    color: #b8c0cf;
    cursor: not-allowed;
  }

  .qty input {
    width: 52px;
    height: 46px;
    border: 0;
    text-align: center;
    font-size: 1rem;
    font-weight: 700;
    color: var(--ink);
    background: transparent;
    outline: none;
  }

  .add-btn {
    flex: 1 1 200px;
    min-height: 46px;
    border: 0;
    border-radius: 12px;
    background: linear-gradient(135deg, var(--accent), var(--accent-dark));
    color: #fff;
    font-size: 1rem;
    font-weight: 800;
    letter-spacing: 0.02em;
    cursor: pointer;
    padding: 0 20px;
    box-shadow: 0 8px 18px rgba(47, 109, 246, 0.28);
    transition: transform 0.12s ease, box-shadow 0.2s ease, filter 0.2s ease;
  }

  .add-btn:hover {
    filter: brightness(1.06);
    box-shadow: 0 10px 24px rgba(47, 109, 246, 0.36);
  }

  .add-btn:active {
    transform: translateY(1px) scale(0.99);
  }

  .add-btn:focus-visible {
    outline: 3px solid #9dbcff;
    outline-offset: 2px;
  }

  .feedback {
    min-height: 20px;
    font-size: 0.85rem;
    color: var(--accent-dark);
    font-weight: 600;
  }

  /* ---------- Reviews ---------- */
  .reviews {
    margin-top: 28px;
    padding: 28px;
    border-top: 1px solid var(--line);
    background: #fbfcfe;
  }

  .reviews h2 {
    margin: 0 0 4px;
    font-size: 1.15rem;
    letter-spacing: -0.01em;
  }

  .reviews .sub {
    margin: 0 0 20px;
    color: var(--muted);
    font-size: 0.9rem;
  }

  .review-list {
    display: grid;
    gap: 16px;
  }

  @media (min-width: 760px) {
    .review-list {
      grid-template-columns: repeat(3, 1fr);
    }
  }

  .review {
    background: #fff;
    border: 1px solid var(--line);
    border-radius: 12px;
    padding: 16px;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .review-top {
    display: flex;
    align-items: center;
    gap: 10px;
  }

  .avatar {
    width: 34px;
    height: 34px;
    border-radius: 50%;
    display: grid;
    place-items: center;
    font-weight: 800;
    font-size: 0.85rem;
    color: #fff;
    flex: 0 0 auto;
  }

  .reviewer {
    font-weight: 700;
    font-size: 0.9rem;
  }

  .review-date {
    font-size: 0.75rem;
    color: var(--muted);
  }

  .stars {
    display: inline-flex;
    gap: 2px;
    color: var(--star);
    font-size: 0.95rem;
    letter-spacing: 1px;
  }

  .review p {
    margin: 0;
    font-size: 0.86rem;
    color: var(--muted);
  }

  .visually-hidden {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0 0 0 0);
    white-space: nowrap;
  }

  @media (max-width: 480px) {
    .info { padding: 22px; }
    .gallery { padding: 18px; min-height: 260px; }
    h1 { font-size: 1.4rem; }
    .price { font-size: 1.4rem; }
    .add-btn { flex-basis: 100%; }
    header.site-header { padding: 12px 14px; }
  }
</style>
</head>
<body>

<header class="site-header">
  <div class="brand">
    <span class="brand-mark" aria-hidden="true"></span>
    AuraSound
  </div>
  <div class="cart-pill" id="cartPill" aria-live="polite">
    <svg class="cart-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <circle cx="9" cy="20" r="1.5"></circle>
      <circle cx="18" cy="20" r="1.5"></circle>
      <path d="M3 4h2l2.2 10.2a2 2 0 0 0 2 1.6h7.6a2 2 0 0 0 2-1.6L21 8H7"></path>
    </svg>
    <span>Cart</span>
    <span id="cartCount" aria-label="items in cart">0</span>
  </div>
</header>

<main>
  <div class="product-card">
    <div class="product-grid">

      <!-- Gallery -->
      <div class="gallery">
        <svg id="headphoneArt" viewBox="0 0 400 400" role="img" aria-labelledby="artTitle artDesc" xmlns="http://www.w3.org/2000/svg">
          <title id="artTitle">AuraPods X wireless headphones</title>
          <desc id="artDesc">Illustration of over-ear wireless headphones. Colour changes with the selected option.</desc>

          <!-- soft shadow -->
          <ellipse cx="200" cy="352" rx="120" ry="14" fill="#0b1220" opacity="0.08"/>

          <!-- headband -->
          <path id="band" d="M92 150 C92 70 308 70 308 150"
                fill="none" stroke="#222" stroke-width="26" stroke-linecap="round"/>

          <!-- left ear cup -->
          <g id="cupLeft">
            <ellipse cx="96" cy="212" rx="46" ry="58" fill="#222"/>
            <ellipse cx="96" cy="212" rx="34" ry="46" fill="#333"/>
            <ellipse cx="96" cy="212" rx="20" ry="30" fill="#444"/>
            <circle cx="96" cy="212" r="9" fill="#666" opacity="0.6"/>
          </g>

          <!-- right ear cup -->
          <g id="cupRight">
            <ellipse cx="304" cy="212" rx="46" ry="58" fill="#222"/>
            <ellipse cx="304" cy="212" rx="34" ry="46" fill="#333"/>
            <ellipse cx="304" cy="212" rx="20" ry="30" fill="#444"/>
            <circle cx="304" cy="212" r="9" fill="#666" opacity="0.6"/>
          </g>

          <!-- left slider -->
          <rect id="sliderLeft" x="80" y="150" width="32" height="18" rx="9" fill="#222"/>
          <!-- right slider -->
          <rect id="sliderRight" x="288" y="150" width="32" height="18" rx="9" fill="#222"/>

          <!-- subtle highlight -->
          <ellipse cx="200" cy="120" rx="90" ry="10" fill="#ffffff" opacity="0.12"/>
        </svg>
      </div>

      <!-- Info -->
      <div class="info">
        <div class="eyebrow">Wireless Audio</div>
        <h1>AuraPods X — Wireless Headphones</h1>

        <div class="price-row">
          <span class="price">$149.00</span>
          <span class="price-note">Free shipping · 30-day returns</span>
        </div>

        <p class="description">
          Immersive sound with adaptive noise cancellation, 40-hour battery life,
          and plush memory-foam ear cushions. Bluetooth 5.3 keeps you connected
          without the wires.
        </p>

        <hr class="divider">

        <div>
          <div class="section-label" id="colourLabel">Colour</div>
          <div class="swatches" role="group" aria-labelledby="colourLabel">
            <button class="swatch" type="button" data-colour="midnight" aria-pressed="true"
                    aria-label="Midnight Black" title="Midnight Black"
                    style="background: linear-gradient(135deg, #23262e, #3a3f4b);"></button>
            <button class="swatch" type="button" data-colour="arctic" aria-pressed="false"
                    aria-label="Arctic Silver" title="Arctic Silver"
                    style="background: linear-gradient(135deg, #dfe4ee, #b9c1d0);"></button>
            <button class="swatch" type="button" data-colour="rose" aria-pressed="false"
                    aria-label="Rose Gold" title="Rose Gold"
                    style="background: linear-gradient(135deg, #f0b6b0, #d98a7f);"></button>
          </div>
        </div>

        <div>
          <div class="section-label" id="qtyLabel">Quantity</div>
          <div class="buy-row">
            <div class="qty" role="group" aria-labelledby="qtyLabel">
              <button type="button" id="qtyMinus" aria-label="Decrease quantity">−</button>
              <input id="qtyInput" type="number" value="1" min="1" max="99" inputmode="numeric" aria-label="Quantity">
              <button type="button" id="qtyPlus" aria-label="Increase quantity">+</button>
            </div>
            <button class="add-btn" id="addToCart" type="button">Add to cart</button>
          </div>
          <div class="feedback" id="feedback" role="status" aria-live="polite"></div>
        </div>
      </div>

    </div>

    <!-- Reviews -->
    <section class="reviews" aria-labelledby="reviewsTitle">
      <h2 id="reviewsTitle">Customer reviews</h2>
      <p class="sub">4.6 out of 5 — based on 128 verified purchases</p>

      <div class="review-list">
        <article class="review">
          <div class="review-top">
            <div class="avatar" style="background:#2f6df6;">JM</div>
            <div>
              <div class="reviewer">Jordan M.</div>
              <div class="review-date">Verified purchase · 2 days ago</div>
            </div>
          </div>
          <div class="stars" aria-label="Rated 5 out of 5 stars">
            <span aria-hidden="true">★★★★★</span>
          </div>
          <p>The noise cancellation is genuinely impressive. I wear them on my commute every day and barely hear the train anymore. Battery lasts all week.</p>
        </article>

        <article class="review">
          <div class="review-top">
            <div class="avatar" style="background:#7d4dff;">PS</div>
            <div>
              <div class="reviewer">Priya S.</div>
              <div class="review-date">Verified purchase · 1 week ago</div>
            </div>
          </div>
          <div class="stars" aria-label="Rated 4 out of 5 stars">
            <span aria-hidden="true">★★★★☆</span>
          </div>
          <p>Really comfortable for long calls and the mic quality is great. Only wish the case were a little smaller — otherwise excellent value.</p>
        </article>

        <article class="review">
          <div class="review-top">
            <div class="avatar" style="background:#d98a7f;">TK</div>
            <div>
              <div class="reviewer">Tom K.</div>
              <div class="review-date">Verified purchase · 3 weeks ago</div>
            </div>
          </div>
          <div class="stars" aria-label="Rated 5 out of 5 stars">
            <span aria-hidden="true">★★★★★</span>
          </div>
          <p>Sound is rich and balanced, pairing is instant, and the rose gold finish looks even better in person. Worth every penny.</p>
        </article>
      </div>
    </section>
  </div>
</main>

<script>
  (function () {
    // ---- Cart ----
    var cartCount = 0;
    var cartCountEl = document.getElementById('cartCount');
    var cartPill = document.getElementById('cartPill');

    // ---- Colour configuration ----
    var colours = {
      midnight: {
        band: '#23262e',
        cupOuter: '#23262e',
        cupMid: '#343a45',
        cupInner: '#454c59',
        slider: '#23262e',
        accent: '#5a6474'
      },
      arctic: {
        band: '#c9d0dc',
        cupOuter: '#c9d0dc',
        cupMid: '#dbe1ea',
        cupInner: '#eef1f6',
        slider: '#c9d0dc',
        accent: '#9aa3b3'
      },
      rose: {
        band: '#d98a7f',
        cupOuter: '#d98a7f',
        cupMid: '#eab0a6',
        cupInner: '#f6d2ca',
        slider: '#d98a7f',
        accent: '#b96f63'
      }
    };

    var art = document.getElementById('headphoneArt');
    var band = document.getElementById('band');
    var cupLeft = document.getElementById('cupLeft');
    var cupRight = document.getElementById('cupRight');
    var sliderLeft = document.getElementById('sliderLeft');
    var sliderRight = document.getElementById('sliderRight');

    function applyColour(name) {
      var c = colours[name];
      if (!c) return;

      band.setAttribute('stroke', c.band);

      [cupLeft, cupRight].forEach(function (cup) {
        var ellipses = cup.querySelectorAll('ellipse');
        var circle = cup.querySelector('circle');
        if (ellipses[0]) ellipses[0].setAttribute('fill', c.cupOuter);
        if (ellipses[1]) ellipses[1].setAttribute('fill', c.cupMid);
        if (ellipses[2]) ellipses[2].setAttribute('fill', c.cupInner);
        if (circle) circle.setAttribute('fill', c.accent);
      });

      sliderLeft.setAttribute('fill', c.slider);
      sliderRight.setAttribute('fill', c.slider);
    }

    var swatches = document.querySelectorAll('.swatch');
    swatches.forEach(function (btn) {
      btn.addEventListener('click', function () {
        swatches.forEach(function (b) {
          b.setAttribute('aria-pressed', b === btn ? 'true' : 'false');
        });
        applyColour(btn.dataset.colour);
      });
    });

    // initial colour
    applyColour('midnight');

    // ---- Quantity ----
    var qtyInput = document.getElementById('qtyInput');
    var minusBtn = document.getElementById('qtyMinus');
    var plusBtn = document.getElementById('qtyPlus');

    function clampQty(value) {
      var n = parseInt(value, 10);
      if (isNaN(n)) n = 1;
      if (n < 1) n = 1;
      if (n > 99) n = 99;
      return n;
    }

    function updateQtyUI() {
      var n = clampQty(qtyInput.value);
      qtyInput.value = n;
      minusBtn.disabled = n <= 1;
      plusBtn.disabled = n >= 99;
    }

    minusBtn.addEventListener('click', function () {
      qtyInput.value = clampQty(parseInt(qtyInput.value, 10) - 1);
      updateQtyUI();
    });

    plusBtn.addEventListener('click', function () {
      qtyInput.value = clampQty(parseInt(qtyInput.value, 10) + 1);
      updateQtyUI();
    });

    qtyInput.addEventListener('input', function () {
      // allow typing but keep sane
      if (qtyInput.value === '') return;
      qtyInput.value = clampQty(qtyInput.value);
      updateQtyUI();
    });

    qtyInput.addEventListener('blur', function () {
      qtyInput.value = clampQty(qtyInput.value);
      updateQtyUI();
    });

    updateQtyUI();

    // ---- Add to cart ----
    var addBtn = document.getElementById('addToCart');
    var feedback = document.getElementById('feedback');

    function bumpCart() {
      cartCountEl.textContent = cartCount;
      cartPill.classList.remove('bump');
      // force reflow so animation restarts
      void cartPill.offsetWidth;
      cartPill.classList.add('bump');
    }

    addBtn.addEventListener('click', function () {
      var n = clampQty(qtyInput.value);
      cartCount += n;
      cartCountEl.textContent = cartCount;
      bumpCart();

      feedback.textContent = 'Added ' + n + ' × AuraPods X to your cart.';
      feedback.style.color = '#1f52c9';

      // reset qty to 1 after adding
      qtyInput.value = 1;
      updateQtyUI();

      // clear feedback after a while
      clearTimeout(feedbackTimer);
      feedbackTimer = setTimeout(function () {
        feedback.textContent = '';
      }, 2500);
    });

    var feedbackTimer = null;
  })();
</script>
</body>
</html>
```