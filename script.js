const KEY = 'aliSonsBilling';
// Payment details printed on invoices. Leave empty to hide the box.
// Example: ['Bank: your bank name', 'Account title: your name', 'Account no: your number']
const PAYMENT_INFO = [];
const $ = id => document.getElementById(id);

// ---------- Data ----------
let data = { products: [], invoices: [], seq: 0 };
let cart = [];
let locked = false; // true if saved data is damaged, so we never overwrite it

function load() {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved) data = JSON.parse(saved);
  } catch (e) {
    locked = true;
    alert('Saved records could not be read. Nothing will be overwritten.');
  }
}

// Saves a new copy of the data. Returns false if saving failed.
function commit(changes) {
  if (locked) return say('Saving is off because saved records are damaged.'), false;
  const next = { ...data, ...changes };
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch (e) {
    return say('Could not save. Browser storage may be full or blocked.'), false;
  }
  data = next;
  return true;
}

// ---------- Helpers ----------
// Money is calculated in paisa (whole numbers) to avoid decimal errors
const paisa = rupees => Math.round(Number(rupees) * 100);
const pkr = p => 'PKR ' + (p / 100).toLocaleString('en-PK', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const amount = item => Math.round(item.qty * item.rate);
const sum = items => items.reduce((total, item) => total + amount(item), 0);
const safe = text => String(text).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const validQty = (q, unit) => q > 0 && Number.isFinite(q) && (unit !== 'piece' || Number.isInteger(q));
const validPrice = v => v !== '' && Number(v) >= 0 && Number.isFinite(Number(v));
const row = cells => `<tr>${cells}</tr>`;
const empty = text => row(`<td colspan="5">${text}</td>`);
const button = (action, id, label, style = '') => `<button class="${style}" data-action="${action}" data-id="${safe(id)}">${label}</button>`;
const unitName = u => ({ bag: 'Bag', kg: 'KG', piece: 'Piece', carton: 'Carton' })[u] || u;
// "25 KG Bag". Older products have no size, so only the unit is shown.
const unitInfo = p => p.size ? `${p.size} ${p.measure} ${unitName(p.unit)}` : unitName(p.unit);
const label = p => `${p.name} – ${unitInfo(p)}` + (p.category ? ` (${p.category})` : '');
// Invoice lines saved before this update keep their original description
const describe = item => item.size ? `${item.name} – ${unitInfo(item)}` : item.name;
const updatePriceLabel = () => $('priceLabel').textContent = `Price per ${unitName($('pUnit').value)} (PKR) *`;

let timer;
function say(text) {
  $('message').textContent = text;
  clearTimeout(timer);
  timer = setTimeout(() => $('message').textContent = '', 4000);
}

function show(view) {
  document.querySelectorAll('section').forEach(s => s.classList.toggle('active', s.id === view));
  document.querySelectorAll('nav button').forEach(b => b.classList.toggle('active', b.dataset.view === view));
}

// ---------- Screens ----------
function renderProducts() {
  const q = $('pSearch').value.toLowerCase();
  const list = data.products.filter(p => (p.name + ' ' + p.category).toLowerCase().includes(q));
  $('productRows').innerHTML = list.map(p => row(`<td>${safe(p.name)}</td><td>${safe(p.category)}</td><td>${safe(unitInfo(p))}</td>
    <td class="num">${pkr(p.price)} / ${safe(unitName(p.unit))}</td><td>${button('editProduct', p.id, 'Edit')} ${button('deleteProduct', p.id, 'Delete', 'danger')}</td>`)).join('') || empty('No products found. Add one above.');
  $('productList').innerHTML = data.products.map(p => `<option value="${safe(label(p))}"></option>`).join('');
}

function totals() {
  const subtotal = sum(cart);
  const discount = paisa($('discount').value);
  const charges = paisa($('charges').value);
  return { subtotal, discount, charges, total: subtotal + charges - discount };
}

function renderCart() {
  $('cartRows').innerHTML = cart.map((item, i) => row(`<td>${safe(describe(item))}</td>
    <td><input type="number" step="any" data-field="qty" data-id="${i}" value="${item.qty}" aria-label="Quantity"> ${safe(unitName(item.unit))}</td>
    <td><input type="number" step="0.01" data-field="rate" data-id="${i}" value="${item.rate / 100}" aria-label="Rate"></td>
    <td class="num">${pkr(amount(item))}</td><td>${button('removeItem', i, 'Remove', 'danger')}</td>`)).join('') || empty('No items yet.');
  $('total').textContent = pkr(totals().total);
}

function renderHistory() {
  const q = $('hSearch').value.toLowerCase();
  const list = data.invoices.filter(v => (v.number + ' ' + v.customer).toLowerCase().includes(q));
  $('historyRows').innerHTML = list.map(v => row(`<td>${safe(v.number)}</td><td>${safe(v.date)}</td><td>${safe(v.customer)}</td>
    <td class="num">${pkr(v.total)}</td><td>${button('openInvoice', v.number, 'Open')} ${button('deleteInvoice', v.number, 'Delete', 'danger')}</td>`)).join('') || empty('No invoices found.');
}

function openInvoice(v) {
  const line = (name, value) => `<p><span>${name}</span><span>${pkr(value)}</span></p>`;
  const payment = PAYMENT_INFO.length
    ? `<div class="payment"><h3>Payment details</h3>${PAYMENT_INFO.map(text => `<p>${safe(text)}</p>`).join('')}</div>` : '';
  $('sheet').innerHTML = `
    <header>
      <svg viewBox="0 0 800 180" preserveAspectRatio="none" aria-hidden="true">
        <path fill="#c49a2c" d="M250 0H800V164C650 126 540 186 420 154C320 126 330 45 250 0Z"/>
        <path fill="#053416" d="M268 0H800V150C650 112 540 172 430 142C338 116 348 40 268 0Z"/>
      </svg>
      <img class="logo" src="images/logo.png" alt="Ali &amp; Sons Distributors">
      <div class="business"><h2>Ali &amp; Sons Distributors</h2><p>Lahore</p><p>Contact: 0336 7435566</p></div>
    </header>

    <div class="content">
      <img class="watermark" src="images/logo.png" alt="">
      <div class="details">
        <div><h3>Invoice to</h3><p class="customer">${safe(v.customer)}</p><p>Contact: ${safe(v.phone || '-')}</p></div>
        <div class="meta"><h1>INVOICE</h1><p><b>Invoice no:</b> ${safe(v.number)}</p><p><b>Date:</b> ${safe(v.date)}</p></div>
      </div>
      <table>
        <thead><tr><th>#</th><th>Description</th><th>Quantity</th><th class="num">Rate</th><th class="num">Amount</th></tr></thead>
        <tbody>${v.items.map((item, i) => row(`<td>${i + 1}</td><td>${safe(describe(item))}</td><td>${item.qty} ${safe(unitName(item.unit))}</td>
          <td class="num">${pkr(item.rate)}</td><td class="num">${pkr(amount(item))}</td>`)).join('')}</tbody>
      </table>
      <div class="summary">
        ${payment}
        <div class="totals">${line('Subtotal', v.subtotal)}${line('Discount', v.discount)}${line('Additional charges', v.charges)}<div class="final">${line('Final payable', v.total)}</div></div>
      </div>
    </div>

    <div class="sign"><span>Customer signature</span><span>Authorised signature</span></div>
    <footer><b>Thank you for your business.</b><span>Ali &amp; Sons Distributors, Lahore | 0336 7435566</span></footer>`;
  show('invoice');
}

// ---------- Actions ----------
const actions = {
  editProduct(id) {
    const p = data.products.find(x => x.id === id);
    $('pId').value = p.id; $('pName').value = p.name; $('pCat').value = p.category;
    $('pUnit').value = p.unit; $('pPrice').value = p.price / 100;
    $('pSize').value = p.size || ''; $('pMeasure').value = p.measure || 'KG';
    updatePriceLabel();
    $('pName').focus();
  },
  deleteProduct(id) {
    if (confirm('Delete this product?') && commit({ products: data.products.filter(p => p.id !== id) })) renderProducts();
  },
  removeItem(i) {
    if (confirm('Remove this item?')) { cart.splice(Number(i), 1); renderCart(); }
  },
  openInvoice: number => openInvoice(data.invoices.find(v => v.number === number)),
  deleteInvoice(number) {
    if (confirm('Permanently delete invoice ' + number + '?') && commit({ invoices: data.invoices.filter(v => v.number !== number) })) renderHistory();
  }
};

document.addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.view) show(b.dataset.view);
  if (b.dataset.action) actions[b.dataset.action](b.dataset.id);
});

