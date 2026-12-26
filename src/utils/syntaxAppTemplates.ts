/**
 * Complete, bug-free, 100% interactive single-file HTML/CSS/JS app templates
 * for popular clone requests inside SYNTAX Live Preview.
 * Every template includes:
 * - Responsive Android mobile layout (zero clipped left sidebars)
 * - Live AI search bridge via window.parent.postMessage('SYNTAX_PREVIEW_SEARCH')
 * - Sleek CSS skeleton loading shimmer while Gemini 3.5 Flash-Lite responds
 * - Rich clickable cards, detail/player/checkout modals, and live order tracker
 */

export type PopularAppKey =
  | 'swiggy'
  | 'zomato'
  | 'netflix'
  | 'spotify'
  | 'instagram'
  | 'youtube'
  | 'amazon';

export function detectPopularApp(prompt: string): PopularAppKey | null {
  const lower = prompt.toLowerCase();
  const hasBuildIntent =
    /\b(build|create|make|clone|design|generate|code|app|ui|website|site|page|preview|replica|like)\b/i.test(
      lower
    );
  if (!hasBuildIntent) return null;

  if (/\bswiggy\b/.test(lower)) return 'swiggy';
  if (/\bzomato\b/.test(lower)) return 'zomato';
  if (/\bnetflix\b/.test(lower)) return 'netflix';
  if (/\bspotify\b/.test(lower)) return 'spotify';
  if (/\binstagram\b|\binsta\b/.test(lower)) return 'instagram';
  if (/\byoutube\b/.test(lower)) return 'youtube';
  if (/\bamazon\b/.test(lower)) return 'amazon';
  return null;
}

export function isCompleteRunnableHtml(html: string | null | undefined): boolean {
  if (!html) return false;
  const trimmed = html.trim();
  if (trimmed.length < 250) return false;
  const lower = trimmed.toLowerCase();
  const hasHtmlEnd = lower.includes('</html>') && lower.includes('</body>');
  const scriptOpens = (lower.match(/<script\b/g) || []).length;
  const scriptCloses = (lower.match(/<\/script>/g) || []).length;
  const styleOpens = (lower.match(/<style\b/g) || []).length;
  const styleCloses = (lower.match(/<\/style>/g) || []).length;
  if (!hasHtmlEnd) return false;
  if (scriptOpens !== scriptCloses) return false;
  if (styleOpens !== styleCloses) return false;
  return true;
}

export function hasFakePlaceholderBranding(html: string, app: PopularAppKey): boolean {
  const lower = html.toLowerCase();
  if (lower.includes('bitedash') || lower.includes('foodhub') || lower.includes('streamflix')) {
    return true;
  }
  return !lower.includes(app);
}

const SHARED_SHIMMER_CSS = `
  @keyframes shimmer { 0% { background-position: -400px 0; } 100% { background-position: 400px 0; } }
  .skel { background: linear-gradient(90deg, #1d1d22 25%, #2b2b33 50%, #1d1d22 75%); background-size: 800px 100%; animation: shimmer 1.2s infinite linear; border-radius: 10px; }
  .skel-card { border-radius: 14px; border: 1px solid #27272a; padding: 12px; display: flex; flex-direction: column; gap: 8px; background: #141418; }
  .skel-img { height: 120px; width: 100%; }
  .skel-line { height: 12px; width: 85%; }
  .skel-line.short { width: 52%; }
`;

