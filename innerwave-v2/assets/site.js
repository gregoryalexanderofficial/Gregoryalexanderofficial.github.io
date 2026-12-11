var PRODUCTS = [
  { id:"core-tools", cat:"Massage apparatus & instruments", name:"INNERWAVE™ Massage Tools — Core Instruments", desc:"The core INNERWAVE instruments for functional rehabilitation: assess, locate, and treat involved structures with precise tool-assisted release — designed to spare the practitioner's hands.", tag:"Core line",
    icon:'<svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="17"/><circle cx="24" cy="24" r="10.5"/><path d="M24 24c3-1 5 1 4.5 3.5C28 30 25 31 23.5 29.5"/></svg>' },
  { id:"massage-heads", cat:"Physical therapy equipment & accessories", name:"INNERWAVE™ Massage Heads for Percussive Devices", desc:"Massage heads to be affixed to vibrating, oscillating, and percussive massage devices — bringing the INNERWAVE wave geometry to the device you already own.", tag:"Attachments",
    icon:'<svg viewBox="0 0 48 48"><path d="M10 30c5-9 23-9 28 0"/><path d="M15 36c4-6 14-6 18 0"/><circle cx="24" cy="15" r="5"/><path d="M24 20v4"/></svg>' },
  { id:"electric-attachments", cat:"Attachments for electric massage apparatus", name:"INNERWAVE™ Attachments for Electric Massage Apparatus", desc:"Attachments for electric massage apparatus, extending powered devices with INNERWAVE treatment surfaces for release and rehabilitation work.", tag:"Attachments",
    icon:'<svg viewBox="0 0 48 48"><rect x="19" y="6" width="10" height="14" rx="3"/><path d="M24 20v6M14 34c3-4 17-4 20 0M18 40c3-3 9-3 12 0"/></svg>' },
  { id:"pt-equipment", cat:"Physical therapy equipment & accessories", name:"INNERWAVE™ Physical Therapy Equipment & Accessories", desc:"Physical therapy equipment and accessories in the INNERWAVE line, for clinic and treatment-room use alongside the core tools and course methodology.", tag:"Clinic",
    icon:'<svg viewBox="0 0 48 48"><path d="M8 32h32M12 32V20l12-8 12 8v12"/><circle cx="24" cy="24" r="4"/></svg>' },
  { id:"seat-cushions", cat:"Orthopedic seat cushions", name:"INNERWAVE™ Orthopedic Seat Cushions", desc:"Orthopedic seat cushions under the INNERWAVE name — supportive seating aligned with the same attention to posture and load that runs through the treatment work.", tag:"Support",
    icon:'<svg viewBox="0 0 48 48"><path d="M8 28c0-5 7-8 16-8s16 3 16 8c0 4-6 6-16 6S8 32 8 28Z"/><path d="M14 37h20"/></svg>' },
  { id:"tmj-dental", cat:"TMJ & dental instruments", name:"INNERWAVE™ TMJ & Oral Soft-Tissue Instruments", desc:"Medical instruments for treating TMJ, and dental instruments for stretching soft tissue in the mouth — the specialist end of the INNERWAVE line.", tag:"Specialist",
    icon:'<svg viewBox="0 0 48 48"><circle cx="24" cy="20" r="10"/><path d="M18 38c2-3 10-3 12 0M24 30v3"/></svg>' }
];

var cart = {}; // id -> qty
// v2: persist across pages of the multi-page draft (this browser session only)
try { cart = JSON.parse(sessionStorage.getItem('innerwave-v2-cart') || '{}') || {}; } catch(e) { cart = {}; }
function saveCart(){ try { sessionStorage.setItem('innerwave-v2-cart', JSON.stringify(cart)); } catch(e) {} }

function productById(id){ for (var i=0;i<PRODUCTS.length;i++) if (PRODUCTS[i].id===id) return PRODUCTS[i]; return null; }
function cartTotalQty(){ var n=0; for (var k in cart) n+=cart[k]; return n; }

function renderProducts(){
  var grid = document.getElementById('productGrid');
  if (!grid) return; // product grid lives on The Tools page only
  grid.innerHTML = PRODUCTS.map(function(p){
    return '<article class="product">'
      + '<div class="p-visual"><span class="p-tag">'+p.tag+'</span>'+p.icon+'</div>'
      + '<div class="p-body"><div class="p-cat">'+p.cat+'</div><h3>'+p.name+'</h3><p>'+p.desc+'</p>'
      + '<div class="p-foot"><span class="price-note">Price pending<br>confirmation</span>'
      + '<button class="add-btn" type="button" data-add="'+p.id+'">Add to Cart</button></div>'
      + '</div></article>';
  }).join('');
  var btns = grid.querySelectorAll('[data-add]');
  for (var i=0;i<btns.length;i++){
    btns[i].addEventListener('click', function(){
      addToCart(this.getAttribute('data-add'), this);
    });
  }
}