$('productForm').onsubmit = e => {
  e.preventDefault();
  const name = $('pName').value.trim();
  if (!name || !validPrice($('pPrice').value)) return say('Enter a product name and a price of 0 or more.');
  const unit = $('pUnit').value;
  const size = Number($('pSize').value);
  // Size is required for bags and cartons, optional for loose KG and pieces
  if (size < 0 || !Number.isFinite(size) || (!size && (unit === 'bag' || unit === 'carton'))) return say('Enter a unit size greater than 0.');
  const id = $('pId').value || String(Date.now());
  const product = { id, name, category: $('pCat').value.trim(), unit, size: size || null, measure: size ? $('pMeasure').value : null, price: paisa($('pPrice').value) };
  const others = data.products.filter(p => p.id !== id);
  if (others.some(p => label(p).toLowerCase() === label(product).toLowerCase())) return say('This product already exists.');
  if (!commit({ products: [...others, product] })) return;
  e.target.reset(); renderProducts(); say('Product saved.');
};
$('productForm').onreset = () => { $('pId').value = ''; setTimeout(updatePriceLabel); };
$('pUnit').onchange = updatePriceLabel;

const picked = () => data.products.find(p => label(p) === $('pick').value);
$('pick').oninput = () => { if (picked()) $('rate').value = picked().price / 100; };