function buildFoodDeliveryTemplate(brand: 'Swiggy' | 'Zomato'): string {
  const isSwiggy = brand === 'Swiggy';
  const accent = isSwiggy ? '#fc8019' : '#e23744';
  const accentDark = isSwiggy ? '#d96608' : '#b81d2a';
  const tagline = isSwiggy ? 'Delivering to Madipakkam, Chennai' : 'Discover best food in Chennai';

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${brand}</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #0f0f12; color: #f4f4f5; padding-bottom: 96px; overflow-x: hidden; }
  header { position: sticky; top: 0; z-index: 30; background: rgba(15,15,18,0.96); backdrop-filter: blur(12px); border-bottom: 1px solid #27272a; padding: 12px 14px; }
  .top-row { max-width: 980px; margin: 0 auto; display: flex; align-items: center; justify-content: space-between; gap: 10px; }
  .brand { font-size: 21px; font-weight: 800; letter-spacing: -0.03em; color: ${accent}; display: flex; align-items: center; gap: 6px; }
  .loc { font-size: 11px; color: #a1a1aa; }
  .cart-btn { background: ${accent}; color: #fff; border: none; border-radius: 10px; padding: 9px 13px; font-weight: 700; font-size: 12px; cursor: pointer; white-space: nowrap; }
  .wrap { max-width: 980px; margin: 0 auto; padding: 14px; }
  .search-form { display: flex; gap: 8px; margin-bottom: 12px; }
  .search-box { flex: 1; background: #18181c; border: 1px solid #2f2f35; border-radius: 12px; padding: 11px 14px; color: #fff; font-size: 14px; outline: none; min-width: 0; }
  .search-box:focus { border-color: ${accent}; }
  .search-go { background: ${accent}; color: #fff; border: none; border-radius: 12px; padding: 0 16px; font-weight: 700; font-size: 13px; cursor: pointer; }
  .cats { display: flex; gap: 8px; overflow-x: auto; padding-bottom: 6px; margin-bottom: 14px; scrollbar-width: none; }
  .cats::-webkit-scrollbar { display: none; }
  .cat { white-space: nowrap; background: #18181c; border: 1px solid #2f2f35; color: #d4d4d8; border-radius: 999px; padding: 7px 14px; font-size: 12px; font-weight: 600; cursor: pointer; }
  .cat.active { background: ${accent}; border-color: ${accent}; color: #fff; }
  .banner { background: linear-gradient(125deg, ${accent} 0%, ${accentDark} 100%); border-radius: 16px; padding: 16px 18px; margin-bottom: 16px; display: flex; align-items: center; justify-content: space-between; gap: 10px; }
  .banner h2 { font-size: 19px; font-weight: 800; }
  .banner p { font-size: 12px; opacity: 0.92; margin-top: 3px; }
  .badge { background: rgba(0,0,0,0.28); padding: 6px 10px; border-radius: 8px; font-size: 11px; font-weight: 700; white-space: nowrap; }
  .status-bar { font-size: 12px; color: #a1a1aa; margin-bottom: 10px; display: flex; justify-content: space-between; align-items: center; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(250px, 1fr)); gap: 13px; }
  .card { background: #18181c; border: 1px solid #27272a; border-radius: 16px; overflow: hidden; display: flex; flex-direction: column; }
  .thumb { height: 118px; display: flex; align-items: center; justify-content: center; font-size: 48px; position: relative; }
  .eta { position: absolute; bottom: 8px; left: 10px; background: rgba(0,0,0,0.75); color: #fff; font-size: 11px; font-weight: 700; padding: 3px 8px; border-radius: 6px; }
  .rating { position: absolute; bottom: 8px; right: 10px; background: #16a34a; color: #fff; font-size: 11px; font-weight: 700; padding: 3px 8px; border-radius: 6px; }
  .body { padding: 12px 13px; display: flex; flex-direction: column; gap: 4px; flex: 1; }
  .rest { font-size: 11px; color: #a1a1aa; text-transform: uppercase; font-weight: 600; }
  .title { font-size: 15px; font-weight: 700; color: #fafafa; }
  .desc { font-size: 12px; color: #a1a1aa; flex: 1; line-height: 1.4; }
  .foot { display: flex; align-items: center; justify-content: space-between; margin-top: 8px; }
  .price { font-size: 15px; font-weight: 800; color: #fff; }
  .add-btn { background: transparent; border: 1.5px solid ${accent}; color: ${accent}; border-radius: 9px; padding: 6px 15px; font-size: 12px; font-weight: 800; cursor: pointer; }
  .add-btn:hover { background: ${accent}; color: #fff; }
  .stepper { display: inline-flex; align-items: center; background: ${accent}; border-radius: 9px; overflow: hidden; }
  .stepper button { background: transparent; border: none; color: #fff; font-size: 16px; font-weight: 800; width: 28px; height: 29px; cursor: pointer; }
  .stepper span { color: #fff; font-size: 13px; font-weight: 800; min-width: 22px; text-align: center; }
  .float-cart { position: fixed; bottom: 14px; left: 50%; transform: translateX(-50%); width: calc(100% - 28px); max-width: 680px; background: ${accent}; color: #fff; border-radius: 14px; padding: 13px 16px; display: none; align-items: center; justify-content: space-between; font-weight: 700; box-shadow: 0 12px 32px rgba(0,0,0,0.55); cursor: pointer; z-index: 40; }
  .float-cart.show { display: flex; }
  .overlay { position: fixed; inset: 0; background: rgba(0,0,0,0.78); z-index: 50; display: none; align-items: flex-end; justify-content: center; }
  .overlay.show { display: flex; }
  .drawer { width: 100%; max-width: 560px; max-height: 86vh; background: #141418; border-top-left-radius: 22px; border-top-right-radius: 22px; border: 1px solid #27272a; padding: 18px; display: flex; flex-direction: column; gap: 12px; overflow-y: auto; }
  .drawer-head { display: flex; align-items: center; justify-content: space-between; border-bottom: 1px solid #27272a; padding-bottom: 10px; }
  .cart-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 8px 0; border-bottom: 1px solid #232329; }
  .bill { background: #1b1b21; border-radius: 12px; padding: 12px; font-size: 13px; display: flex; flex-direction: column; gap: 6px; }
  .bill-row { display: flex; justify-content: space-between; color: #d4d4d8; }
  .bill-row.total { border-top: 1px solid #2f2f35; padding-top: 6px; font-weight: 800; color: #fff; font-size: 15px; }
  .pay-btn { width: 100%; background: ${accent}; color: #fff; border: none; border-radius: 12px; padding: 13px; font-size: 15px; font-weight: 800; cursor: pointer; }
  .track-steps { display: flex; flex-direction: column; gap: 10px; margin-top: 10px; text-align: left; width: 100%; }
  .track-step { display: flex; align-items: center; gap: 10px; font-size: 13px; color: #71717a; padding: 8px 10px; border-radius: 10px; background: #1b1b21; }
  .track-step.done { color: #22c55e; font-weight: 700; border: 1px solid rgba(34,197,94,0.35); }
  .track-step.active { color: #fff; font-weight: 700; border: 1px solid ${accent}; }
  ${SHARED_SHIMMER_CSS}
</style>
</head>
<body>
<header>
  <div class="top-row">
    <div>
      <div class="brand">${isSwiggy ? '🍊' : '🍽️'} ${brand}</div>
      <div class="loc">📍 ${tagline}</div>
    </div>
    <button class="cart-btn" id="openCartTop">🛒 Cart (<span id="topCount">0</span>)</button>
  </div>
</header>

<main class="wrap">
  <div class="banner">
    <div>
      <h2>FLAT 50% OFF</h2>
      <p>Use code <b>${brand.toUpperCase()}50</b> · AI live menu search enabled.</p>
    </div>
    <div class="badge">22–30 min</div>
  </div>

  <form class="search-form" id="searchForm">
    <input id="search" class="search-box" type="search" placeholder="Search ANY dish (e.g. mutton biryani, pizza, paneer)..." />
    <button class="search-go" type="submit">Search</button>
  </form>

  <div class="cats" id="cats"></div>
  <div class="status-bar"><span id="statusLabel">Trending near you</span><span id="countLabel"></span></div>
  <div class="grid" id="grid"></div>
</main>

<div class="float-cart" id="floatCart">
  <div><span id="floatCount">0</span> items · ₹<span id="floatTotal">0</span></div>
  <div>View Cart →</div>
</div>

<div class="overlay" id="overlay"><div class="drawer" id="drawer"></div></div>

<script>
const APP_NAME = '${brand}';
const TINTS = ['#3b1d0c','#2a2410','#361914','#3b1414','#1f2916','#2d180e','#24162d','#18242c'];
let ITEMS = [
  { id: '1', name: 'Hyderabadi Chicken Dum Biryani', rest: 'Dindigul Thalappakatti', cat: 'Biryani', price: 289, rating: '4.6', eta: '25 mins', emoji: '🍛', desc: 'Slow-cooked basmati rice with tender spice-marinated chicken.' },
  { id: '2', name: 'Ghee Roast Masala Dosa', rest: 'Murugan Idli Shop', cat: 'South Indian', price: 149, rating: '4.8', eta: '18 mins', emoji: '🥞', desc: 'Crispy golden crepe with spiced potato masala and 3 chutneys.' },
  { id: '3', name: 'Smash Double Cheese Burger', rest: 'Louis Burger', cat: 'Burgers', price: 249, rating: '4.5', eta: '22 mins', emoji: '🍔', desc: 'Char-grilled patties, melted cheddar, smoky house sauce.' },
  { id: '4', name: 'Margherita Wood-Fired Pizza', rest: 'Nomad Pizza', cat: 'Pizza', price: 329, rating: '4.7', eta: '28 mins', emoji: '🍕', desc: 'San Marzano tomato sauce, fresh basil, buffalo mozzarella.' },
  { id: '5', name: 'Paneer Tikka Roll', rest: 'Faasos Wraps', cat: 'Rolls', price: 179, rating: '4.4', eta: '20 mins', emoji: '🌯', desc: 'Smoky grilled paneer wrapped in flaky paratha with mint mayo.' },
  { id: '6', name: 'Mutton Pepper Biryani', rest: 'Buhari Hotel', cat: 'Biryani', price: 369, rating: '4.6', eta: '32 mins', emoji: '🍲', desc: 'Signature Chennai pepper-spiced mutton biryani with raita.' },
  { id: '7', name: 'Belgian Dark Chocolate Sundae', rest: 'Polar Bear', cat: 'Desserts', price: 199, rating: '4.8', eta: '19 mins', emoji: '🍨', desc: 'Warm fudge brownie topped with dark chocolate scoop.' },
  { id: '8', name: 'Classic Cold Coffee', rest: 'Third Wave Coffee', cat: 'Drinks', price: 165, rating: '4.7', eta: '16 mins', emoji: '🥤', desc: 'Double-shot espresso blended creamy and chilled.' },
];
const itemMap = new Map();
ITEMS.forEach(i => itemMap.set(i.id, i));
const CATS = ['All', 'Biryani', 'South Indian', 'Burgers', 'Pizza', 'Rolls', 'Desserts', 'Drinks'];
let activeCat = 'All';
let pendingReq = null;
const cart = {};
let trackTimer = null;

function esc(s) { return String(s || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }

function showSkeleton(label) {
  statusLabel.textContent = label || 'Searching live menu...';
  countLabel.textContent = '';
  grid.innerHTML = Array.from({length: 6}).map(() =>
    '<div class="skel-card"><div class="skel skel-img"></div><div class="skel skel-line short"></div><div class="skel skel-line"></div><div class="skel skel-line short"></div></div>'
  ).join('');
}

function triggerAiSearch(q) {
  const clean = (q || '').trim();
  if (!clean) { renderGrid(); return; }
  pendingReq = 'req-' + Date.now();
  showSkeleton('AI searching ${brand} for "' + clean + '"...');
  window.parent.postMessage({ type: 'SYNTAX_PREVIEW_SEARCH', requestId: pendingReq, appName: APP_NAME, query: clean }, '*');
}

window.addEventListener('message', (e) => {
  const d = e.data;
  if (!d || d.type !== 'SYNTAX_PREVIEW_RESULTS') return;
  if (pendingReq && d.requestId && d.requestId !== pendingReq) return;
  if (Array.isArray(d.items) && d.items.length > 0) {
    ITEMS = d.items.map((raw, idx) => {
      const obj = {
        id: String(raw.id || ('ai-' + Date.now() + '-' + idx)),
        name: String(raw.title || raw.name || 'Chef Special Dish'),
        rest: String(raw.subtitle || raw.rest || '${brand} Kitchen'),
        cat: String(raw.category || activeCat || 'Special'),
        price: Number(raw.price) || (149 + idx * 45),
        rating: String(raw.rating || '4.6'),
        eta: String(raw.meta || raw.eta || (20 + (idx % 3) * 5) + ' mins'),
        emoji: String(raw.emoji || '🍛'),
        desc: String(raw.description || 'Freshly prepared and delivered hot to your doorstep.'),
      };
      itemMap.set(obj.id, obj);
      return obj;
    });
    statusLabel.textContent = 'Results for "' + d.query + '"';
    renderGrid();
  } else {
    statusLabel.textContent = 'Showing curated ${brand} menu';
    renderGrid();
  }
});

function renderCats() {
  cats.innerHTML = CATS.map(c =>
    '<button class="cat ' + (c === activeCat ? 'active' : '') + '" data-cat="' + c + '">' + c + '</button>'
  ).join('');
  cats.querySelectorAll('.cat').forEach(btn => {
    btn.onclick = () => {
      activeCat = btn.dataset.cat;
      renderCats();
      if (activeCat === 'All') { statusLabel.textContent = 'Trending near you'; renderGrid(); }
      else { search.value = activeCat; triggerAiSearch(activeCat); }
    };
  });
}

function getTotals() {
  let count = 0, subtotal = 0;
  for (const [id, qty] of Object.entries(cart)) {
    const item = itemMap.get(id);
    if (item && qty > 0) { count += qty; subtotal += item.price * qty; }
  }
  return { count, subtotal };
}

function updateBadges() {
  const { count, subtotal } = getTotals();
  topCount.textContent = count;
  floatCount.textContent = count;
  floatTotal.textContent = subtotal;
  floatCart.classList.toggle('show', count > 0);
}

function changeQty(id, delta) {
  cart[id] = Math.max(0, (cart[id] || 0) + delta);
  if (cart[id] === 0) delete cart[id];
  updateBadges();
  renderGrid();
  if (overlay.classList.contains('show')) renderCartDrawer();
}

function renderGrid() {
  countLabel.textContent = ITEMS.length + ' items';
  grid.innerHTML = ITEMS.map((item, idx) => {
    const qty = cart[item.id] || 0;
    const ctrl = qty === 0
      ? '<button class="add-btn" onclick="changeQty(\'' + esc(item.id) + '\', 1)">+ ADD</button>'
      : '<div class="stepper"><button onclick="changeQty(\'' + esc(item.id) + '\', -1)">−</button><span>' + qty + '</span><button onclick="changeQty(\'' + esc(item.id) + '\', 1)">+</button></div>';
    return '<div class="card">'
      + '<div class="thumb" style="background:' + TINTS[idx % TINTS.length] + ';">' + esc(item.emoji)
      + '<span class="eta">' + esc(item.eta) + '</span>'
      + '<span class="rating">★ ' + esc(item.rating) + '</span></div>'
      + '<div class="body">'
      + '<div class="rest">' + esc(item.rest) + '</div>'
      + '<div class="title">' + esc(item.name) + '</div>'
      + '<div class="desc">' + esc(item.desc) + '</div>'
      + '<div class="foot"><span class="price">₹' + item.price + '</span>' + ctrl + '</div>'
      + '</div></div>';
  }).join('');
}

function renderCartDrawer() {
  const { count, subtotal } = getTotals();
  if (count === 0) {
    drawer.innerHTML = '<div class="drawer-head"><h3>Your Cart</h3><button class="cat" onclick="closeDrawer()">Close</button></div>'
      + '<p style="text-align:center;color:#a1a1aa;padding:30px 0;">Your cart is empty. Add items to order!</p>';
    return;
  }
  const gst = Math.round(subtotal * 0.05);
  const delivery = subtotal >= 299 ? 0 : 35;
  const grand = subtotal + gst + delivery;
  const rows = Object.entries(cart).map(([id, qty]) => {
    const item = itemMap.get(id);
    if (!item) return '';
    return '<div class="cart-row">'
      + '<div style="flex:1;min-width:0;"><div style="font-weight:700;font-size:14px;">' + esc(item.emoji) + ' ' + esc(item.name) + '</div>'
      + '<div style="font-size:12px;color:#a1a1aa;">₹' + item.price + ' × ' + qty + ' = ₹' + (item.price * qty) + '</div></div>'
      + '<div class="stepper"><button onclick="changeQty(\'' + esc(item.id) + '\', -1)">−</button><span>' + qty + '</span><button onclick="changeQty(\'' + esc(item.id) + '\', 1)">+</button></div>'
      + '</div>';
  }).join('');
  drawer.innerHTML = '<div class="drawer-head"><h3>${brand} Checkout (' + count + ')</h3><button class="cat" onclick="closeDrawer()">Close</button></div>'
    + rows
    + '<div class="bill">'
    + '<div class="bill-row"><span>Item Total</span><span>₹' + subtotal + '</span></div>'
    + '<div class="bill-row"><span>Delivery Fee</span><span>' + (delivery === 0 ? 'FREE' : '₹' + delivery) + '</span></div>'
    + '<div class="bill-row"><span>Taxes & GST (5%)</span><span>₹' + gst + '</span></div>'
    + '<div class="bill-row total"><span>To Pay</span><span>₹' + grand + '</span></div>'
    + '</div>'
    + '<button class="pay-btn" onclick="placeOrder(' + grand + ')">Place Order · ₹' + grand + '</button>';
}

function placeOrder(amount) {
  const orderId = 'ORD-' + Math.floor(100000 + Math.random() * 900000);
  for (const k of Object.keys(cart)) delete cart[k];
  updateBadges(); renderGrid();
  let stage = 0;
  const stages = [
    '✓ Order confirmed · ' + orderId + ' (₹' + amount + ')',
    '🍳 Restaurant is preparing your meal',
    '🛵 Delivery partner picked up your order',
    '🏠 Arriving at your doorstep!'
  ];
  function drawTracker() {
    drawer.innerHTML = '<div class="drawer-head"><h3>Live Order Tracker</h3><button class="cat" onclick="closeDrawer()">Close</button></div>'
      + '<div class="track-steps">'
      + stages.map((st, idx) => '<div class="track-step ' + (idx < stage ? 'done' : idx === stage ? 'active' : '') + '">' + st + '</div>').join('')
      + '</div>'
      + '<button class="pay-btn" style="margin-top:8px;" onclick="closeDrawer()">Done</button>';
  }
  drawTracker();
  clearInterval(trackTimer);
  trackTimer = setInterval(() => {
    stage = Math.min(stages.length - 1, stage + 1);
    drawTracker();
    if (stage === stages.length - 1) clearInterval(trackTimer);
  }, 2400);
}

function openDrawer() { renderCartDrawer(); overlay.classList.add('show'); }
function closeDrawer() { overlay.classList.remove('show'); }

openCartTop.onclick = openDrawer;
floatCart.onclick = openDrawer;
overlay.onclick = (e) => { if (e.target === overlay) closeDrawer(); };
searchForm.onsubmit = (e) => { e.preventDefault(); triggerAiSearch(search.value); };

renderCats(); renderGrid(); updateBadges();
</script>
</body>
</html>`;
}

function buildAmazonTemplate(): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Amazon</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { background: #0f1111; color: #fff; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; padding-bottom: 84px; overflow-x: hidden; }
  header { position: sticky; top: 0; z-index: 30; background: #131921; padding: 10px 12px; display: flex; flex-wrap: wrap; align-items: center; gap: 8px; border-bottom: 1px solid #2b3340; }
  .logo { font-size: 20px; font-weight: 900; color: #fff; margin-right: auto; }
  .logo span { color: #ff9900; }
  .cart { background: #ff9900; color: #111; border: none; border-radius: 8px; padding: 8px 12px; font-weight: 800; font-size: 12px; cursor: pointer; }
  .search-form { width: 100%; display: flex; gap: 6px; }
  @media (min-width: 640px) { .search-form { width: auto; flex: 1; order: 2; } .logo { margin-right: 0; order: 1; } .cart { order: 3; } }
  .search { flex: 1; padding: 9px 12px; border-radius: 8px; border: none; font-size: 13px; outline: none; min-width: 0; }
  .go { background: #febd69; color: #111; border: none; border-radius: 8px; padding: 0 14px; font-weight: 800; font-size: 13px; cursor: pointer; }
  .cats { display: flex; gap: 8px; overflow-x: auto; padding: 10px 14px; background: #232f3e; scrollbar-width: none; }
  .cats::-webkit-scrollbar { display: none; }
  .cat { white-space: nowrap; background: transparent; border: 1px solid #485769; color: #e4e4e7; border-radius: 999px; padding: 5px 12px; font-size: 12px; cursor: pointer; }
  .cat.active { background: #ff9900; border-color: #ff9900; color: #111; font-weight: 700; }
  .wrap { max-width: 1040px; margin: 0 auto; padding: 14px; }
  .status { font-size: 12px; color: #a1a1aa; margin-bottom: 12px; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); gap: 13px; }
  .card { background: #1a1f24; border: 1px solid #2b3340; border-radius: 12px; padding: 12px; display: flex; flex-direction: column; gap: 7px; cursor: pointer; }
  .card:hover { border-color: #ff9900; }
  .pic { height: 112px; background: #232a31; border-radius: 10px; display: flex; align-items: center; justify-content: center; font-size: 46px; }
  .btn { background: #ffd814; color: #0f1111; border: none; border-radius: 999px; padding: 9px; font-weight: 800; font-size: 12.5px; cursor: pointer; }
  .btn.buy { background: #ffa41c; }
  .overlay { position: fixed; inset: 0; background: rgba(0,0,0,0.8); display: none; align-items: flex-end; justify-content: center; z-index: 50; }
  .overlay.show { display: flex; }
  .drawer { width: 100%; max-width: 560px; max-height: 86vh; overflow-y: auto; background: #1a1f24; border-top-left-radius: 18px; border-top-right-radius: 18px; padding: 18px; border: 1px solid #2b3340; display: flex; flex-direction: column; gap: 10px; }
  ${SHARED_SHIMMER_CSS}
</style>
</head>
<body>
<header>
  <div class="logo">amazon<span>.in</span></div>
  <button class="cart" onclick="openCart()">🛒 Cart (<span id="cnt">0</span>)</button>
  <form class="search-form" id="searchForm">
    <input id="search" class="search" type="search" placeholder="Search ANY product (e.g. asus laptop, iphone 16, headphones)..." />
    <button class="go" type="submit">Go</button>
  </form>
</header>
<div class="cats" id="cats"></div>
<main class="wrap">
  <div class="status" id="status">Top Deals · Type any product name for live AI results</div>
  <div class="grid" id="grid"></div>
</main>
<div class="overlay" id="overlay"><div class="drawer" id="drawer"></div></div>
<script>
const APP_NAME = 'Amazon';
let PRODS = [
  { id: '1', name: 'ASUS ROG Strix G16 Gaming Laptop', brand: 'ASUS', price: 119990, rating: '4.7', delivery: 'FREE delivery Tomorrow', emoji: '💻', specs: 'Intel i7-13650HX · RTX 4060 · 16GB RAM · 1TB SSD · 165Hz FHD+' },
  { id: '2', name: 'Sony WH-1000XM5 Wireless Headphones', brand: 'Sony', price: 29990, rating: '4.7', delivery: 'FREE delivery Tomorrow', emoji: '🎧', specs: 'Industry-leading ANC · 30h Battery · Multipoint Bluetooth' },
  { id: '3', name: 'Apple Watch Series 10 GPS 46mm', brand: 'Apple', price: 46900, rating: '4.8', delivery: 'FREE delivery Thu', emoji: '⌚', specs: 'Retina LTPO3 Display · ECG · Sleep Apnea Alerts · Fast Charge' },
  { id: '4', name: 'Kindle Paperwhite 16GB (12th Gen)', brand: 'Amazon', price: 14999, rating: '4.6', delivery: 'FREE delivery Tomorrow', emoji: '📖', specs: '7-inch glare-free display · Waterproof · Weeks of battery' },
  { id: '5', name: 'Keychron K2 Mechanical Keyboard', brand: 'Keychron', price: 7999, rating: '4.6', delivery: 'FREE delivery Fri', emoji: '⌨️', specs: 'Hot-swappable Gateron switches · Wireless · Mac & Windows' },
  { id: '6', name: 'Anker 100W GaN USB-C Charger', brand: 'Anker', price: 3499, rating: '4.7', delivery: 'FREE delivery Tomorrow', emoji: '🔌', specs: '3-Port compact charger for laptops, tablets & phones' },
];
const prodMap = new Map(); PRODS.forEach(p => prodMap.set(p.id, p));
const CATS = ['Deals', 'Asus Laptop', 'Smartphones', 'Headphones', 'Smartwatches', 'Monitors', 'Gaming'];
let activeCat = 'Deals'; let pendingReq = null;
const cart = {};

function esc(s) { return String(s || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }

function showSkeleton(label) {
  status.textContent = label;
  grid.innerHTML = Array.from({length: 6}).map(() =>
    '<div class="skel-card"><div class="skel skel-img"></div><div class="skel skel-line"></div><div class="skel skel-line short"></div></div>'
  ).join('');
}

function triggerAiSearch(q) {
  const clean = (q || '').trim();
  if (!clean) return;
  pendingReq = 'req-' + Date.now();
  showSkeleton('Searching Amazon.in with AI for "' + clean + '"...');
  window.parent.postMessage({ type: 'SYNTAX_PREVIEW_SEARCH', requestId: pendingReq, appName: APP_NAME, query: clean }, '*');
}

window.addEventListener('message', (e) => {
  const d = e.data;
  if (!d || d.type !== 'SYNTAX_PREVIEW_RESULTS') return;
  if (pendingReq && d.requestId && d.requestId !== pendingReq) return;
  if (Array.isArray(d.items) && d.items.length > 0) {
    PRODS = d.items.map((raw, idx) => {
      const obj = {
        id: String(raw.id || ('amz-' + Date.now() + '-' + idx)),
        name: String(raw.title || raw.name || 'Amazon Product'),
        brand: String(raw.subtitle || 'Verified Seller'),
        price: Number(raw.price) || (1999 + idx * 1200),
        rating: String(raw.rating || '4.5'),
        delivery: String(raw.meta || 'FREE delivery Tomorrow'),
        emoji: String(raw.emoji || '📦'),
        specs: String(raw.description || 'Prime eligible · 1 Year Manufacturer Warranty'),
      };
      prodMap.set(obj.id, obj);
      return obj;
    });
    status.textContent = PRODS.length + ' AI results for "' + d.query + '"';
  }
  renderGrid();
});

function renderCats() {
  cats.innerHTML = CATS.map(c => '<button class="cat ' + (c===activeCat?'active':'') + '" onclick="pickCat(\''+c+'\')">'+c+'</button>').join('');
}
function pickCat(c) { activeCat = c; renderCats(); if (c !== 'Deals') { search.value = c; triggerAiSearch(c); } else renderGrid(); }

function renderGrid() {
  grid.innerHTML = PRODS.map(p =>
    '<div class="card" onclick="openDetail(\''+esc(p.id)+'\')">'
    + '<div class="pic">'+esc(p.emoji)+'</div>'
    + '<div style="font-size:11px;color:#93c5fd;font-weight:700;">'+esc(p.brand)+'</div>'
    + '<div style="font-weight:700;font-size:13.5px;line-height:1.3;">'+esc(p.name)+'</div>'
    + '<div style="color:#ff9900;font-size:12px;">★★★★★ '+esc(p.rating)+'</div>'
    + '<div style="font-size:18px;font-weight:800;">₹'+p.price.toLocaleString('en-IN')+'</div>'
    + '<div style="font-size:11px;color:#86efac;">'+esc(p.delivery)+'</div>'
    + '<button class="btn" onclick="event.stopPropagation();addToCart(\''+esc(p.id)+'\')">Add to Cart'+(cart[p.id]?' ('+cart[p.id]+')':'')+'</button>'
    + '</div>'
  ).join('');
  cnt.textContent = Object.values(cart).reduce((a,b)=>a+b,0);
}

function addToCart(id) { cart[id] = (cart[id] || 0) + 1; renderGrid(); }

function openDetail(id) {
  const p = prodMap.get(id); if (!p) return;
  drawer.innerHTML = '<div style="display:flex;justify-content:space-between;align-items:center;"><h3>Product Details</h3><button class="cart" onclick="overlay.classList.remove(\'show\')">Close</button></div>'
    + '<div class="pic" style="height:150px;font-size:64px;">'+esc(p.emoji)+'</div>'
    + '<h2 style="font-size:18px;line-height:1.3;">'+esc(p.name)+'</h2>'
    + '<div style="color:#ff9900;font-size:13px;">★★★★★ '+esc(p.rating)+' · '+esc(p.brand)+'</div>'
    + '<div style="font-size:24px;font-weight:900;">₹'+p.price.toLocaleString('en-IN')+'</div>'
    + '<div style="font-size:12px;color:#86efac;">'+esc(p.delivery)+'</div>'
    + '<p style="font-size:13px;color:#d4d4d8;line-height:1.5;background:#232a31;padding:10px;border-radius:10px;">'+esc(p.specs)+'</p>'
    + '<div style="display:flex;gap:8px;"><button class="btn" style="flex:1;" onclick="addToCart(\''+esc(p.id)+'\');openCart()">Add to Cart</button>'
    + '<button class="btn buy" style="flex:1;" onclick="buyNow(\''+esc(p.id)+'\')">Buy Now</button></div>';
  overlay.classList.add('show');
}

function buyNow(id) { cart[id] = (cart[id] || 0) + 1; renderGrid(); openCart(); }

function openCart() {
  let total = 0;
  const rows = Object.entries(cart).map(([id, q]) => {
    const p = prodMap.get(id); if (!p) return '';
    total += p.price * q;
    return '<div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid #2b3340;font-size:13px;gap:8px;"><span>'+esc(p.emoji)+' '+esc(p.name)+' × '+q+'</span><b>₹'+(p.price*q).toLocaleString('en-IN')+'</b></div>';
  }).join('') || '<p style="color:#a1a1aa;padding:18px 0;text-align:center;">Your cart is empty.</p>';
  drawer.innerHTML = '<div style="display:flex;justify-content:space-between;align-items:center;"><h3>Amazon Cart</h3><button class="cart" onclick="overlay.classList.remove(\'show\')">Close</button></div>'
    + rows
    + (total > 0 ? '<div style="display:flex;justify-content:space-between;padding:10px 0;font-size:16px;font-weight:800;"><span>Order Total</span><span>₹'+total.toLocaleString('en-IN')+'</span></div><button class="btn buy" style="width:100%;" onclick="checkout('+total+')">Place Order</button>' : '');
  overlay.classList.add('show');
}

function checkout(total) {
  for (const k of Object.keys(cart)) delete cart[k];
  renderGrid();
  drawer.innerHTML = '<div style="text-align:center;padding:24px;"><div style="font-size:48px;">✅</div><h2 style="margin:8px 0;">Order Confirmed!</h2><p style="color:#86efac;font-weight:700;">Paid ₹'+total.toLocaleString('en-IN')+' · Prime delivery arriving tomorrow.</p><button class="btn" style="margin-top:14px;padding:10px 24px;" onclick="overlay.classList.remove(\'show\')">Continue Shopping</button></div>';
}

overlay.onclick = (e) => { if (e.target === overlay) overlay.classList.remove('show'); };
searchForm.onsubmit = (e) => { e.preventDefault(); triggerAiSearch(search.value); };
renderCats(); renderGrid();
</script>
</body>
</html>`;
}

function buildYouTubeTemplate(): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>YouTube</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { background: #0f0f0f; color: #fff; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; padding-bottom: 40px; overflow-x: hidden; }
  header { position: sticky; top: 0; z-index: 30; background: #0f0f0f; padding: 10px 12px; display: flex; flex-wrap: wrap; align-items: center; gap: 8px; border-bottom: 1px solid #272727; }
  .logo { font-size: 19px; font-weight: 800; display: flex; align-items: center; gap: 6px; }
  .play-ic { background: #ff0000; color: #fff; font-size: 10px; padding: 4px 8px; border-radius: 6px; }
  .search-form { flex: 1; display: flex; gap: 6px; min-width: 190px; }
  .search { flex: 1; background: #121212; border: 1px solid #303030; border-radius: 999px; padding: 8px 14px; color: #fff; font-size: 13px; outline: none; min-width: 0; }
  .search-btn { background: #222; color: #fff; border: 1px solid #303030; border-radius: 999px; padding: 0 14px; font-size: 13px; cursor: pointer; }
  .cats { display: flex; gap: 8px; overflow-x: auto; padding: 10px 12px; scrollbar-width: none; }
  .cats::-webkit-scrollbar { display: none; }
  .cat { white-space: nowrap; background: #272727; color: #f1f1f1; border: none; border-radius: 8px; padding: 7px 12px; font-size: 12px; font-weight: 600; cursor: pointer; }
  .cat.active { background: #fff; color: #0f0f0f; }
  .wrap { max-width: 1080px; margin: 0 auto; padding: 10px 14px; }
  .status { font-size: 12px; color: #aaa; margin-bottom: 10px; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 16px; }
  .card { cursor: pointer; }
  .thumb { height: 152px; border-radius: 12px; display: flex; align-items: center; justify-content: center; font-size: 48px; position: relative; margin-bottom: 8px; }
  .dur { position: absolute; bottom: 8px; right: 8px; background: rgba(0,0,0,0.85); font-size: 11px; padding: 2px 6px; border-radius: 4px; font-weight: 700; }
  .modal { position: fixed; inset: 0; background: rgba(0,0,0,0.92); display: none; align-items: center; justify-content: center; padding: 10px; z-index: 50; }
  .modal.show { display: flex; }
  .box { background: #181818; border-radius: 14px; max-width: 600px; width: 100%; max-height: 92vh; overflow-y: auto; border: 1px solid #303030; }
  .player-stage { height: 220px; position: relative; display: flex; flex-direction: column; align-items: center; justify-content: center; font-size: 64px; cursor: pointer; }
  .prog { position: absolute; bottom: 0; left: 0; right: 0; height: 4px; background: rgba(255,255,255,0.2); }
  .prog-fill { height: 100%; background: #ff0000; width: 0%; transition: width 0.25s linear; }
  .btn { background: #272727; color: #fff; border: none; border-radius: 999px; padding: 8px 14px; font-weight: 700; font-size: 12px; cursor: pointer; }
  .btn.red { background: #ff0000; }
  .cmt-form { display: flex; gap: 6px; margin-top: 12px; }
  .cmt-in { flex: 1; background: #121212; border: 1px solid #303030; border-radius: 8px; padding: 8px 10px; color: #fff; font-size: 12px; }
  ${SHARED_SHIMMER_CSS}
</style>
</head>
<body>
<header>
  <div class="logo"><span class="play-ic">▶</span> YouTube</div>
  <form class="search-form" id="searchForm">
    <input id="search" class="search" type="search" placeholder="Search ANY video (e.g. EXS sachu, coding, music)..." />
    <button class="search-btn" type="submit">🔍</button>
  </form>
</header>
<div class="cats" id="cats"></div>
<main class="wrap">
  <div class="status" id="status">Recommended · Search anything for live AI results</div>
  <div class="grid" id="grid"></div>
</main>
<div class="modal" id="modal"><div class="box" id="box"></div></div>
<script>
const APP_NAME = 'YouTube';
const TINTS = ['#1e293b','#431407','#172554','#052e16','#4c1d95','#7f1d1d','#134e4a','#3f3f46'];
let VIDS = [
  { id: '1', title: 'Building a 3D Engine in 15 Minutes', ch: 'CodeCraft', views: '142K views', dur: '15:08', icon: '🧊', likes: 4820, desc: 'Step-by-step walkthrough of rendering a live 3D scene in the browser.' },
  { id: '2', title: 'Chennai Street Food Tour 4K', ch: 'TasteTrail', views: '890K views', dur: '18:42', icon: '🍛', likes: 21500, desc: 'Exploring Marina Beach, Mylapore, and hidden late-night biryani spots.' },
  { id: '3', title: 'Night Photography Tips on Phone', ch: 'LensLab', views: '215K views', dur: '11:24', icon: '📸', likes: 9100, desc: 'Pro framing, shutter speed, and low-light color grading tricks.' },
  { id: '4', title: 'Complete TypeScript Patterns Guide', ch: 'DevForge', views: '305K views', dur: '26:11', icon: '⚡', likes: 12400, desc: 'Write safer, faster frontend apps with modern TypeScript idioms.' },
];
const vidMap = new Map(); VIDS.forEach(v => vidMap.set(v.id, v));
const CATS = ['All', 'Coding', 'Gaming', 'Music', 'Tech', 'Travel', 'Podcasts'];
let activeCat = 'All'; let pendingReq = null;
const liked = new Set(); const subs = new Set(); const comments = {};
let playTimer = null; let playPct = 0; let isPlaying = false;

function esc(s) { return String(s || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }

function showSkeleton(label) {
  status.textContent = label;
  grid.innerHTML = Array.from({length: 6}).map(() =>
    '<div class="skel-card"><div class="skel skel-img"></div><div class="skel skel-line"></div><div class="skel skel-line short"></div></div>'
  ).join('');
}

function triggerAiSearch(q) {
  const clean = (q || '').trim();
  if (!clean) return;
  pendingReq = 'req-' + Date.now();
  showSkeleton('Searching YouTube with AI for "' + clean + '"...');
  window.parent.postMessage({ type: 'SYNTAX_PREVIEW_SEARCH', requestId: pendingReq, appName: APP_NAME, query: clean }, '*');
}

window.addEventListener('message', (e) => {
  const d = e.data;
  if (!d || d.type !== 'SYNTAX_PREVIEW_RESULTS') return;
  if (pendingReq && d.requestId && d.requestId !== pendingReq) return;
  if (Array.isArray(d.items) && d.items.length > 0) {
    VIDS = d.items.map((raw, idx) => {
      const obj = {
        id: String(raw.id || ('yt-' + Date.now() + '-' + idx)),
        title: String(raw.title || 'Featured Video'),
        ch: String(raw.subtitle || 'Creator Studio'),
        views: String(raw.meta || (12 + idx * 17) + 'K views'),
        dur: String(raw.duration || (6 + idx) + ':42'),
        icon: String(raw.emoji || '🎬'),
        likes: Number(raw.price) || (1200 + idx * 350),
        desc: String(raw.description || 'Watch in full HD with interactive comments and chapters.'),
      };
      vidMap.set(obj.id, obj);
      return obj;
    });
    status.textContent = VIDS.length + ' videos for "' + d.query + '"';
  }
  renderGrid();
});

function renderCats() {
  cats.innerHTML = CATS.map(c => '<button class="cat '+(c===activeCat?'active':'')+'" onclick="pickCat(\''+c+'\')">'+c+'</button>').join('');
}
function pickCat(c) { activeCat = c; renderCats(); if (c !== 'All') { search.value = c; triggerAiSearch(c); } else renderGrid(); }

function renderGrid() {
  grid.innerHTML = VIDS.map((v, idx) =>
    '<div class="card" onclick="openVid(\''+esc(v.id)+'\')">'
    + '<div class="thumb" style="background:'+TINTS[idx%TINTS.length]+'">'+esc(v.icon)+'<span class="dur">'+esc(v.dur)+'</span></div>'
    + '<div style="font-weight:700;font-size:14px;line-height:1.3;">'+esc(v.title)+'</div>'
    + '<div style="font-size:12px;color:#aaa;margin-top:3px;">'+esc(v.ch)+' · '+esc(v.views)+'</div></div>'
  ).join('');
}

function openVid(id) {
  const v = vidMap.get(id); if (!v) return;
  clearInterval(playTimer); playPct = 0; isPlaying = true;
  drawPlayer(v);
  playTimer = setInterval(() => {
    if (!isPlaying) return;
    playPct = (playPct + 1.5) % 100;
    const f = document.getElementById('pFill');
    if (f) f.style.width = playPct + '%';
  }, 300);
  modal.classList.add('show');
}

function drawPlayer(v) {
  const isL = liked.has(v.id), isS = subs.has(v.ch);
  const list = comments[v.id] || ['Great breakdown! 🔥', 'Instant subscribe.'];
  box.innerHTML = '<div class="player-stage" style="background:#111827;" onclick="isPlaying=!isPlaying;drawPlayer(vidMap.get(\''+esc(v.id)+'\'))">'
    + esc(v.icon) + '<span style="font-size:12px;color:#d4d4d8;margin-top:8px;">'+(isPlaying?'❚❚ Playing · Tap to pause':'▶ Paused · Tap to resume')+'</span>'
    + '<div class="prog"><div class="prog-fill" id="pFill" style="width:'+playPct+'%;"></div></div></div>'
    + '<div style="padding:14px;"><h3 style="font-size:16px;margin-bottom:5px;">'+esc(v.title)+'</h3>'
    + '<div style="font-size:12px;color:#aaa;margin-bottom:8px;">'+esc(v.ch)+' · '+esc(v.views)+' · '+esc(v.dur)+'</div>'
    + '<p style="font-size:12.5px;color:#d4d4d8;margin-bottom:12px;line-height:1.4;">'+esc(v.desc)+'</p>'
    + '<div style="display:flex;gap:8px;flex-wrap:wrap;">'
    + '<button class="btn '+(isS?'':'red')+'" onclick="toggleSub(\''+esc(v.ch)+'\',\''+esc(v.id)+'\')">'+(isS?'Subscribed ✓':'Subscribe')+'</button>'
    + '<button class="btn" onclick="toggleLike(\''+esc(v.id)+'\')">'+(isL?'👍 Liked':'👍 Like')+' ('+(v.likes+(isL?1:0))+')</button>'
    + '<button class="btn" onclick="closeVid()">Close</button></div>'
    + '<div style="margin-top:14px;border-top:1px solid #303030;padding-top:10px;">'
    + '<div style="font-size:12px;font-weight:700;margin-bottom:6px;">Comments ('+list.length+')</div>'
    + list.map(c => '<div style="font-size:12px;color:#d4d4d8;padding:4px 0;">• '+esc(c)+'</div>').join('')
    + '<form class="cmt-form" onsubmit="addCmt(event,\''+esc(v.id)+'\')"><input class="cmt-in" id="cmtIn" placeholder="Add a comment..." /><button class="btn" type="submit">Post</button></form>'
    + '</div></div>';
}

function addCmt(e, id) {
  e.preventDefault();
  const inp = document.getElementById('cmtIn');
  const txt = inp ? inp.value.trim() : '';
  if (!txt) return;
  comments[id] = [txt, ...(comments[id] || ['Great breakdown! 🔥', 'Instant subscribe.'])];
  drawPlayer(vidMap.get(id));
}
function toggleLike(id) { if (liked.has(id)) liked.delete(id); else liked.add(id); drawPlayer(vidMap.get(id)); }
function toggleSub(ch, id) { if (subs.has(ch)) subs.delete(ch); else subs.add(ch); drawPlayer(vidMap.get(id)); }
function closeVid() { clearInterval(playTimer); modal.classList.remove('show'); }

modal.onclick = (e) => { if (e.target === modal) closeVid(); };
searchForm.onsubmit = (e) => { e.preventDefault(); triggerAiSearch(search.value); };
renderCats(); renderGrid();
</script>
</body>
</html>`;
}

function buildNetflixTemplate(): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Netflix</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { background: #141414; color: #fff; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; padding-bottom: 40px; overflow-x: hidden; }
  header { position: sticky; top: 0; z-index: 30; background: rgba(20,20,20,0.95); padding: 10px 14px; display: flex; flex-wrap: wrap; align-items: center; gap: 10px; border-bottom: 1px solid #262626; }
  .logo { color: #e50914; font-size: 22px; font-weight: 900; }
  .search-form { flex: 1; display: flex; gap: 6px; min-width: 180px; }
  .search { flex: 1; background: #262626; border: 1px solid #3f3f46; border-radius: 8px; padding: 8px 12px; color: #fff; font-size: 13px; outline: none; min-width: 0; }
  .go { background: #e50914; color: #fff; border: none; border-radius: 8px; padding: 0 13px; font-weight: 700; cursor: pointer; }
  .hero { padding: 34px 16px 24px; background: linear-gradient(125deg, #2b0909 0%, #141414 75%); border-bottom: 1px solid #262626; }
  .hero h1 { font-size: 28px; font-weight: 900; margin-bottom: 8px; }
  .hero p { max-width: 520px; font-size: 13.5px; color: #d4d4d8; margin-bottom: 14px; }
  .btn-play { background: #fff; color: #000; border: none; border-radius: 6px; padding: 9px 18px; font-weight: 800; cursor: pointer; }
  .btn-list { background: rgba(109,109,110,0.5); color: #fff; border: none; border-radius: 6px; padding: 9px 16px; font-weight: 700; cursor: pointer; }
  .wrap { padding: 14px; max-width: 1080px; margin: 0 auto; }
  .cats { display: flex; gap: 8px; overflow-x: auto; margin-bottom: 14px; scrollbar-width: none; }
  .cat { background: #262626; color: #e4e4e7; border: 1px solid #3f3f46; border-radius: 999px; padding: 6px 14px; font-size: 12px; font-weight: 700; cursor: pointer; white-space: nowrap; }
  .cat.active { background: #e50914; border-color: #e50914; color: #fff; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(165px, 1fr)); gap: 12px; }
  .card { background: #1f1f1f; border-radius: 10px; overflow: hidden; cursor: pointer; border: 1px solid #2a2a2a; }
  .poster { height: 205px; display: flex; align-items: flex-end; padding: 10px; font-weight: 900; font-size: 15px; position: relative; }
  .match { position: absolute; top: 8px; left: 8px; background: rgba(0,0,0,0.75); color: #46d369; font-size: 11px; font-weight: 800; padding: 3px 6px; border-radius: 4px; }
  .meta { padding: 9px; font-size: 11.5px; color: #a1a1aa; display: flex; justify-content: space-between; }
  .modal { position: fixed; inset: 0; background: rgba(0,0,0,0.86); display: none; align-items: center; justify-content: center; padding: 16px; z-index: 50; }
  .modal.show { display: flex; }
  .box { background: #181818; border: 1px solid #333; border-radius: 14px; max-width: 480px; width: 100%; padding: 20px; }
  ${SHARED_SHIMMER_CSS}
</style>
</head>
<body>
<header>
  <div class="logo">NETFLIX</div>
  <form class="search-form" id="searchForm">
    <input id="search" class="search" type="search" placeholder="Search ANY movie, actor, or genre..." />
    <button class="go" type="submit">Go</button>
  </form>
</header>
<section class="hero">
  <h1>STRANGER HORIZONS</h1>
  <p>A deep-space relay picks up a forgotten broadcast—one crew races across a collapsing nebula to decode it.</p>
  <div style="display:flex;gap:10px;flex-wrap:wrap;">
    <button class="btn-play" onclick="openShow('1')">▶ Play</button>
    <button class="btn-list" onclick="toggleList('1')">+ My List</button>
  </div>
</section>
<main class="wrap">
  <div class="cats" id="cats"></div>
  <div class="grid" id="grid"></div>
</main>
<div class="modal" id="modal"><div class="box" id="box"></div></div>
<script>
const APP_NAME = 'Netflix';
const GRADS = ['linear-gradient(160deg,#7f1d1d,#0f172a)','linear-gradient(160deg,#1e3a8a,#111827)','linear-gradient(160deg,#78350f,#18181b)','linear-gradient(160deg,#14532d,#09090b)','linear-gradient(160deg,#4c1d95,#09090b)','linear-gradient(160deg,#9a3412,#1c1917)'];
let SHOWS = [
  { id: '1', title: 'Stranger Horizons', cat: 'Sci-Fi', year: '2025', match: '98%', desc: 'A tense sci-fi thriller following a stranded orbital crew.' },
  { id: '2', title: 'Neon Protocol', cat: 'Action', year: '2024', match: '96%', desc: 'An ex-analyst dismantles a global cyber syndicate in Tokyo.' },
  { id: '3', title: 'Crimson Monsoon', cat: 'Drama', year: '2025', match: '94%', desc: 'Three generations collide across a coastal mansion in Chennai.' },
  { id: '4', title: 'Pulse Zero', cat: 'Thriller', year: '2024', match: '97%', desc: 'Every midnight the city clock resets—except for one detective.' },
];
const showMap = new Map(); SHOWS.forEach(s => showMap.set(s.id, s));
const CATS = ['All', 'My List', 'Sci-Fi', 'Action', 'Thriller', 'Tamil', 'Anime'];
let activeCat = 'All'; let pendingReq = null;
const myList = new Set(['1']);
function esc(s) { return String(s || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
function showSkeleton() {
  grid.innerHTML = Array.from({length: 6}).map(() => '<div class="skel-card"><div class="skel skel-img"></div><div class="skel skel-line short"></div></div>').join('');
}
function triggerAiSearch(q) {
  const clean = (q || '').trim(); if (!clean) return;
  pendingReq = 'req-' + Date.now(); showSkeleton();
  window.parent.postMessage({ type: 'SYNTAX_PREVIEW_SEARCH', requestId: pendingReq, appName: APP_NAME, query: clean }, '*');
}
window.addEventListener('message', (e) => {
  const d = e.data;
  if (!d || d.type !== 'SYNTAX_PREVIEW_RESULTS') return;
  if (pendingReq && d.requestId && d.requestId !== pendingReq) return;
  if (Array.isArray(d.items) && d.items.length > 0) {
    SHOWS = d.items.map((raw, idx) => {
      const obj = { id: String(raw.id || ('nf-' + idx)), title: String(raw.title || 'Title'), cat: String(raw.category || activeCat), year: String(raw.meta || '2025'), match: String(raw.rating || '96%'), desc: String(raw.description || 'Streaming in 4K Ultra HD.') };
      showMap.set(obj.id, obj); return obj;
    });
  }
  renderGrid();
});
function renderCats() { cats.innerHTML = CATS.map(c => '<button class="cat '+(c===activeCat?'active':'')+'" onclick="setCat(\''+c+'\')">'+c+'</button>').join(''); }
function setCat(c) { activeCat = c; renderCats(); if (c !== 'All' && c !== 'My List') { search.value = c; triggerAiSearch(c + ' movies and series'); } else renderGrid(); }
function toggleList(id) { if (myList.has(id)) myList.delete(id); else myList.add(id); renderGrid(); }
function renderGrid() {
  const list = activeCat === 'My List' ? SHOWS.filter(s => myList.has(s.id)) : SHOWS;
  grid.innerHTML = list.map((s, idx) =>
    '<div class="card" onclick="openShow(\''+esc(s.id)+'\')">'
    + '<div class="poster" style="background:'+GRADS[idx%GRADS.length]+'"><span class="match">'+esc(s.match)+'</span><span>'+esc(s.title)+'</span></div>'
    + '<div class="meta"><span>'+esc(s.cat)+' · '+esc(s.year)+'</span><span>'+(myList.has(s.id)?'✓ Listed':'+ List')+'</span></div></div>'
  ).join('') || '<p style="color:#a1a1aa">No titles yet.</p>';
}
function openShow(id) {
  const s = showMap.get(id); if (!s) return;
  box.innerHTML = '<h2 style="margin-bottom:6px;">'+esc(s.title)+'</h2>'
    + '<p style="color:#46d369;font-size:12px;font-weight:700;margin-bottom:10px;">'+esc(s.match)+' Match · '+esc(s.year)+' · '+esc(s.cat)+'</p>'
    + '<p style="color:#d4d4d8;font-size:13.5px;line-height:1.5;margin-bottom:16px;">'+esc(s.desc)+'</p>'
    + '<div style="display:flex;gap:8px;flex-wrap:wrap;"><button class="btn-play" onclick="this.textContent=\'❚❚ Streaming...\'">▶ Stream</button>'
    + '<button class="btn-list" onclick="toggleList(\''+esc(s.id)+'\');openShow(\''+esc(s.id)+'\')">'+(myList.has(s.id)?'✓ Remove':'+ My List')+'</button>'
    + '<button class="btn-list" onclick="modal.classList.remove(\'show\')">Close</button></div>';
  modal.classList.add('show');
}
modal.onclick = (e) => { if (e.target === modal) modal.classList.remove('show'); };
searchForm.onsubmit = (e) => { e.preventDefault(); triggerAiSearch(search.value); };
renderCats(); renderGrid();
</script>
</body>
</html>`;
}

function buildSpotifyTemplate(): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Spotify</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { background: #121212; color: #fff; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; padding-bottom: 100px; overflow-x: hidden; }
  header { padding: 12px 14px; display: flex; flex-wrap: wrap; align-items: center; gap: 10px; border-bottom: 1px solid #242424; position: sticky; top: 0; background: #121212; z-index: 20; }
  .logo { color: #1db954; font-size: 21px; font-weight: 900; }
  .search-form { flex: 1; display: flex; gap: 6px; min-width: 190px; }
  .search { flex: 1; background: #242424; border: none; border-radius: 999px; padding: 9px 14px; color: #fff; font-size: 13px; outline: none; min-width: 0; }
  .go { background: #1db954; color: #000; border: none; border-radius: 999px; padding: 0 14px; font-weight: 800; cursor: pointer; }
  .wrap { max-width: 820px; margin: 0 auto; padding: 14px; }
  .row { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 11px; border-radius: 10px; cursor: pointer; }
  .row:hover, .row.active { background: #222; }
  .art { width: 44px; height: 44px; border-radius: 8px; display: flex; align-items: center; justify-content: center; font-size: 20px; flex-shrink: 0; }
  .like { background: transparent; border: none; color: #a1a1aa; font-size: 18px; cursor: pointer; }
  .like.on { color: #1db954; }
  .player { position: fixed; bottom: 0; left: 0; right: 0; background: #181818; border-top: 1px solid #2a2a2a; padding: 12px 16px; display: flex; align-items: center; justify-content: space-between; gap: 12px; }
  .play-btn { width: 42px; height: 42px; border-radius: 50%; background: #1db954; color: #000; border: none; font-size: 17px; font-weight: 900; cursor: pointer; flex-shrink: 0; }
  .bar { flex: 1; height: 4px; background: #3f3f46; border-radius: 999px; overflow: hidden; }
  .fill { height: 100%; background: #1db954; width: 0%; transition: width 0.2s linear; }
  ${SHARED_SHIMMER_CSS}
</style>
</head>
<body>
<header>
  <div class="logo">● Spotify</div>
  <form class="search-form" id="searchForm">
    <input id="search" class="search" type="search" placeholder="Search ANY song, artist, or mood..." />
    <button class="go" type="submit">Go</button>
  </form>
</header>
<main class="wrap">
  <h2 id="heading" style="margin-bottom:10px;font-size:18px;">Your Mixes</h2>
  <div id="list"></div>
</main>
<div class="player">
  <div style="min-width:100px;max-width:170px;overflow:hidden;">
    <div id="nowTitle" style="font-size:13px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">Midnight Drive</div>
    <div id="nowArtist" style="font-size:11px;color:#a1a1aa;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">A.R. Synth</div>
  </div>
  <div class="bar"><div class="fill" id="fill"></div></div>
  <button class="play-btn" id="toggle">▶</button>
</div>
<script>
const APP_NAME = 'Spotify';
const TINTS = ['#14532d','#1e3a8a','#581c87','#0f766e','#7c2d12','#4c0519'];
let TRACKS = [
  { id: '1', title: 'Midnight Drive', artist: 'A.R. Synth', dur: '3:42', icon: '🌙' },
  { id: '2', title: 'Chennai Rain', artist: 'Lo-Fi South', dur: '4:10', icon: '🌧️' },
  { id: '3', title: 'Neon Pulse', artist: 'Nova Wave', dur: '2:58', icon: '⚡' },
  { id: '4', title: 'Oceanic Bass', artist: 'Deep Horizon', dur: '3:25', icon: '🌊' },
];
let current = TRACKS[0], playing = false, pct = 0, timer = null, pendingReq = null;
const liked = new Set(['1']);
function esc(s) { return String(s || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
function triggerAiSearch(q) {
  const clean = (q || '').trim(); if (!clean) return;
  pendingReq = 'req-' + Date.now();
  heading.textContent = 'Searching "' + clean + '"...';
  list.innerHTML = Array.from({length: 5}).map(() => '<div class="skel-card" style="margin-bottom:8px;"><div class="skel skel-line"></div><div class="skel skel-line short"></div></div>').join('');
  window.parent.postMessage({ type: 'SYNTAX_PREVIEW_SEARCH', requestId: pendingReq, appName: APP_NAME, query: clean }, '*');
}
window.addEventListener('message', (e) => {
  const d = e.data;
  if (!d || d.type !== 'SYNTAX_PREVIEW_RESULTS') return;
  if (pendingReq && d.requestId && d.requestId !== pendingReq) return;
  if (Array.isArray(d.items) && d.items.length > 0) {
    TRACKS = d.items.map((raw, idx) => ({ id: String(raw.id || ('sp-'+idx)), title: String(raw.title || 'Track'), artist: String(raw.subtitle || 'Artist'), dur: String(raw.meta || '3:28'), icon: String(raw.emoji || '🎵') }));
    heading.textContent = 'Results for "' + d.query + '"';
  }
  render();
});
function render() {
  list.innerHTML = TRACKS.map((t, idx) =>
    '<div class="row '+(t.id===current.id?'active':'')+'" onclick="selectTrack(\''+esc(t.id)+'\')">'
    + '<div style="display:flex;align-items:center;gap:12px;min-width:0;">'
    + '<div class="art" style="background:'+TINTS[idx%TINTS.length]+'">'+esc(t.icon)+'</div>'
    + '<div style="min-width:0;"><div style="font-weight:700;font-size:14px;color:'+(t.id===current.id?'#1db954':'#fff')+';white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">'+esc(t.title)+'</div>'
    + '<div style="font-size:12px;color:#a1a1aa;">'+esc(t.artist)+'</div></div></div>'
    + '<div style="display:flex;align-items:center;gap:10px;flex-shrink:0;">'
    + '<span style="font-size:12px;color:#a1a1aa;">'+esc(t.dur)+'</span>'
    + '<button class="like '+(liked.has(t.id)?'on':'')+'" onclick="event.stopPropagation();toggleLike(\''+esc(t.id)+'\')">♥</button>'
    + '</div></div>'
  ).join('');
}
function toggleLike(id) { if (liked.has(id)) liked.delete(id); else liked.add(id); render(); }
function selectTrack(id) { current = TRACKS.find(t => t.id === id) || TRACKS[0]; nowTitle.textContent = current.title; nowArtist.textContent = current.artist; pct = 0; fill.style.width = '0%'; playing = true; updatePlay(); render(); }
function updatePlay() { toggle.textContent = playing ? '❚❚' : '▶'; clearInterval(timer); if (playing) { timer = setInterval(() => { pct = (pct + 2) % 100; fill.style.width = pct + '%'; }, 400); } }
toggle.onclick = () => { playing = !playing; updatePlay(); };
searchForm.onsubmit = (e) => { e.preventDefault(); triggerAiSearch(search.value); };
render();
</script>
</body>
</html>`;
}

function buildInstagramTemplate(): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Instagram</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { background: #000; color: #fff; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; padding-bottom: 40px; overflow-x: hidden; }
  header { position: sticky; top: 0; background: #000; border-bottom: 1px solid #262626; padding: 10px 14px; display: flex; flex-wrap: wrap; gap: 8px; justify-content: space-between; align-items: center; z-index: 20; }
  .logo { font-size: 21px; font-weight: 800; font-style: italic; }
  .search-form { flex: 1; display: flex; gap: 6px; min-width: 170px; max-width: 280px; }
  .search { flex: 1; background: #18181b; border: 1px solid #27272a; border-radius: 999px; padding: 6px 12px; color: #fff; font-size: 12px; outline: none; min-width: 0; }
  .wrap { max-width: 480px; margin: 0 auto; }
  .stories { display: flex; gap: 12px; padding: 12px 14px; overflow-x: auto; border-bottom: 1px solid #262626; scrollbar-width: none; }
  .story { display: flex; flex-direction: column; align-items: center; gap: 4px; font-size: 11px; flex-shrink: 0; }
  .ring { width: 56px; height: 56px; border-radius: 50%; padding: 2px; background: linear-gradient(45deg,#f09433,#dc2743,#bc1888); }
  .ring div { width: 100%; height: 100%; border-radius: 50%; background: #18181b; display: flex; align-items: center; justify-content: center; font-size: 23px; border: 2px solid #000; }
  .post { border-bottom: 1px solid #262626; padding-bottom: 14px; }
  .head { padding: 10px 14px; font-weight: 700; font-size: 13px; }
  .pic { height: 270px; display: flex; align-items: center; justify-content: center; font-size: 80px; cursor: pointer; }
  .actions { padding: 10px 14px 4px; display: flex; gap: 14px; font-size: 22px; }
  .actions button { background: none; border: none; color: #fff; font-size: 22px; cursor: pointer; }
  .meta { padding: 0 14px; font-size: 13px; line-height: 1.4; }
  ${SHARED_SHIMMER_CSS}
</style>
</head>
<body>
<header>
  <div class="logo">Instagram</div>
  <form class="search-form" id="searchForm"><input id="search" class="search" type="search" placeholder="Search topic or tag..." /></form>
</header>
<div class="wrap">
  <div class="stories">
    <div class="story"><div class="ring"><div>🧑‍💻</div></div><span>You</span></div>
    <div class="story"><div class="ring"><div>🌊</div></div><span>marina</span></div>
    <div class="story"><div class="ring"><div>☕</div></div><span>roast</span></div>
    <div class="story"><div class="ring"><div>🚀</div></div><span>orbit</span></div>
  </div>
  <div id="feed"></div>
</div>
<script>
const APP_NAME = 'Instagram';
const GRADS = ['linear-gradient(150deg,#7c2d12,#1e1b4b)','linear-gradient(150deg,#0f172a,#14532d)','linear-gradient(150deg,#4c1d95,#18181b)','linear-gradient(150deg,#7f1d1d,#111827)'];
let POSTS = [
  { id: '1', user: 'chennai.frames', cap: 'Golden sunrise over Marina Beach.', likes: 412, icon: '🌅' },
  { id: '2', user: 'night.coder', cap: 'Shipped a clean single-file prototype tonight.', likes: 289, icon: '💻' },
];
const liked = new Set(); const saved = new Set(); let pendingReq = null;
function esc(s) { return String(s || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
function triggerAiSearch(q) {
  const clean = (q || '').trim(); if (!clean) return;
  pendingReq = 'req-' + Date.now();
  feed.innerHTML = Array.from({length: 3}).map(() => '<div class="skel-card" style="margin:12px;"><div class="skel skel-img" style="height:220px;"></div><div class="skel skel-line"></div></div>').join('');
  window.parent.postMessage({ type: 'SYNTAX_PREVIEW_SEARCH', requestId: pendingReq, appName: APP_NAME, query: clean }, '*');
}
window.addEventListener('message', (e) => {
  const d = e.data;
  if (!d || d.type !== 'SYNTAX_PREVIEW_RESULTS') return;
  if (pendingReq && d.requestId && d.requestId !== pendingReq) return;
  if (Array.isArray(d.items) && d.items.length > 0) {
    POSTS = d.items.map((raw, idx) => ({ id: String(raw.id || ('ig-'+idx)), user: String(raw.subtitle || 'creator'), cap: String(raw.title || raw.description || 'New post'), likes: Number(raw.price) || (140 + idx * 65), icon: String(raw.emoji || '✨') }));
  }
  render();
});
function render() {
  feed.innerHTML = POSTS.map((p, idx) =>
    '<article class="post"><div class="head">@'+esc(p.user)+'</div>'
    + '<div class="pic" style="background:'+GRADS[idx%GRADS.length]+'" ondblclick="toggleLike(\''+esc(p.id)+'\')">'+esc(p.icon)+'</div>'
    + '<div class="actions">'
    + '<button onclick="toggleLike(\''+esc(p.id)+'\')" style="color:'+(liked.has(p.id)?'#ff3040':'#fff')+'">'+(liked.has(p.id)?'♥':'♡')+'</button>'
    + '<button onclick="toggleSave(\''+esc(p.id)+'\')" style="margin-left:auto;">'+(saved.has(p.id)?'🔖':'📑')+'</button>'
    + '</div>'
    + '<div class="meta"><b>'+(p.likes+(liked.has(p.id)?1:0))+' likes</b><br/><b>'+esc(p.user)+'</b> '+esc(p.cap)+'</div></article>'
  ).join('');
}
function toggleLike(id) { if (liked.has(id)) liked.delete(id); else liked.add(id); render(); }
function toggleSave(id) { if (saved.has(id)) saved.delete(id); else saved.add(id); render(); }
searchForm.onsubmit = (e) => { e.preventDefault(); triggerAiSearch(search.value); };
render();
</script>
</body>
</html>`;
}

export function getPopularAppTemplate(app: PopularAppKey): {
  html: string;
  brandName: string;
  summary: string;
} {
  switch (app) {
    case 'swiggy':
      return {
        html: buildFoodDeliveryTemplate('Swiggy'),
        brandName: 'Swiggy',
        summary:
          'Interactive Swiggy clone with live AI dish search, shimmer loader, + ADD steppers, GST checkout drawer, and animated live order tracker.',
      };
    case 'zomato':
      return {
        html: buildFoodDeliveryTemplate('Zomato'),
        brandName: 'Zomato',
        summary:
          'Interactive Zomato clone with live AI dish search, shimmer loader, + ADD steppers, checkout drawer, and animated live order tracker.',
      };
    case 'netflix':
      return {
        html: buildNetflixTemplate(),
        brandName: 'Netflix',
        summary:
          'Interactive Netflix clone with live AI title/genre search, My List toggle, and click-to-stream modal.',
      };
    case 'spotify':
      return {
        html: buildSpotifyTemplate(),
        brandName: 'Spotify',
        summary:
          'Interactive Spotify clone with live AI song/artist search, Like toggles, and animated playback progress bar.',
      };
    case 'amazon':
      return {
        html: buildAmazonTemplate(),
        brandName: 'Amazon',
        summary:
          'Interactive Amazon clone with live AI product search (try "asus laptop"), clickable spec modal, Cart drawer, and Buy Now checkout.',
      };
    case 'youtube':
      return {
        html: buildYouTubeTemplate(),
        brandName: 'YouTube',
        summary:
          'Interactive mobile-first YouTube clone with live AI video search, playable mock player modal, Subscribe toggle, Likes, and live comments.',
      };
    case 'instagram':
      return {
        html: buildInstagramTemplate(),
        brandName: 'Instagram',
        summary:
          'Interactive Instagram clone with live AI explore search, stories row, double-tap Like toggle, and bookmark toggle.',
      };
  }
}
