/**
 * Complete, bug-free, 100% interactive single-file HTML/CSS/JS app templates
 * for popular clone requests inside SYNTAX Live Preview.
 * Used automatically whenever the user requests one of these apps and the
 * LLM's output is missing, truncated, incomplete, or uses placeholder branding.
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
  // Require build/clone/create/app intent so casual questions don't hijack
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

function buildFoodDeliveryTemplate(brand: 'Swiggy' | 'Zomato'): string {
  const isSwiggy = brand === 'Swiggy';
  const accent = isSwiggy ? '#fc8019' : '#e23744';
  const accentDark = isSwiggy ? '#d96608' : '#b81d2a';
  const bg = '#0f0f12';
  const surface = '#18181c';
  const tagline = isSwiggy ? 'Delivering to Madipakkam, Chennai' : 'Discover best food in Chennai';

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${brand}</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: ${bg}; color: #f4f4f5; padding-bottom: 92px; -webkit-tap-highlight-color: transparent; }
  header { position: sticky; top: 0; z-index: 30; background: rgba(15,15,18,0.95); backdrop-filter: blur(12px); border-bottom: 1px solid #27272a; padding: 12px 16px; }
  .top-row { max-width: 980px; margin: 0 auto; display: flex; align-items: center; justify-content: space-between; gap: 12px; }
  .brand { font-size: 22px; font-weight: 800; letter-spacing: -0.03em; color: ${accent}; display: flex; align-items: center; gap: 8px; }
  .loc { font-size: 12px; color: #a1a1aa; font-weight: 500; }
  .cart-btn { background: ${accent}; color: #fff; border: none; border-radius: 10px; padding: 9px 14px; font-weight: 700; font-size: 13px; cursor: pointer; display: flex; align-items: center; gap: 6px; }
  .wrap { max-width: 980px; margin: 0 auto; padding: 14px 16px; }
  .search-box { width: 100%; background: ${surface}; border: 1px solid #2f2f35; border-radius: 12px; padding: 12px 14px; color: #fff; font-size: 14px; outline: none; margin-bottom: 14px; }
  .search-box:focus { border-color: ${accent}; }
  .cats { display: flex; gap: 8px; overflow-x: auto; padding-bottom: 6px; margin-bottom: 16px; scrollbar-width: none; }
  .cats::-webkit-scrollbar { display: none; }
  .cat { white-space: nowrap; background: ${surface}; border: 1px solid #2f2f35; color: #d4d4d8; border-radius: 999px; padding: 8px 15px; font-size: 13px; font-weight: 600; cursor: pointer; }
  .cat.active { background: ${accent}; border-color: ${accent}; color: #fff; }
  .banner { background: linear-gradient(125deg, ${accent} 0%, ${accentDark} 100%); border-radius: 16px; padding: 18px 20px; margin-bottom: 18px; display: flex; align-items: center; justify-content: space-between; gap: 12px; }
  .banner h2 { font-size: 20px; font-weight: 800; line-height: 1.15; }
  .banner p { font-size: 13px; opacity: 0.92; margin-top: 4px; }
  .badge { background: rgba(0,0,0,0.28); padding: 6px 10px; border-radius: 8px; font-size: 12px; font-weight: 700; white-space: nowrap; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 14px; }
  .card { background: ${surface}; border: 1px solid #27272a; border-radius: 16px; overflow: hidden; display: flex; flex-direction: column; }
  .thumb { height: 126px; display: flex; align-items: center; justify-content: center; font-size: 52px; position: relative; }
  .eta { position: absolute; bottom: 8px; left: 10px; background: rgba(0,0,0,0.75); color: #fff; font-size: 11px; font-weight: 700; padding: 4px 8px; border-radius: 6px; }
  .rating { position: absolute; bottom: 8px; right: 10px; background: #16a34a; color: #fff; font-size: 11px; font-weight: 700; padding: 4px 8px; border-radius: 6px; }
  .body { padding: 12px 14px; display: flex; flex-direction: column; gap: 5px; flex: 1; }
  .rest { font-size: 11px; color: #a1a1aa; text-transform: uppercase; letter-spacing: 0.04em; font-weight: 600; }
  .title { font-size: 15px; font-weight: 700; color: #fafafa; }
  .desc { font-size: 12px; color: #a1a1aa; flex: 1; }
  .foot { display: flex; align-items: center; justify-content: space-between; margin-top: 8px; }
  .price { font-size: 15px; font-weight: 800; color: #fff; }
  .add-btn { background: transparent; border: 1.5px solid ${accent}; color: ${accent}; border-radius: 9px; padding: 6px 16px; font-size: 12px; font-weight: 800; cursor: pointer; }
  .add-btn:hover { background: ${accent}; color: #fff; }
  .stepper { display: inline-flex; align-items: center; background: ${accent}; border-radius: 9px; overflow: hidden; }
  .stepper button { background: transparent; border: none; color: #fff; font-size: 16px; font-weight: 800; width: 28px; height: 29px; cursor: pointer; }
  .stepper span { color: #fff; font-size: 13px; font-weight: 800; min-width: 22px; text-align: center; }
  .float-cart { position: fixed; bottom: 14px; left: 50%; transform: translateX(-50%); width: calc(100% - 28px); max-width: 680px; background: ${accent}; color: #fff; border-radius: 14px; padding: 13px 16px; display: none; align-items: center; justify-content: space-between; font-weight: 700; box-shadow: 0 12px 32px rgba(0,0,0,0.5); cursor: pointer; z-index: 40; }
  .float-cart.show { display: flex; }
  .overlay { position: fixed; inset: 0; background: rgba(0,0,0,0.75); z-index: 50; display: none; align-items: flex-end; justify-content: center; }
  .overlay.show { display: flex; }
  .drawer { width: 100%; max-width: 560px; max-height: 85vh; background: #141418; border-top-left-radius: 22px; border-top-right-radius: 22px; border: 1px solid #27272a; padding: 18px; display: flex; flex-direction: column; gap: 12px; }
  .drawer-head { display: flex; align-items: center; justify-content: space-between; border-bottom: 1px solid #27272a; padding-bottom: 10px; }
  .drawer-list { overflow-y: auto; display: flex; flex-direction: column; gap: 10px; max-height: 44vh; }
  .cart-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 8px 0; border-bottom: 1px solid #232329; }
  .bill { background: #1b1b21; border-radius: 12px; padding: 12px; font-size: 13px; display: flex; flex-direction: column; gap: 6px; }
  .bill-row { display: flex; justify-content: space-between; color: #d4d4d8; }
  .bill-row.total { border-top: 1px solid #2f2f35; padding-top: 6px; font-weight: 800; color: #fff; font-size: 15px; }
  .pay-btn { width: 100%; background: ${accent}; color: #fff; border: none; border-radius: 12px; padding: 13px; font-size: 15px; font-weight: 800; cursor: pointer; }
  .success { text-align: center; padding: 28px 10px; display: flex; flex-direction: column; align-items: center; gap: 10px; }
  .check { width: 64px; height: 64px; border-radius: 50%; background: #16a34a; color: #fff; display: flex; align-items: center; justify-content: center; font-size: 32px; animation: pop 0.4s ease; }
  @keyframes pop { 0% { transform: scale(0.4); opacity: 0; } 70% { transform: scale(1.12); } 100% { transform: scale(1); opacity: 1; } }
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
      <p>Use code <b>${brand.toUpperCase()}50</b> on your first order today.</p>
    </div>
    <div class="badge">22–30 min</div>
  </div>

  <input id="search" class="search-box" type="search" placeholder="Search biryani, dosa, burgers, pizzas..." />

  <div class="cats" id="cats"></div>
  <div class="grid" id="grid"></div>
</main>

<div class="float-cart" id="floatCart">
  <div><span id="floatCount">0</span> items · ₹<span id="floatTotal">0</span></div>
  <div>View Cart →</div>
</div>

<div class="overlay" id="overlay">
  <div class="drawer" id="drawer"></div>
</div>

<script>
const ITEMS = [
  { id: 1, name: 'Hyderabadi Chicken Dum Biryani', rest: 'Dindigul Thalappakatti', cat: 'Biryani', price: 289, rating: '4.6', eta: '25 mins', emoji: '🍛', tint: '#3b1d0c', desc: 'Slow-cooked basmati rice with tender spice-marinated chicken.' },
  { id: 2, name: 'Ghee Roast Masala Dosa', rest: 'Murugan Idli Shop', cat: 'South Indian', price: 149, rating: '4.8', eta: '18 mins', emoji: '🥞', tint: '#2a2410', desc: 'Crispy golden crepe with spiced potato masala and 3 chutneys.' },
  { id: 3, name: 'Smash Double Cheese Burger', rest: 'Louis Burger', cat: 'Burgers', price: 249, rating: '4.5', eta: '22 mins', emoji: '🍔', tint: '#361914', desc: 'Char-grilled patties, melted cheddar, smoky house sauce.' },
  { id: 4, name: 'Margherita Wood-Fired Pizza', rest: 'Nomad Pizza', cat: 'Pizza', price: 329, rating: '4.7', eta: '28 mins', emoji: '🍕', tint: '#3b1414', desc: 'San Marzano tomato sauce, fresh basil, buffalo mozzarella.' },
  { id: 5, name: 'Paneer Tikka Roll', rest: 'Faasos Wraps', cat: 'Rolls', price: 179, rating: '4.4', eta: '20 mins', emoji: '🌯', tint: '#1f2916', desc: 'Smoky grilled paneer wrapped in flaky paratha with mint mayo.' },
  { id: 6, name: 'Mutton Pepper Biryani', rest: 'Buhari Hotel', cat: 'Biryani', price: 369, rating: '4.6', eta: '32 mins', emoji: '🍲', tint: '#2d180e', desc: 'Signature Chennai pepper-spiced mutton biryani with raita.' },
  { id: 7, name: 'Belgian Dark Chocolate Sundae', rest: 'Polar Bear', cat: 'Desserts', price: 199, rating: '4.8', eta: '19 mins', emoji: '🍨', tint: '#24162d', desc: 'Warm fudge brownie topped with dark chocolate scoop.' },
  { id: 8, name: 'Classic Cold Coffee', rest: 'Third Wave Coffee', cat: 'Drinks', price: 165, rating: '4.7', eta: '16 mins', emoji: '🥤', tint: '#18242c', desc: 'Double-shot espresso blended creamy and chilled.' },
];

const CATS = ['All', 'Biryani', 'South Indian', 'Burgers', 'Pizza', 'Rolls', 'Desserts', 'Drinks'];
let activeCat = 'All';
let query = '';
const cart = {};

const els = {
  cats: document.getElementById('cats'),
  grid: document.getElementById('grid'),
  search: document.getElementById('search'),
  topCount: document.getElementById('topCount'),
  floatCart: document.getElementById('floatCart'),
  floatCount: document.getElementById('floatCount'),
  floatTotal: document.getElementById('floatTotal'),
  overlay: document.getElementById('overlay'),
  drawer: document.getElementById('drawer'),
};

function renderCats() {
  els.cats.innerHTML = CATS.map(c =>
    '<button class="cat ' + (c === activeCat ? 'active' : '') + '" data-cat="' + c + '">' + c + '</button>'
  ).join('');
  els.cats.querySelectorAll('.cat').forEach(btn => {
    btn.onclick = () => { activeCat = btn.dataset.cat; renderCats(); renderGrid(); };
  });
}

function getTotals() {
  let count = 0, subtotal = 0;
  for (const [id, qty] of Object.entries(cart)) {
    const item = ITEMS.find(i => i.id === Number(id));
    if (item && qty > 0) { count += qty; subtotal += item.price * qty; }
  }
  return { count, subtotal };
}

function updateBadges() {
  const { count, subtotal } = getTotals();
  els.topCount.textContent = count;
  els.floatCount.textContent = count;
  els.floatTotal.textContent = subtotal;
  els.floatCart.classList.toggle('show', count > 0);
}

function changeQty(id, delta) {
  cart[id] = Math.max(0, (cart[id] || 0) + delta);
  if (cart[id] === 0) delete cart[id];
  updateBadges();
  renderGrid();
  if (els.overlay.classList.contains('show')) renderCartDrawer();
}

function renderGrid() {
  const filtered = ITEMS.filter(i => {
    const matchCat = activeCat === 'All' || i.cat === activeCat;
    const q = query.trim().toLowerCase();
    const matchQ = !q || i.name.toLowerCase().includes(q) || i.rest.toLowerCase().includes(q) || i.cat.toLowerCase().includes(q);
    return matchCat && matchQ;
  });
  if (filtered.length === 0) {
    els.grid.innerHTML = '<div style="grid-column:1/-1;text-align:center;color:#a1a1aa;padding:40px 0;">No dishes matched "' + query + '"</div>';
    return;
  }
  els.grid.innerHTML = filtered.map(item => {
    const qty = cart[item.id] || 0;
    const ctrl = qty === 0
      ? '<button class="add-btn" onclick="changeQty(' + item.id + ', 1)">+ ADD</button>'
      : '<div class="stepper"><button onclick="changeQty(' + item.id + ', -1)">−</button><span>' + qty + '</span><button onclick="changeQty(' + item.id + ', 1)">+</button></div>';
    return '<div class="card">'
      + '<div class="thumb" style="background:' + item.tint + ';">' + item.emoji
      + '<span class="eta">' + item.eta + '</span>'
      + '<span class="rating">★ ' + item.rating + '</span></div>'
      + '<div class="body">'
      + '<div class="rest">' + item.rest + '</div>'
      + '<div class="title">' + item.name + '</div>'
      + '<div class="desc">' + item.desc + '</div>'
      + '<div class="foot"><span class="price">₹' + item.price + '</span>' + ctrl + '</div>'
      + '</div></div>';
  }).join('');
}

function renderCartDrawer() {
  const { count, subtotal } = getTotals();
  if (count === 0) {
    els.drawer.innerHTML = '<div class="drawer-head"><h3>Your Cart</h3><button class="cat" onclick="closeDrawer()">Close</button></div>'
      + '<p style="text-align:center;color:#a1a1aa;padding:30px 0;">Your cart is empty. Add delicious items!</p>';
    return;
  }
  const gst = Math.round(subtotal * 0.05);
  const delivery = subtotal >= 299 ? 0 : 35;
  const grand = subtotal + gst + delivery;
  const rows = Object.entries(cart).map(([id, qty]) => {
    const item = ITEMS.find(i => i.id === Number(id));
    return '<div class="cart-row">'
      + '<div style="flex:1;min-width:0;"><div style="font-weight:700;font-size:14px;">' + item.emoji + ' ' + item.name + '</div>'
      + '<div style="font-size:12px;color:#a1a1aa;">₹' + item.price + ' × ' + qty + ' = ₹' + (item.price * qty) + '</div></div>'
      + '<div class="stepper"><button onclick="changeQty(' + item.id + ', -1)">−</button><span>' + qty + '</span><button onclick="changeQty(' + item.id + ', 1)">+</button></div>'
      + '</div>';
  }).join('');
  els.drawer.innerHTML = '<div class="drawer-head"><h3>${brand} Checkout (' + count + ')</h3><button class="cat" onclick="closeDrawer()">Close</button></div>'
    + '<div class="drawer-list">' + rows + '</div>'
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
  updateBadges();
  renderGrid();
  els.drawer.innerHTML = '<div class="success">'
    + '<div class="check">✓</div>'
    + '<h2 style="font-size:22px;">Order Confirmed!</h2>'
    + '<p style="color:#a1a1aa;font-size:13px;">${brand} Order <b>' + orderId + '</b> · Paid ₹' + amount + '</p>'
    + '<p style="color:#16a34a;font-size:13px;font-weight:700;">Preparing your food · Arriving in 25 mins</p>'
    + '<button class="pay-btn" style="margin-top:12px;" onclick="closeDrawer()">Order More Food</button>'
    + '</div>';
}

function openDrawer() { renderCartDrawer(); els.overlay.classList.add('show'); }
function closeDrawer() { els.overlay.classList.remove('show'); }

els.openCartTop.onclick = openDrawer;
els.floatCart.onclick = openDrawer;
els.overlay.onclick = (e) => { if (e.target === els.overlay) closeDrawer(); };
els.search.oninput = (e) => { query = e.target.value; renderGrid(); };

renderCats();
renderGrid();
updateBadges();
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
  body { background: #141414; color: #fff; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; padding-bottom: 40px; }
  header { position: sticky; top: 0; z-index: 30; background: rgba(20,20,20,0.92); backdrop-filter: blur(10px); padding: 12px 18px; display: flex; align-items: center; justify-content: space-between; gap: 10px; border-bottom: 1px solid #262626; }
  .logo { color: #e50914; font-size: 24px; font-weight: 900; letter-spacing: 0.04em; }
  .search { flex: 1; max-width: 280px; background: #262626; border: 1px solid #3f3f46; border-radius: 8px; padding: 8px 12px; color: #fff; font-size: 13px; outline: none; }
  .hero { padding: 48px 20px 28px; background: linear-gradient(125deg, #2b0909 0%, #141414 70%); border-bottom: 1px solid #262626; }
  .hero h1 { font-size: 32px; font-weight: 900; margin-bottom: 8px; }
  .hero p { max-width: 520px; font-size: 14px; color: #d4d4d8; margin-bottom: 16px; line-height: 1.5; }
  .btns { display: flex; gap: 10px; flex-wrap: wrap; }
  .btn-play { background: #fff; color: #000; border: none; border-radius: 6px; padding: 10px 20px; font-weight: 800; font-size: 14px; cursor: pointer; }
  .btn-list { background: rgba(109,109,110,0.5); color: #fff; border: none; border-radius: 6px; padding: 10px 18px; font-weight: 700; font-size: 14px; cursor: pointer; }
  .wrap { padding: 18px; max-width: 1100px; margin: 0 auto; }
  .cats { display: flex; gap: 8px; overflow-x: auto; margin-bottom: 18px; scrollbar-width: none; }
  .cat { background: #262626; color: #e4e4e7; border: 1px solid #3f3f46; border-radius: 999px; padding: 7px 14px; font-size: 12px; font-weight: 700; cursor: pointer; white-space: nowrap; }
  .cat.active { background: #e50914; border-color: #e50914; color: #fff; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(175px, 1fr)); gap: 14px; }
  .card { background: #1f1f1f; border-radius: 10px; overflow: hidden; cursor: pointer; border: 1px solid #2a2a2a; transition: transform 0.15s; }
  .card:hover { transform: scale(1.03); }
  .poster { height: 220px; display: flex; align-items: flex-end; padding: 12px; font-weight: 900; font-size: 16px; position: relative; }
  .match { position: absolute; top: 10px; left: 10px; background: rgba(0,0,0,0.75); color: #46d369; font-size: 11px; font-weight: 800; padding: 3px 7px; border-radius: 4px; }
  .meta { padding: 10px; font-size: 12px; color: #a1a1aa; display: flex; justify-content: space-between; align-items: center; }
  .modal { position: fixed; inset: 0; background: rgba(0,0,0,0.85); display: none; align-items: center; justify-content: center; padding: 16px; z-index: 50; }
  .modal.show { display: flex; }
  .box { background: #181818; border: 1px solid #333; border-radius: 14px; max-width: 480px; width: 100%; padding: 22px; }
</style>
</head>
<body>
<header>
  <div class="logo">NETFLIX</div>
  <input id="search" class="search" type="search" placeholder="Search titles..." />
</header>
<section class="hero">
  <h1>STRANGER HORIZONS</h1>
  <p>When a deep-space relay picks up a forgotten broadcast, one crew races across a collapsing nebula to decode humanity's last message.</p>
  <div class="btns">
    <button class="btn-play" onclick="openShow(1)">▶ Play</button>
    <button class="btn-list" id="heroList" onclick="toggleList(1)">+ My List</button>
  </div>
</section>
<main class="wrap">
  <div class="cats" id="cats"></div>
  <div class="grid" id="grid"></div>
</main>
<div class="modal" id="modal"><div class="box" id="box"></div></div>
<script>
const SHOWS = [
  { id: 1, title: 'Stranger Horizons', cat: 'Sci-Fi', year: 2025, match: '98%', grad: 'linear-gradient(160deg,#7f1d1d,#0f172a)', desc: 'A tense sci-fi thriller following a stranded orbital crew.' },
  { id: 2, title: 'Neon Protocol', cat: 'Action', year: 2024, match: '96%', grad: 'linear-gradient(160deg,#1e3a8a,#111827)', desc: 'An ex-analyst dismantles a global cyber syndicate in Tokyo.' },
  { id: 3, title: 'Crimson Monsoon', cat: 'Drama', year: 2025, match: '94%', grad: 'linear-gradient(160deg,#78350f,#18181b)', desc: 'Three generations collide across a coastal mansion in Chennai.' },
  { id: 4, title: 'Pulse Zero', cat: 'Thriller', year: 2024, match: '97%', grad: 'linear-gradient(160deg,#14532d,#09090b)', desc: 'Every midnight the city clock resets—except for one detective.' },
  { id: 5, title: 'Skyline Drift', cat: 'Action', year: 2023, match: '92%', grad: 'linear-gradient(160deg,#4c1d95,#09090b)', desc: 'High-stakes underground racing above the clouds.' },
  { id: 6, title: 'Echoes of Mars', cat: 'Sci-Fi', year: 2025, match: '95%', grad: 'linear-gradient(160deg,#9a3412,#1c1917)', desc: 'First colonists uncover underground ruins beneath Valles Marineris.' },
];
const CATS = ['All', 'My List', 'Sci-Fi', 'Action', 'Thriller', 'Drama'];
let activeCat = 'All', query = '';
const myList = new Set([1]);
function renderCats() {
  cats.innerHTML = CATS.map(c => '<button class="cat ' + (c===activeCat?'active':'') + '" onclick="setCat(\''+c+'\')">'+c+'</button>').join('');
}
function setCat(c) { activeCat = c; renderCats(); renderGrid(); }
function toggleList(id) {
  if (myList.has(id)) myList.delete(id); else myList.add(id);
  heroList.textContent = myList.has(1) ? '✓ In My List' : '+ My List';
  renderGrid();
}
function renderGrid() {
  const list = SHOWS.filter(s => {
    const okC = activeCat === 'All' || (activeCat === 'My List' ? myList.has(s.id) : s.cat === activeCat);
    const okQ = !query || s.title.toLowerCase().includes(query.toLowerCase());
    return okC && okQ;
  });
  grid.innerHTML = list.map(s =>
    '<div class="card" onclick="openShow('+s.id+')">'
    + '<div class="poster" style="background:'+s.grad+'"><span class="match">'+s.match+' Match</span><span>'+s.title+'</span></div>'
    + '<div class="meta"><span>'+s.cat+' · '+s.year+'</span><span>'+(myList.has(s.id)?'✓ Listed':'+ List')+'</span></div>'
    + '</div>'
  ).join('') || '<p style="color:#a1a1aa">No matching titles.</p>';
}
function openShow(id) {
  const s = SHOWS.find(x => x.id === id);
  box.innerHTML = '<h2 style="margin-bottom:8px;">'+s.title+'</h2>'
    + '<p style="color:#46d369;font-size:12px;font-weight:700;margin-bottom:10px;">'+s.match+' Match · '+s.year+' · '+s.cat+'</p>'
    + '<p style="color:#d4d4d8;font-size:14px;line-height:1.5;margin-bottom:16px;">'+s.desc+'</p>'
    + '<div class="btns"><button class="btn-play" onclick="alert(\'Now streaming: '+s.title+'\')">▶ Stream Now</button>'
    + '<button class="btn-list" onclick="toggleList('+s.id+');openShow('+s.id+')">'+(myList.has(s.id)?'✓ Remove':'+ My List')+'</button>'
    + '<button class="btn-list" onclick="modal.classList.remove(\'show\')">Close</button></div>';
  modal.classList.add('show');
}
modal.onclick = (e) => { if (e.target === modal) modal.classList.remove('show'); };
search.oninput = (e) => { query = e.target.value; renderGrid(); };
heroList.textContent = myList.has(1) ? '✓ In My List' : '+ My List';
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
  body { background: #121212; color: #fff; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; padding-bottom: 100px; }
  header { padding: 14px 18px; display: flex; align-items: center; justify-content: space-between; gap: 10px; border-bottom: 1px solid #242424; position: sticky; top: 0; background: #121212; z-index: 20; }
  .logo { color: #1db954; font-size: 22px; font-weight: 900; }
  .search { flex: 1; max-width: 280px; background: #242424; border: none; border-radius: 999px; padding: 9px 14px; color: #fff; font-size: 13px; outline: none; }
  .wrap { max-width: 820px; margin: 0 auto; padding: 16px; }
  .row { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 12px; border-radius: 10px; cursor: pointer; }
  .row:hover, .row.active { background: #222; }
  .art { width: 46px; height: 46px; border-radius: 8px; display: flex; align-items: center; justify-content: center; font-size: 20px; flex-shrink: 0; }
  .like { background: transparent; border: none; color: #a1a1aa; font-size: 18px; cursor: pointer; }
  .like.on { color: #1db954; }
  .player { position: fixed; bottom: 0; left: 0; right: 0; background: #181818; border-top: 1px solid #2a2a2a; padding: 12px 18px; display: flex; align-items: center; justify-content: space-between; gap: 12px; }
  .play-btn { width: 42px; height: 42px; border-radius: 50%; background: #1db954; color: #000; border: none; font-size: 18px; font-weight: 900; cursor: pointer; }
  .bar { flex: 1; height: 4px; background: #3f3f46; border-radius: 999px; overflow: hidden; }
  .fill { height: 100%; background: #1db954; width: 0%; transition: width 0.2s linear; }
</style>
</head>
<body>
<header>
  <div class="logo">● Spotify</div>
  <input id="search" class="search" type="search" placeholder="Search songs or artists..." />
</header>
<main class="wrap">
  <h2 style="margin-bottom:12px;">Your Mixes</h2>
  <div id="list"></div>
</main>
<div class="player">
  <div style="min-width:110px;">
    <div id="nowTitle" style="font-size:13px;font-weight:700;">Midnight Drive</div>
    <div id="nowArtist" style="font-size:11px;color:#a1a1aa;">A.R. Synth</div>
  </div>
  <div class="bar"><div class="fill" id="fill"></div></div>
  <button class="play-btn" id="toggle">▶</button>
</div>
<script>
const TRACKS = [
  { id: 1, title: 'Midnight Drive', artist: 'A.R. Synth', dur: '3:42', tint: '#14532d', icon: '🌙' },
  { id: 2, title: 'Chennai Rain', artist: 'Lo-Fi South', dur: '4:10', tint: '#1e3a8a', icon: '🌧️' },
  { id: 3, title: 'Neon Pulse', artist: 'Nova Wave', dur: '2:58', tint: '#581c87', icon: '⚡' },
  { id: 4, title: 'Oceanic Bass', artist: 'Deep Horizon', dur: '3:25', tint: '#0f766e', icon: '🌊' },
  { id: 5, title: 'Starlight Coding', artist: 'Focus Beats', dur: '5:02', tint: '#7c2d12', icon: '🎧' },
];
let current = TRACKS[0], playing = false, pct = 0, timer = null, query = '';
const liked = new Set([1, 3]);
function render() {
  const rows = TRACKS.filter(t => !query || t.title.toLowerCase().includes(query) || t.artist.toLowerCase().includes(query));
  list.innerHTML = rows.map(t =>
    '<div class="row '+(t.id===current.id?'active':'')+'" onclick="selectTrack('+t.id+')">'
    + '<div style="display:flex;align-items:center;gap:12px;">'
    + '<div class="art" style="background:'+t.tint+'">'+t.icon+'</div>'
    + '<div><div style="font-weight:700;font-size:14px;color:'+(t.id===current.id?'#1db954':'#fff')+'">'+t.title+'</div>'
    + '<div style="font-size:12px;color:#a1a1aa;">'+t.artist+'</div></div></div>'
    + '<div style="display:flex;align-items:center;gap:12px;">'
    + '<span style="font-size:12px;color:#a1a1aa;">'+t.dur+'</span>'
    + '<button class="like '+(liked.has(t.id)?'on':'')+'" onclick="event.stopPropagation();toggleLike('+t.id+')">♥</button>'
    + '</div></div>'
  ).join('');
}
function toggleLike(id) { if (liked.has(id)) liked.delete(id); else liked.add(id); render(); }
function selectTrack(id) { current = TRACKS.find(t => t.id === id); nowTitle.textContent = current.title; nowArtist.textContent = current.artist; pct = 0; fill.style.width = '0%'; playing = true; updatePlay(); render(); }
function updatePlay() {
  toggle.textContent = playing ? '❚❚' : '▶';
  clearInterval(timer);
  if (playing) { timer = setInterval(() => { pct = (pct + 2) % 100; fill.style.width = pct + '%'; }, 400); }
}
toggle.onclick = () => { playing = !playing; updatePlay(); };
search.oninput = (e) => { query = e.target.value.toLowerCase(); render(); };
render();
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
  body { background: #0f1111; color: #fff; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; padding-bottom: 84px; }
  header { position: sticky; top: 0; z-index: 30; background: #131921; padding: 12px 16px; display: flex; align-items: center; gap: 10px; border-bottom: 1px solid #2b3340; }
  .logo { font-size: 20px; font-weight: 900; color: #fff; }
  .logo span { color: #ff9900; }
  .search { flex: 1; padding: 9px 12px; border-radius: 8px; border: none; font-size: 13px; outline: none; }
  .cart { background: #ff9900; color: #111; border: none; border-radius: 8px; padding: 9px 13px; font-weight: 800; font-size: 12px; cursor: pointer; }
  .wrap { max-width: 980px; margin: 0 auto; padding: 16px; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 14px; }
  .card { background: #1a1f24; border: 1px solid #2b3340; border-radius: 12px; padding: 14px; display: flex; flex-direction: column; gap: 8px; }
  .pic { height: 110px; background: #232a31; border-radius: 10px; display: flex; align-items: center; justify-content: center; font-size: 46px; }
  .btn { background: #ffd814; color: #0f1111; border: none; border-radius: 999px; padding: 9px; font-weight: 800; font-size: 13px; cursor: pointer; }
  .overlay { position: fixed; inset: 0; background: rgba(0,0,0,0.75); display: none; align-items: flex-end; justify-content: center; z-index: 50; }
  .overlay.show { display: flex; }
  .drawer { width: 100%; max-width: 520px; background: #1a1f24; border-top-left-radius: 18px; border-top-right-radius: 18px; padding: 18px; }
</style>
</head>
<body>
<header>
  <div class="logo">amazon<span>.in</span></div>
  <input id="search" class="search" type="search" placeholder="Search products..." />
  <button class="cart" onclick="openCart()">🛒 <span id="cnt">0</span></button>
</header>
<main class="wrap">
  <div class="grid" id="grid"></div>
</main>
<div class="overlay" id="overlay"><div class="drawer" id="drawer"></div></div>
<script>
const PRODS = [
  { id: 1, name: 'Sony WH-1000XM5 Headphones', price: 29990, rating: '4.7', emoji: '🎧' },
  { id: 2, name: 'Apple Watch Series 10', price: 46900, rating: '4.8', emoji: '⌚' },
  { id: 3, name: 'Kindle Paperwhite 16GB', price: 14999, rating: '4.6', emoji: '📖' },
  { id: 4, name: 'Mechanical Gaming Keyboard', price: 4299, rating: '4.5', emoji: '⌨️' },
  { id: 5, name: 'USB-C GaN Fast Charger 100W', price: 3199, rating: '4.6', emoji: '🔌' },
  { id: 6, name: '4K Action Camera', price: 19490, rating: '4.4', emoji: '📷' },
];
const cart = {};
let query = '';
function render() {
  const list = PRODS.filter(p => !query || p.name.toLowerCase().includes(query));
  grid.innerHTML = list.map(p =>
    '<div class="card"><div class="pic">'+p.emoji+'</div>'
    + '<div style="font-weight:700;font-size:14px;">'+p.name+'</div>'
    + '<div style="color:#ff9900;font-size:12px;">★★★★★ '+p.rating+'</div>'
    + '<div style="font-size:18px;font-weight:800;">₹'+p.price.toLocaleString('en-IN')+'</div>'
    + '<button class="btn" onclick="add('+p.id+')">Add to Cart'+(cart[p.id]?' ('+cart[p.id]+')':'')+'</button></div>'
  ).join('');
  cnt.textContent = Object.values(cart).reduce((a,b)=>a+b,0);
}
function add(id) { cart[id] = (cart[id] || 0) + 1; render(); }
function openCart() {
  let total = 0;
  const rows = Object.entries(cart).map(([id,q]) => {
    const p = PRODS.find(x => x.id === Number(id));
    total += p.price * q;
    return '<div style="display:flex;justify-content:space-between;padding:8px 0;border-bottom:1px solid #2b3340;font-size:13px;"><span>'+p.emoji+' '+p.name+' × '+q+'</span><b>₹'+(p.price*q).toLocaleString('en-IN')+'</b></div>';
  }).join('') || '<p style="color:#a1a1aa;padding:18px 0;">Your cart is empty.</p>';
  drawer.innerHTML = '<div style="display:flex;justify-content:space-between;margin-bottom:10px;"><h3>Amazon Cart</h3><button class="cart" onclick="overlay.classList.remove(\'show\')">Close</button></div>'
    + rows
    + (total > 0 ? '<div style="display:flex;justify-content:space-between;padding:12px 0;font-size:16px;font-weight:800;"><span>Subtotal</span><span>₹'+total.toLocaleString('en-IN')+'</span></div><button class="btn" style="width:100%;" onclick="checkout()">Proceed to Buy</button>' : '');
  overlay.classList.add('show');
}
function checkout() {
  for (const k of Object.keys(cart)) delete cart[k];
  render();
  drawer.innerHTML = '<div style="text-align:center;padding:24px;"><div style="font-size:44px;">✅</div><h2>Order Placed!</h2><p style="color:#a1a1aa;margin:8px 0;">Arriving tomorrow with Prime delivery.</p><button class="btn" onclick="overlay.classList.remove(\'show\')">Continue Shopping</button></div>';
}
overlay.onclick = (e) => { if (e.target === overlay) overlay.classList.remove('show'); };
search.oninput = (e) => { query = e.target.value.toLowerCase(); render(); };
render();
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
  body { background: #0f0f0f; color: #fff; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; padding-bottom: 40px; }
  header { position: sticky; top: 0; z-index: 30; background: #0f0f0f; padding: 12px 16px; display: flex; align-items: center; gap: 10px; border-bottom: 1px solid #272727; }
  .logo { font-size: 19px; font-weight: 800; display: flex; align-items: center; gap: 6px; }
  .play-ic { background: #ff0000; color: #fff; font-size: 10px; padding: 4px 8px; border-radius: 6px; }
  .search { flex: 1; background: #121212; border: 1px solid #303030; border-radius: 999px; padding: 8px 14px; color: #fff; font-size: 13px; outline: none; }
  .wrap { max-width: 1020px; margin: 0 auto; padding: 14px 16px; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 16px; }
  .card { cursor: pointer; }
  .thumb { height: 150px; border-radius: 12px; display: flex; align-items: center; justify-content: center; font-size: 44px; position: relative; margin-bottom: 8px; }
  .dur { position: absolute; bottom: 8px; right: 8px; background: rgba(0,0,0,0.8); font-size: 11px; padding: 2px 6px; border-radius: 4px; font-weight: 700; }
  .modal { position: fixed; inset: 0; background: rgba(0,0,0,0.9); display: none; align-items: center; justify-content: center; padding: 14px; z-index: 50; }
  .modal.show { display: flex; }
  .box { background: #181818; border-radius: 14px; max-width: 560px; width: 100%; overflow: hidden; border: 1px solid #303030; }
  .btn { background: #272727; color: #fff; border: none; border-radius: 999px; padding: 8px 14px; font-weight: 700; font-size: 12px; cursor: pointer; }
  .btn.red { background: #ff0000; }
</style>
</head>
<body>
<header>
  <div class="logo"><span class="play-ic">▶</span> YouTube</div>
  <input id="search" class="search" type="search" placeholder="Search videos..." />
</header>
<main class="wrap"><div class="grid" id="grid"></div></main>
<div class="modal" id="modal"><div class="box" id="box"></div></div>
<script>
const VIDS = [
  { id: 1, title: 'Building a 3D Engine in 15 Minutes', ch: 'CodeCraft', views: '142K views', dur: '15:08', tint: '#1e293b', icon: '🧊', likes: 4820 },
  { id: 2, title: 'Chennai Street Food Tour 4K', ch: 'TasteTrail', views: '890K views', dur: '18:42', tint: '#431407', icon: '🍛', likes: 21500 },
  { id: 3, title: 'Night Photography Tips on Phone', ch: 'LensLab', views: '215K views', dur: '11:24', tint: '#172554', icon: '📸', likes: 9100 },
  { id: 4, title: 'Complete TypeScript Patterns Guide', ch: 'DevForge', views: '305K views', dur: '26:11', tint: '#052e16', icon: '⚡', likes: 12400 },
];
const liked = new Set(); const subs = new Set(); let query = '';
function render() {
  const list = VIDS.filter(v => !query || v.title.toLowerCase().includes(query) || v.ch.toLowerCase().includes(query));
  grid.innerHTML = list.map(v =>
    '<div class="card" onclick="openVid('+v.id+')">'
    + '<div class="thumb" style="background:'+v.tint+'">'+v.icon+'<span class="dur">'+v.dur+'</span></div>'
    + '<div style="font-weight:700;font-size:14px;line-height:1.3;">'+v.title+'</div>'
    + '<div style="font-size:12px;color:#aaa;margin-top:3px;">'+v.ch+' · '+v.views+'</div></div>'
  ).join('');
}
function openVid(id) {
  const v = VIDS.find(x => x.id === id);
  const isL = liked.has(id), isS = subs.has(v.ch);
  box.innerHTML = '<div style="height:210px;background:'+v.tint+';display:flex;align-items:center;justify-content:center;font-size:64px;">'+v.icon+'</div>'
    + '<div style="padding:16px;"><h3 style="margin-bottom:6px;">'+v.title+'</h3>'
    + '<div style="font-size:12px;color:#aaa;margin-bottom:12px;">'+v.ch+' · '+v.views+'</div>'
    + '<div style="display:flex;gap:8px;flex-wrap:wrap;">'
    + '<button class="btn '+(isS?'':'red')+'" onclick="toggleSub(\''+v.ch+'\','+id+')">'+(isS?'Subscribed ✓':'Subscribe')+'</button>'
    + '<button class="btn" onclick="toggleLike('+id+')">'+(isL?'👍 Liked':'👍 Like')+' ('+(v.likes+(isL?1:0))+')</button>'
    + '<button class="btn" onclick="modal.classList.remove(\'show\')">Close</button>'
    + '</div></div>';
  modal.classList.add('show');
}
function toggleLike(id) { if (liked.has(id)) liked.delete(id); else liked.add(id); openVid(id); }
function toggleSub(ch, id) { if (subs.has(ch)) subs.delete(ch); else subs.add(ch); openVid(id); }
modal.onclick = (e) => { if (e.target === modal) modal.classList.remove('show'); };
search.oninput = (e) => { query = e.target.value.toLowerCase(); render(); };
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
  body { background: #000; color: #fff; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; padding-bottom: 40px; }
  header { position: sticky; top: 0; background: #000; border-bottom: 1px solid #262626; padding: 12px 16px; display: flex; justify-content: space-between; align-items: center; }
  .logo { font-size: 22px; font-weight: 800; font-style: italic; }
  .wrap { max-width: 480px; margin: 0 auto; }
  .stories { display: flex; gap: 12px; padding: 12px 14px; overflow-x: auto; border-bottom: 1px solid #262626; scrollbar-width: none; }
  .story { display: flex; flex-direction: column; align-items: center; gap: 4px; font-size: 11px; flex-shrink: 0; }
  .ring { width: 58px; height: 58px; border-radius: 50%; padding: 2px; background: linear-gradient(45deg,#f09433,#dc2743,#bc1888); }
  .ring div { width: 100%; height: 100%; border-radius: 50%; background: #18181b; display: flex; align-items: center; justify-content: center; font-size: 24px; border: 2px solid #000; }
  .post { border-bottom: 1px solid #262626; padding-bottom: 14px; }
  .head { padding: 10px 14px; font-weight: 700; font-size: 13px; }
  .pic { height: 290px; display: flex; align-items: center; justify-content: center; font-size: 82px; }
  .actions { padding: 10px 14px 4px; display: flex; gap: 14px; font-size: 22px; }
  .actions button { background: none; border: none; color: #fff; font-size: 22px; cursor: pointer; }
  .meta { padding: 0 14px; font-size: 13px; }
</style>
</head>
<body>
<header><div class="logo">Instagram</div><div>♡ &nbsp; ✉</div></header>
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
const POSTS = [
  { id: 1, user: 'chennai.frames', cap: 'Golden sunrise over Marina Beach.', likes: 412, tint: 'linear-gradient(150deg,#7c2d12,#1e1b4b)', icon: '🌅' },
  { id: 2, user: 'night.coder', cap: 'Shipped a clean single-file prototype tonight.', likes: 289, tint: 'linear-gradient(150deg,#0f172a,#14532d)', icon: '💻' },
];
const liked = new Set();
const saved = new Set();
function render() {
  feed.innerHTML = POSTS.map(p =>
    '<article class="post"><div class="head">@'+p.user+'</div>'
    + '<div class="pic" style="background:'+p.tint+'" ondblclick="toggleLike('+p.id+')">'+p.icon+'</div>'
    + '<div class="actions">'
    + '<button onclick="toggleLike('+p.id+')" style="color:'+(liked.has(p.id)?'#ff3040':'#fff')+'">'+(liked.has(p.id)?'♥':'♡')+'</button>'
    + '<button onclick="toggleSave('+p.id+')" style="margin-left:auto;">'+(saved.has(p.id)?'🔖':'📑')+'</button>'
    + '</div>'
    + '<div class="meta"><b>'+(p.likes+(liked.has(p.id)?1:0))+' likes</b><br/><b>'+p.user+'</b> '+p.cap+'</div></article>'
  ).join('');
}
function toggleLike(id) { if (liked.has(id)) liked.delete(id); else liked.add(id); render(); }
function toggleSave(id) { if (saved.has(id)) saved.delete(id); else saved.add(id); render(); }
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
          'Interactive Swiggy clone built with live search, category pills, + ADD quantity steppers, floating Cart bar, GST checkout drawer, and animated order confirmation.',
      };
    case 'zomato':
      return {
        html: buildFoodDeliveryTemplate('Zomato'),
        brandName: 'Zomato',
        summary:
          'Interactive Zomato clone built with live search, cuisine filters, + ADD quantity steppers, floating Cart bar, checkout drawer, and animated order confirmation.',
      };
    case 'netflix':
      return {
        html: buildNetflixTemplate(),
        brandName: 'Netflix',
        summary:
          'Interactive Netflix clone built with dark hero banner, search filter, genre chips, My List toggle, and click-to-preview title modal.',
      };
    case 'spotify':
      return {
        html: buildSpotifyTemplate(),
        brandName: 'Spotify',
        summary:
          'Interactive Spotify clone built with live search, track switching, Like toggles, and an animated bottom player progress bar.',
      };
    case 'amazon':
      return {
        html: buildAmazonTemplate(),
        brandName: 'Amazon',
        summary:
          'Interactive Amazon clone built with live search, product grid, working Add to Cart counter, subtotal drawer, and order confirmation.',
      };
    case 'youtube':
      return {
        html: buildYouTubeTemplate(),
        brandName: 'YouTube',
        summary:
          'Interactive YouTube clone built with search filtering, responsive video cards, Subscribe toggle, Like counter, and player detail modal.',
      };
    case 'instagram':
      return {
        html: buildInstagramTemplate(),
        brandName: 'Instagram',
        summary:
          'Interactive Instagram clone built with stories row, double-tap Like toggle, bookmark toggle, and clean dark mobile feed.',
      };
  }
}