$('itemForm').onsubmit = e => {
  e.preventDefault();
  const p = picked();
  const qty = Number($('qty').value);
  if (!p) return say('Choose a product from the list.');
  if (!validQty(qty, p.unit)) return say('Enter a valid quantity (whole number for pieces).');
  if (!validPrice($('rate').value)) return say('Enter a unit price of 0 or more.');
  cart.push({ name: p.name, unit: p.unit, size: p.size, measure: p.measure, qty, rate: paisa($('rate').value) });
  e.target.reset(); renderCart(); $('pick').focus();
};

// Editing quantity or rate inside the items table
$('cartRows').onchange = e => {
  const { field, id } = e.target.dataset;
  const item = cart[id];
  const value = e.target.value;
  if (field === 'qty' && validQty(Number(value), item.unit)) item.qty = Number(value);
  else if (field === 'rate' && validPrice(value)) item.rate = paisa(value);
  else say('Invalid value. The old value was kept.');
  renderCart();
};

$('discount').oninput = $('charges').oninput = () => $('total').textContent = pkr(totals().total);

$('save').onclick = () => {
  const customer = $('custName').value.trim();
  const t = totals();
  if (!customer) return say('Enter the customer name.');
  if (!cart.length) return say('Add at least one item.');
  if (!validPrice($('discount').value) || !validPrice($('charges').value)) return say('Discount and charges must be 0 or more.');
  if (t.total < 0) return say('Discount is larger than the bill.');
  const now = new Date();
  const seq = data.seq + 1;
  const day = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map(n => String(n).padStart(2, '0')).join('');
  const invoice = { number: `AS-${day}-${String(seq).padStart(4, '0')}`, date: now.toLocaleDateString('en-GB'),
    customer, phone: $('custPhone').value.trim(), items: cart, ...t };
  if (!commit({ invoices: [invoice, ...data.invoices], seq })) return;
  cart = [];
  ['custName', 'custPhone', 'pick', 'qty', 'rate'].forEach(id => $(id).value = '');
  $('discount').value = $('charges').value = 0;
  renderCart(); renderHistory(); openInvoice(invoice);
};

$('print').onclick = () => window.print();
$('pSearch').oninput = renderProducts;
$('hSearch').oninput = renderHistory;

// ---------- Backup and restore ----------
$('export').onclick = () => {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  link.download = `ali-sons-backup-${new Date().toISOString().slice(0, 10)}.json`;
  link.click();
};

$('import').onchange = async e => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    const backup = JSON.parse(await file.text());
    const ok = Array.isArray(backup.products) && Array.isArray(backup.invoices) && Number.isInteger(backup.seq)
      && backup.invoices.every(v => Array.isArray(v.items));
    if (!ok) throw new Error('wrong format');
    if (confirm('Replace all current records with this backup?')) {
      locked = false;
      // Keep the higher counter so invoice numbers are never reused
      if (commit({ ...backup, seq: Math.max(backup.seq, data.seq) })) { renderProducts(); renderHistory(); say('Backup restored.'); }
    }
  } catch (err) {
    say('This is not a valid backup file.');
  }
  e.target.value = '';
};

// Stay up to date if the app is open in two tabs
window.addEventListener('storage', () => { load(); renderProducts(); renderHistory(); });

load(); renderProducts(); renderCart(); renderHistory(); show('billing');