function addToCart(id, btn){
  cart[id] = (cart[id]||0) + 1;
  renderCart();
  if (btn){ var old = btn.textContent; btn.textContent = 'Added ✓'; btn.classList.add('added');
    setTimeout(function(){ btn.textContent = old; btn.classList.remove('added'); }, 1400); }
  var p = productById(id);
  showToast('Added to cart — ' + p.name);
}

function renderCart(){
  saveCart();
  document.getElementById('cartCount').textContent = cartTotalQty();
  var box = document.getElementById('cartItems');
  var ids = Object.keys(cart);
  if (!ids.length){
    box.innerHTML = '<div class="cart-empty">Your cart is empty.<br>Add a product line from the shop and it will appear here, under the INNERWAVE™ mark.</div>';
  } else {
    box.innerHTML = ids.map(function(id){
      var p = productById(id);
      return '<div class="cart-item"><div class="ci-info"><strong>'+p.name+'</strong><span>'+p.cat+' · Price pending confirmation</span><br><button class="remove" type="button" data-remove="'+id+'">Remove</button></div>'
        + '<div class="qty"><button type="button" data-dec="'+id+'" aria-label="Decrease quantity">−</button><strong>'+cart[id]+'</strong><button type="button" data-inc="'+id+'" aria-label="Increase quantity">+</button></div></div>';
    }).join('');
  }
  // wire controls
  box.querySelectorAll('[data-inc]').forEach(function(b){ b.addEventListener('click', function(){ cart[b.getAttribute('data-inc')]++; renderCart(); }); });
  box.querySelectorAll('[data-dec]').forEach(function(b){ b.addEventListener('click', function(){ var id=b.getAttribute('data-dec'); cart[id]--; if (cart[id]<=0) delete cart[id]; renderCart(); }); });
  box.querySelectorAll('[data-remove]').forEach(function(b){ b.addEventListener('click', function(){ delete cart[b.getAttribute('data-remove')]; renderCart(); }); });
  // enquiry mailto with cart contents
  var lines = ids.map(function(id){ var p=productById(id); return '- ' + p.name + ' (' + p.cat + ') x ' + cart[id]; });
  var body = lines.length ? ('Hello INNERWAVE team,\n\nI would like to enquire about ordering:\n\n' + lines.join('\n') + '\n\nPlease confirm price and availability.\n\nThank you.') : 'Hello INNERWAVE team,\n\nI would like to enquire about INNERWAVE products.\n';
  document.getElementById('enquireBtn').href = 'mailto:Innerwave.health@pm.me?subject=' + encodeURIComponent('INNERWAVE order enquiry') + '&body=' + encodeURIComponent(body);
}

var drawer = document.getElementById('drawer'), overlay = document.getElementById('overlay');
function openCart(){ drawer.classList.add('open'); overlay.classList.add('open'); }
function closeCart(){ drawer.classList.remove('open'); overlay.classList.remove('open'); }
document.getElementById('cartOpen').addEventListener('click', openCart);
document.getElementById('cartClose').addEventListener('click', closeCart);
overlay.addEventListener('click', closeCart);
document.addEventListener('keydown', function(e){ if (e.key === 'Escape') closeCart(); });

var toastTimer;
function showToast(msg){
  var t = document.getElementById('toast');
  t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function(){ t.classList.remove('show'); }, 2600);
}

renderProducts();
renderCart();

// ===== v2: in-context either/or elements (Greg's A4 ruling, Dec 10, 2026) =====
// Learn page fork: scrolls to and highlights the part of the page that fits.
document.querySelectorAll('[data-goto]').forEach(function(b){
  b.addEventListener('click', function(){
    var group = b.closest('.fork');
    if (group) group.querySelectorAll('button').forEach(function(x){ x.classList.remove('on'); });
    b.classList.add('on');
    var t = document.getElementById(b.getAttribute('data-goto'));
    if (t){ t.scrollIntoView({behavior:'smooth', block:'start'}); t.classList.remove('flash'); void t.offsetWidth; t.classList.add('flash'); }
  });
});
// Tools page fork: plain-English / technical emphasis for the system blurbs.
document.querySelectorAll('[data-view-btn]').forEach(function(b){
  b.addEventListener('click', function(){
    var group = b.closest('.fork');
    if (group) group.querySelectorAll('button').forEach(function(x){ x.classList.remove('on'); });
    b.classList.add('on');
    var v = document.getElementById('systemView');
    if (v) v.setAttribute('data-view', b.getAttribute('data-view-btn'));
  });
});
