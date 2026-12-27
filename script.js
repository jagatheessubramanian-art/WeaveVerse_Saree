// ===== WEAVEVERSE — Comprehensive 3D Luxury WebGL & Shared E-Commerce Engine =====
import {
  auth,
  db,
  googleProvider,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signOut,
  onAuthStateChanged,
  updateProfile,
  syncUserProfile,
  collection,
  addDoc,
  serverTimestamp
} from './firebase.js';

document.addEventListener('DOMContentLoaded', () => {

  /* ==================== 1. PRELOADER HIDE & PROGRESS COUNTER ==================== */
  const loader = document.getElementById('weave-loader');
  const loaderPercent = document.getElementById('loader-percentage');
  const loaderBar = document.querySelector('.loader-bar');

  function id(str) { return document.getElementById(str); }

  /* ==================== SECURITY HELPERS (XSS & CLIENT HASHING) ==================== */
  function escapeHTML(val) {
    return String(val ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function safeImgUrl(url) {
    const raw = String(url ?? '').trim();
    if (/^(images\/|https?:\/\/|data:image\/)/i.test(raw)) return escapeHTML(raw);
    return 'images/maroon_main.jpg';
  }

  // NOTE: Client-side SHA-256 avoids storing plaintext passwords in localStorage
  // for this static demo. Real production auth MUST run on a backend with Argon2/bcrypt.
  async function hashPassword(plain) {
    const data = new TextEncoder().encode('weaveverse_v1:' + String(plain));
    const buf = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
  }

  function sanitizeSessionUser(user) {
    if (!user) return null;
    const { id: uid, name, email, role, orders } = user;
    return { id: uid, name, email, role, orders: orders || 0 };
  }

  // Mandatory authentication gate: protected pages stay behind loader until signed in
  const isLoginPage = /(^|\/)login\.html(\?|#|$)/i.test(window.location.pathname) || document.body.classList.contains('login-body');
  let authAllowed = isLoginPage;
  let deferLoginRedirect = false;
  let loaderDone = false;
  function tryHideLoader() {
    if (loader && loaderDone && authAllowed) {
      loader.style.pointerEvents = 'none';
      loader.classList.add('fade-out');
    }
  }

  if (loaderPercent) {
    let progress = 0;
    const interval = setInterval(() => {
      progress += 22;
      if (progress >= 100) {
        progress = 100;
        clearInterval(interval);
        loaderDone = true;
        tryHideLoader();
      }
      loaderPercent.textContent = `Loading ${progress}%`;
      if (loaderBar) {
        loaderBar.style.setProperty('--progress', `${progress}%`);
      }
    }, 35);
  } else if (loader) {
    setTimeout(() => {
      loaderDone = true;
      tryHideLoader();
    }, 150);
  }

  /* ==================== 2. MASTER CATALOG & LOCALSTORAGE PERSISTENCE ==================== */
  const defaultCatalog = [
    {
      id: 'maroon_temple',
      title: 'Maroon Temple Silk',
      price: 18500,
      oldPrice: 24000,
      region: 'Kanchipuram, Tamil Nadu',
      category: 'kanjivaram',
      occasion: 'bridal',
      img: 'images/maroon_main.jpg',
      desc: 'A pure mulberry-silk Kanjivaram in deep maroon, joined at the border in the traditional three-shuttle Korvai technique so the gold temple border can outlive the fabric itself. Handwoven over 14 days by the Narayanan family workshop.',
      fabricCare: '100% mulberry silk, 320 GSM. Zari border: silver thread dipped in gold. Dry clean only; store wrapped in muslin.',
      hexColor: '#6E1423',
      swatches: [
        { name: 'Deep Maroon', hex: '#6E1423', img: 'images/maroon_main.jpg' },
        { name: 'Gold Zari Ochre', hex: '#C08A2E', img: 'images/gold_zari.jpg' },
        { name: 'Emerald Green Handloom', hex: '#0F3D2E', img: 'images/emerald_green.jpg' },
        { name: 'Midnight Royal Blue', hex: '#1B2A4A', img: 'images/royal_blue.jpg' }
      ]
    },
    {
      id: 'gold_zari_banarasi',
      title: 'Gold Zari Banarasi',
      price: 32000,
      oldPrice: 38000,
      region: 'Varanasi, Uttar Pradesh',
      category: 'banarasi',
      occasion: 'festive',
      img: 'images/gold_zari.jpg',
      desc: 'Real silver-gold Kadwa brocade featuring delicate floral jaal motifs and intricate silk warp hand-embroidery woven over 28 days in Madanpura, Varanasi.',
      fabricCare: '100% mulberry silk with 24k gold zari plating. Dry clean only.',
      hexColor: '#C08A2E',
      swatches: [
        { name: 'Gold Zari Ochre', hex: '#C08A2E', img: 'images/gold_zari.jpg' },
        { name: 'Crimson Festive Brocade', hex: '#8A2233', img: 'images/banarasi_festive.jpg' }
      ]
    },
    {
      id: 'ivory_cotton_silk',
      title: 'Ivory Cotton Silk',
      price: 6200,
      oldPrice: 8500,
      region: 'Chanderi, Madhya Pradesh',
      category: 'chanderi',
      occasion: 'day',
      img: 'images/chanderi_everyday.jpg',
      desc: 'Handspun translucent cotton silk woven with gold coin booti motifs that float weightlessly across the sheer body fabric.',
      fabricCare: 'Fine cotton-silk blend, 120 GSM. Mild hand wash or dry clean.',
      hexColor: '#F5F5DC',
      swatches: [
        { name: 'Ivory Cream', hex: '#F5F5DC', img: 'images/chanderi_everyday.jpg' }
      ]
    },
    {
      id: 'emerald_organza',
      title: 'Emerald Organza',
      price: 11800,
      oldPrice: 15000,
      region: 'Mysore, Karnataka',
      category: 'organza',
      occasion: 'evening',
      img: 'images/emerald_green.jpg',
      desc: 'High fashion lightweight organza featuring a rich jewel-tone green body paired with a soft gold zari border.',
      fabricCare: 'Pure organza silk. Dry clean only; store flat wrapped in tissue.',
      hexColor: '#0F3D2E',
      swatches: [
        { name: 'Emerald Green', hex: '#0F3D2E', img: 'images/emerald_green.jpg' }
      ]
    },
    {
      id: 'scarlet_crimson',
      title: 'Scarlet Crimson Silk',
      price: 24500,
      oldPrice: 29000,
      region: 'Kanchipuram, Tamil Nadu',
      category: 'kanjivaram',
      occasion: 'bridal',
      img: 'images/scarlet_red.jpg',
      desc: 'Vibrant crimson mulberry silk saree crafted with heavy double-sided gold zari pallu for wedding vows.',
      fabricCare: '100% heavy silk, 340 GSM. Dry clean only.',
      hexColor: '#8A2233',
      swatches: [
        { name: 'Scarlet Crimson', hex: '#8A2233', img: 'images/scarlet_red.jpg' }
      ]
    },
    {
      id: 'royal_blue_silk',
      title: 'Midnight Royal Blue',
      price: 19900,
      oldPrice: 25000,
      region: 'Kanchipuram, Tamil Nadu',
      category: 'kanjivaram',
      occasion: 'evening',
      img: 'images/royal_blue.jpg',
      desc: 'Luminous deep blue silk drape designed with fine zari borders that reflect evening lights.',
      fabricCare: '100% pure silk. Dry clean only.',
      hexColor: '#1B2A4A',
      swatches: [
        { name: 'Midnight Royal Blue', hex: '#1B2A4A', img: 'images/royal_blue.jpg' }
      ]
    },
    {
      id: 'peacock_blue_patola',
      title: 'Peacock Blue Double Ikat',
      price: 42000,
      oldPrice: 48000,
      region: 'Patan, Gujarat',
      category: 'patola',
      occasion: 'bridal',
      img: 'images/peacock_blue.jpg',
      desc: '6-month hand-tied double ikat silk Patola woven by the Salvi master lineage.',
      fabricCare: 'Pure Mulberry Double Ikat Silk. Dry clean only.',
      hexColor: '#1A4B5E',
      swatches: [
        { name: 'Peacock Blue', hex: '#1A4B5E', img: 'images/peacock_blue.jpg' }
      ]
    },
    {
      id: 'black_gold_brocade',
      title: 'Onyx Black Gold Brocade',
      price: 29500,
      oldPrice: 35000,
      region: 'Varanasi, Uttar Pradesh',
      category: 'banarasi',
      occasion: 'evening',
      img: 'images/black_gold.jpg',
      desc: 'Midnight black silk interwoven with solid silver-gold zari pallu for evening celebrations.',
      fabricCare: '100% silk brocade. Dry clean only.',
      hexColor: '#1F1517',
      swatches: [
        { name: 'Onyx Black', hex: '#1F1517', img: 'images/black_gold.jpg' }
      ]
    }
  ];

  function getStorageItem(key, defaultValue) {
    try {
      const data = localStorage.getItem(key);
      return data ? JSON.parse(data) : defaultValue;
    } catch(e) {
      return defaultValue;
    }
  }

  function setStorageItem(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch(e) {
      console.warn('LocalStorage save failed:', e);
    }
  }

  const defaultUsers = [
    { id: 'usr_admin', name: 'Admin Account', email: 'admin@weaveverse.com', passwordHash: 'd505cbb6f689249de495b7da298249c9df8bd3bc511fe9d433b84117c1934c87', role: 'admin', orders: 12 },
    { id: 'usr_user', name: 'Standard User', email: 'user@weaveverse.com', passwordHash: '1ee404bc6899c7dc3564b483e139e54d721ba22c9f4de40b10ee04b1d2e1abbf', role: 'user', orders: 2 },
    { id: 'usr_ananya', name: 'Ananya R.', email: 'ananya@gmail.com', passwordHash: '5eeecc16bc0eb945bb45e0fe78048903bb2d0351281a4ab2c0cfb0cc8864632a', role: 'user', orders: 4 },
    { id: 'usr_meera', name: 'Meera K.', email: 'meera@gmail.com', passwordHash: '5eeecc16bc0eb945bb45e0fe78048903bb2d0351281a4ab2c0cfb0cc8864632a', role: 'user', orders: 6 }
  ];

  let masterCatalog = getStorageItem('WEAVEVERSE_CATALOG', defaultCatalog);
  let cartState = getStorageItem('WEAVEVERSE_CART', [
    { id: 1, title: 'Maroon Temple Silk', price: 18500, img: 'images/maroon_main.jpg', qty: 1 },
    { id: 2, title: 'Gold Zari Banarasi', price: 32000, img: 'images/gold_zari.jpg', qty: 1 }
  ]);
  let wishlistState = getStorageItem('WEAVEVERSE_WISHLIST', [
    { id: 101, title: 'Emerald Organza Saree', price: 11800, img: 'images/emerald_green.jpg' },
    { id: 102, title: 'Ivory Cotton Silk', price: 6200, img: 'images/chanderi_everyday.jpg' }
  ]);
  let usersList = getStorageItem('WEAVEVERSE_USERS', defaultUsers);
  let currentUser = getStorageItem('WEAVEVERSE_CURRENT_USER', null);

  function saveCart() { setStorageItem('WEAVEVERSE_CART', cartState); }
  function saveWishlist() { setStorageItem('WEAVEVERSE_WISHLIST', wishlistState); }
  function saveCatalog() { setStorageItem('WEAVEVERSE_CATALOG', masterCatalog); }
  function saveUsers() { setStorageItem('WEAVEVERSE_USERS', usersList); }
  function saveCurrentUser() { setStorageItem('WEAVEVERSE_CURRENT_USER', sanitizeSessionUser(currentUser)); }

  const cartDrawerOverlay = document.getElementById('cart-drawer-overlay');
  const openCartBtn = document.getElementById('open-cart-btn');
  const closeCartBtn = document.getElementById('close-cart-btn');
  const cartBadge = id('cart-badge');
  const cartContainer = document.getElementById('cart-items-container');
  const cartSubtotalVal = document.getElementById('cart-subtotal-val');
  const cartCheckoutBtn = document.getElementById('cart-checkout-btn');

  function updateCartBadge() {
    const totalQty = cartState.reduce((sum, item) => sum + item.qty, 0);
    if (cartBadge) cartBadge.textContent = totalQty;
  }

  function renderCart() {
    saveCart();
    if (!cartContainer) return;
    cartContainer.innerHTML = '';

    if (cartState.length === 0) {
      cartContainer.innerHTML = '<div style="text-align:center; padding:40px; color:var(--brown-soft)">Your shopping bag is empty.</div>';
      if (cartSubtotalVal) cartSubtotalVal.textContent = '₹0';
      updateCartBadge();
      return;
    }

    let subtotal = 0;
    cartState.forEach((item, index) => {
      subtotal += item.price * item.qty;
      const itemEl = document.createElement('div');
      itemEl.className = 'cart-item';
      itemEl.innerHTML = `
        <img src="${safeImgUrl(item.img)}" alt="${escapeHTML(item.title)}">
        <div class="cart-item-info">
          <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">
            <div class="cart-item-title">${escapeHTML(item.title)}</div>
            <button class="cart-item-remove" data-cart-action="remove" data-index="${index}" title="Remove item" aria-label="Remove item">✕ Remove</button>
          </div>
          <div class="cart-item-price">₹${Number(item.price || 0).toLocaleString('en-IN')}</div>
          <div class="cart-item-qty">
            <button class="qty-btn" data-cart-action="dec" data-index="${index}">-</button>
            <span>${Number(item.qty || 1)}</span>
            <button class="qty-btn" data-cart-action="inc" data-index="${index}">+</button>
          </div>
        </div>
      `;
      cartContainer.appendChild(itemEl);
    });

    if (cartSubtotalVal) cartSubtotalVal.textContent = `₹${subtotal.toLocaleString('en-IN')}`;
    updateCartBadge();
  }

  function addToCart(title, priceStr, img, qtyToAdd = 1) {
    const numericPrice = typeof priceStr === 'number' ? priceStr : (parseInt(String(priceStr).replace(/[^0-9]/g, '')) || 18500);
    const existing = cartState.find(item => item.title === title);
    if (existing) {
      existing.qty += qtyToAdd;
    } else {
      cartState.push({
        id: Date.now(),
        title: title,
        price: numericPrice,
        img: img || 'images/maroon_main.jpg',
        qty: qtyToAdd
      });
    }
    renderCart();
    showToast(`Added "${title}" to your bag`);
    burstConfetti();
  }

  if (openCartBtn && cartDrawerOverlay) {
    openCartBtn.addEventListener('click', (e) => {
      e.preventDefault();
      renderCart();
      cartDrawerOverlay.classList.add('open');
      cartDrawerOverlay.setAttribute('aria-expanded', 'true');
    });
  }

  if (closeCartBtn && cartDrawerOverlay) {
    closeCartBtn.addEventListener('click', () => {
      cartDrawerOverlay.classList.remove('open');
      cartDrawerOverlay.setAttribute('aria-expanded', 'false');
    });
  }

  if (cartContainer) {
    cartContainer.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-cart-action]');
      if (!btn) return;
      const action = btn.dataset.cartAction;
      const idx = parseInt(btn.dataset.index);
      if (isNaN(idx)) return;

      if (action === 'inc') {
        cartState[idx].qty += 1;
      } else if (action === 'dec') {
        cartState[idx].qty -= 1;
        if (cartState[idx].qty <= 0) cartState.splice(idx, 1);
      } else if (action === 'remove') {
        cartState.splice(idx, 1);
      }
      renderCart();
    });
  }

  /* ==================== 3. WISHLIST STATE & DRAWER ==================== */
  const wishlistDrawerOverlay = document.getElementById('wishlist-drawer-overlay');
  const openWishlistBtn = document.getElementById('open-wishlist-btn');
  const closeWishlistBtn = document.getElementById('close-wishlist-btn');
  const wishlistBadge = id('wishlist-badge');
  const wishlistContainer = document.getElementById('wishlist-items-container');

  function updateWishlistBadge() {
    if (wishlistBadge) wishlistBadge.textContent = wishlistState.length;
  }

  function renderWishlist() {
    saveWishlist();
    if (!wishlistContainer) return;
    wishlistContainer.innerHTML = '';

    if (wishlistState.length === 0) {
      wishlistContainer.innerHTML = '<div style="text-align:center; padding:40px; color:var(--brown-soft)">Your wishlist is empty.</div>';
      updateWishlistBadge();
      return;
    }

    wishlistState.forEach((item, index) => {
      const itemEl = document.createElement('div');
      itemEl.className = 'wishlist-item';
      itemEl.innerHTML = `
        <img src="${safeImgUrl(item.img)}" alt="${escapeHTML(item.title)}">
        <div class="wishlist-item-info">
          <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">
            <div class="wishlist-item-title">${escapeHTML(item.title)}</div>
            <button class="cart-item-remove" data-wishlist-action="remove" data-index="${index}" title="Remove from wishlist">✕ Remove</button>
          </div>
          <div class="wishlist-item-price">₹${Number(item.price || 0).toLocaleString('en-IN')}</div>
          <button class="btn btn-solid wishlist-move-btn" data-wishlist-action="move" data-index="${index}" style="margin-top:8px;">Move to Bag</button>
        </div>
      `;
      wishlistContainer.appendChild(itemEl);
    });

    updateWishlistBadge();
  }

  function toggleWishlist(title, priceStr, img) {
    const numericPrice = typeof priceStr === 'number' ? priceStr : (parseInt(String(priceStr).replace(/[^0-9]/g, '')) || 18500);
    const existingIdx = wishlistState.findIndex(item => item.title === title);

    if (existingIdx >= 0) {
      wishlistState.splice(existingIdx, 1);
      showToast(`Removed "${title}" from wishlist`);
    } else {
      wishlistState.push({
        id: Date.now(),
        title: title,
        price: numericPrice,
        img: img || 'images/maroon_main.jpg'
      });
      showToast(`Saved "${title}" to your wishlist`);
    }
    renderWishlist();
  }

  if (openWishlistBtn && wishlistDrawerOverlay) {
    openWishlistBtn.addEventListener('click', (e) => {
      e.preventDefault();
      renderWishlist();
      wishlistDrawerOverlay.classList.add('open');
      wishlistDrawerOverlay.setAttribute('aria-expanded', 'true');
    });
  }

  if (closeWishlistBtn && wishlistDrawerOverlay) {
    closeWishlistBtn.addEventListener('click', () => {
      wishlistDrawerOverlay.classList.remove('open');
      wishlistDrawerOverlay.setAttribute('aria-expanded', 'false');
    });
  }

  if (wishlistContainer) {
    wishlistContainer.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-wishlist-action]');
      if (!btn) return;
      const action = btn.dataset.wishlistAction;
      const idx = parseInt(btn.dataset.index);
      if (isNaN(idx)) return;

      const item = wishlistState[idx];
      if (action === 'move') {
        addToCart(item.title, item.price, item.img);
        wishlistState.splice(idx, 1);
      } else if (action === 'remove') {
        wishlistState.splice(idx, 1);
      }
      renderWishlist();
    });
  }

  // Initial Badges Render
  updateCartBadge();
  updateWishlistBadge();

  /* ==================== 4. REVEAL-ON-SCROLL ANIMATION ==================== */
  const reveals = document.querySelectorAll('.reveal');
  function checkReveal() {
    const windowH = window.innerHeight;
    reveals.forEach(el => {
      const top = el.getBoundingClientRect().top;
      if (top < windowH - 60) {
        el.classList.add('in-view');
      }
    });

    const nav = id('main-nav');
    if (nav) {
      if (window.scrollY > 50) {
        nav.classList.add('scrolled');
      } else {
        nav.classList.remove('scrolled');
      }
    }
  }
  let scrollTicking = false;
  function onScrollRaf() {
    if (!scrollTicking) {
      scrollTicking = true;
      window.requestAnimationFrame(() => {
        checkReveal();
        scrollTicking = false;
      });
    }
  }
  window.addEventListener('scroll', onScrollRaf, { passive: true });
  checkReveal();

  /* ==================== 5. OCCASION 10-SAREE MODAL DATABASE & TOP SCROLL ==================== */
  const occasionDatabase = {
    bridal: [
      { id: 'b1', title: 'Deep Maroon Kanjivaram Temple Silk', price: 18500, region: 'Kanchipuram, Tamil Nadu', img: 'images/maroon_main.jpg', desc: 'Handwoven three-shuttle Korvai mulberry silk with pure gold zari temple border.' },
      { id: 'b2', title: 'Scarlet Crimson Banarasi Brocade', price: 32000, region: 'Varanasi, Uttar Pradesh', img: 'images/gold_zari.jpg', desc: 'Real silver-gold Kadwa weave brocade featuring intricate shikargah motifs.' },
      { id: 'b3', title: 'Regal Rose Kanjivaram Bridal Edition', price: 24500, region: 'Kanchipuram, Tamil Nadu', img: 'images/kanjivaram_bridal.jpg', desc: 'Vibrant crimson silk body with double-sided gold zari pallu.' },
      { id: 'b4', title: 'Royal Wine Paithani Peacock Silk', price: 28900, region: 'Paithan, Maharashtra', img: 'images/royal_blue.jpg', desc: 'Hand-tapestry Mor (peacock) pallu woven in pure gold thread.' },
      { id: 'b5', title: 'Golden Ochre Heritage Brocade', price: 34000, region: 'Varanasi, Uttar Pradesh', img: 'images/scarlet_red.jpg', desc: 'Heavy weight 320 GSM mulberry silk encrusted in gold thread.' },
      { id: 'b6', title: 'Emerald Green Temple Korvai Silk', price: 21500, region: 'Kanchipuram, Tamil Nadu', img: 'images/emerald_green.jpg', desc: 'Classic contrast border interlocked via ancient shuttle technique.' },
      { id: 'b7', title: 'Peacock Blue Double Ikat Patola', price: 42000, region: 'Patan, Gujarat', img: 'images/peacock_blue.jpg', desc: '6-month sacred tie-dye warp and weft double ikat silk.' },
      { id: 'b8', title: 'Midnight Black Gold Brocade', price: 29500, region: 'Varanasi, Uttar Pradesh', img: 'images/black_gold.jpg', desc: 'Royal evening bridal saree with solid gold zari pallu.' },
      { id: 'b9', title: 'Blush Pink Organza Zari Edit', price: 16800, region: 'Mysore, Karnataka', img: 'images/blush_pink.jpg', desc: 'Lightweight sheer organza trimmed with gold zari border.' },
      { id: 'b10', title: 'Chanderi Mint Green Silk Muslin', price: 14200, region: 'Chanderi, Madhya Pradesh', img: 'images/chanderi_everyday.jpg', desc: 'Gold coin booti floating on sheer handspun silk muslin.' }
    ],
    festive: [
      { id: 'f1', title: 'Banarasi Gold Brocade Zari', price: 32000, region: 'Varanasi, Uttar Pradesh', img: 'images/gold_zari.jpg', desc: 'Festive classic dipped in 24k gold zari plating.' },
      { id: 'f2', title: 'Crimson Scarlet Festive Silk', price: 19800, region: 'Kanchipuram, Tamil Nadu', img: 'images/scarlet_red.jpg', desc: 'Radiant festival drape with temple border.' },
      { id: 'f3', title: 'Emerald Green Mysore Silk', price: 21000, region: 'Mysore, Karnataka', img: 'images/emerald_green.jpg', desc: 'Soft crepe silk with 0.6% real gold zari border.' },
      { id: 'f4', title: 'Peacock Blue Kanjivaram Zari', price: 26500, region: 'Kanchipuram, Tamil Nadu', img: 'images/peacock_blue.jpg', desc: 'Rich jewel tone body with gold coin booti embroidery.' },
      { id: 'f5', title: 'Royal Blue Festival Brocade', price: 23500, region: 'Varanasi, Uttar Pradesh', img: 'images/royal_blue.jpg', desc: 'Radiant blue silk with zari floral jaal weave.' },
      { id: 'f6', title: 'Maroon Temple Silk Festive Edit', price: 18500, region: 'Kanchipuram, Tamil Nadu', img: 'images/maroon_main.jpg', desc: 'Pooja and festival preferred mulberry silk.' },
      { id: 'f7', title: 'Blush Pink Zari Organza', price: 15400, region: 'Mysore, Karnataka', img: 'images/blush_pink.jpg', desc: 'Graceful festive organza with delicate gold thread.' },
      { id: 'f8', title: 'Black Gold Royal Brocade', price: 27800, region: 'Varanasi, Uttar Pradesh', img: 'images/black_gold.jpg', desc: 'Diwali night gala saree with gold zari jaal.' },
      { id: 'f9', title: 'Chanderi Cotton Silk Festive', price: 9200, region: 'Chanderi, Madhya Pradesh', img: 'images/chanderi_everyday.jpg', desc: 'Light and airy festive cotton silk blend.' },
      { id: 'f10', title: 'Kanjivaram Rose Gold Silk', price: 22900, region: 'Kanchipuram, Tamil Nadu', img: 'images/kanjivaram_bridal.jpg', desc: 'Luminous rose gold border mulberry silk.' }
    ],
    evening: [
      { id: 'e1', title: 'Midnight Royal Blue Silk Saree', price: 19900, region: 'Kanchipuram, Tamil Nadu', img: 'images/royal_blue.jpg', desc: 'Deep blue evening drape with subtle sheen.' },
      { id: 'e2', title: 'Black Gold Night Brocade', price: 29500, region: 'Varanasi, Uttar Pradesh', img: 'images/black_gold.jpg', desc: 'Statement evening gala saree with heavy zari.' },
      { id: 'e3', title: 'Peacock Blue Silk Gala Edit', price: 24800, region: 'Paithan, Maharashtra', img: 'images/peacock_blue.jpg', desc: 'Shimmering peacock blue with tapestry pallu.' },
      { id: 'e4', title: 'Emerald Organza Evening Saree', price: 11800, region: 'Mysore, Karnataka', img: 'images/emerald_green.jpg', desc: 'High fashion translucent organza.' },
      { id: 'e5', title: 'Scarlet Red Cocktail Silk', price: 21000, region: 'Kanchipuram, Tamil Nadu', img: 'images/scarlet_red.jpg', desc: 'Bold crimson red silk for evening receptions.' },
      { id: 'e6', title: 'Maroon Temple Silk Night Edition', price: 18500, region: 'Kanchipuram, Tamil Nadu', img: 'images/maroon_main.jpg', desc: 'Deep maroon silk reflecting evening light.' },
      { id: 'e7', title: 'Gold Zari Banarasi Evening', price: 31000, region: 'Varanasi, Uttar Pradesh', img: 'images/gold_zari.jpg', desc: 'Gleaming gold brocade for grand galas.' },
      { id: 'e8', title: 'Blush Pink Evening Silk', price: 17200, region: 'Mysore, Karnataka', img: 'images/blush_pink.jpg', desc: 'Soft pastel pink with rose gold border.' },
      { id: 'e9', title: 'Kanjivaram Wine Red Silk', price: 23900, region: 'Kanchipuram, Tamil Nadu', img: 'images/kanjivaram_bridal.jpg', desc: 'Deep burgundy red mulberry silk.' },
      { id: 'e10', title: 'Chanderi Gold Lace Silk', price: 11500, region: 'Chanderi, Madhya Pradesh', img: 'images/chanderi_everyday.jpg', desc: 'Gold lace border sheer cotton silk.' }
    ],
    day: [
      { id: 'd1', title: 'Ivory Chanderi Cotton Silk', price: 6200, region: 'Chanderi, Madhya Pradesh', img: 'images/chanderi_everyday.jpg', desc: 'Breathable translucent everyday luxury.' },
      { id: 'd2', title: 'Blush Pink Daylight Silk', price: 14800, region: 'Mysore, Karnataka', img: 'images/blush_pink.jpg', desc: 'Soft pastel pink crepe silk.' },
      { id: 'd3', title: 'Emerald Green Linen Handloom', price: 9500, region: 'Shantipur, West Bengal', img: 'images/emerald_green.jpg', desc: 'Organic linen silk with minimal border.' },
      { id: 'd4', title: 'Maroon Soft Silk Everyday', price: 12500, region: 'Kanchipuram, Tamil Nadu', img: 'images/maroon_main.jpg', desc: 'Lightweight Kanjivaram soft silk.' },
      { id: 'd5', title: 'Gold Zari Light Chanderi', price: 8900, region: 'Chanderi, Madhya Pradesh', img: 'images/gold_zari.jpg', desc: 'Subtle zari coin booti cotton silk.' },
      { id: 'd6', title: 'Peacock Blue Day Handloom', price: 11200, region: 'Pochampally, Telangana', img: 'images/peacock_blue.jpg', desc: 'Geometric ikat wave pattern cotton silk.' },
      { id: 'd7', title: 'Royal Blue Lightweight Silk', price: 13900, region: 'Mysore, Karnataka', img: 'images/royal_blue.jpg', desc: 'Comfortable day drape silk saree.' },
      { id: 'd8', title: 'Scarlet Red Day Celebration', price: 15600, region: 'Kanchipuram, Tamil Nadu', img: 'images/scarlet_red.jpg', desc: 'Bright crimson day festival silk.' },
      { id: 'd9', title: 'Rose Pink Bengal Jamdani', price: 10800, region: 'Shantipur, West Bengal', img: 'images/kanjivaram_bridal.jpg', desc: 'Hand-woven floating floral muslin Jamdani.' },
      { id: 'd10', title: 'Black Gold Minimal Silk', price: 16500, region: 'Varanasi, Uttar Pradesh', img: 'images/black_gold.jpg', desc: 'Sleek black silk with fine gold border.' }
    ]
  };

  const occasionModalOverlay = document.getElementById('occasion-drawer-overlay');
  const closeOccasionBtn = document.getElementById('close-occasion-btn');
  const occContainer = document.getElementById('occasion-sarees-container');
  const occTitle = document.getElementById('occ-modal-title');

  function renderOccasionSarees(occKey) {
    if (!occContainer) return;
    const sarees = occasionDatabase[occKey] || occasionDatabase.bridal;

    // Reset drawer body scroll view to top
    const drawerBody = document.querySelector('.occasion-drawer-body');
    if (drawerBody) drawerBody.scrollTop = 0;

    occContainer.innerHTML = '';
    sarees.forEach(saree => {
      const card = document.createElement('div');
      card.className = 'prod-card';
      card.innerHTML = `
        <div class="prod-media">
          <span class="prod-tag">${escapeHTML(saree.region.split(',')[0])}</span>
          <img src="${safeImgUrl(saree.img)}" alt="${escapeHTML(saree.title)}">
          <div class="prod-quick">
            <button data-action="wishlist-modal" data-title="${escapeHTML(saree.title)}" data-price="${Number(saree.price || 0)}" data-img="${safeImgUrl(saree.img)}" title="Wishlist"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.6l-1-1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 21l7.8-7.8 1-1a5.5 5.5 0 0 0 0-7.6z"/></svg></button>
            <button data-action="quickview-modal" data-title="${escapeHTML(saree.title)}" data-price="${Number(saree.price || 0)}" data-img="${safeImgUrl(saree.img)}" data-region="${escapeHTML(saree.region)}" title="3D Quick View"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg></button>
            <button data-action="cart-modal" data-title="${escapeHTML(saree.title)}" data-price="${Number(saree.price || 0)}" data-img="${safeImgUrl(saree.img)}" title="Add to Bag"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M6 6h15l-1.5 9h-12z"/><path d="M6 6L4.5 3H2"/></svg></button>
          </div>
        </div>
        <div class="prod-info">
          <span class="region">${escapeHTML(saree.region)}</span>
          <h4><a href="product.html">${escapeHTML(saree.title)}</a></h4>
          <div class="prod-price">
            <span>₹${Number(saree.price || 0).toLocaleString('en-IN')}</span>
          </div>
        </div>
      `;
      occContainer.appendChild(card);
    });
  }

  document.querySelectorAll('[data-occ]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      const occKey = btn.dataset.occ;
      if (occTitle) occTitle.textContent = `${occKey.toUpperCase()} COLLECTION`;
      renderOccasionSarees(occKey);
      if (occasionModalOverlay) occasionModalOverlay.classList.add('open');
    });
  });

  if (closeOccasionBtn && occasionModalOverlay) {
    closeOccasionBtn.addEventListener('click', () => {
      occasionModalOverlay.classList.remove('open');
    });
  }

  document.querySelectorAll('.occasion-drawer-tabs button').forEach(tabBtn => {
    tabBtn.addEventListener('click', () => {
      document.querySelectorAll('.occasion-drawer-tabs button').forEach(b => b.classList.remove('active'));
      tabBtn.classList.add('active');
      const occKey = tabBtn.dataset.occTab;
      renderOccasionSarees(occKey);
    });
  });

  if (occContainer) {
    occContainer.addEventListener('click', (e) => {
      const actionBtn = e.target.closest('button[data-action]');
      if (!actionBtn) return;
      const action = actionBtn.dataset.action;
      const t = actionBtn.dataset.title;
      const p = actionBtn.dataset.price;
      const i = actionBtn.dataset.img;
      const r = actionBtn.dataset.region;

      if (action === 'cart-modal') {
        addToCart(t, p, i);
      } else if (action === 'wishlist-modal') {
        toggleWishlist(t, p, i);
      } else if (action === 'quickview-modal') {
        openQuickViewModal(t, p, i, r);
      }
    });
  }

  /* ==================== 6. SEARCH MODAL ==================== */
  const searchOverlay = document.getElementById('search-modal-overlay');
  const openSearchBtn = document.getElementById('open-search-btn');
  const closeSearchBtn = document.getElementById('close-search-btn');
  const liveSearchInput = document.getElementById('live-search-input');
  const searchResultsContainer = document.getElementById('search-results-container');

  if (openSearchBtn && searchOverlay) {
    openSearchBtn.addEventListener('click', () => {
      searchOverlay.classList.add('open');
      if (liveSearchInput) liveSearchInput.focus();
    });
  }

  if (closeSearchBtn && searchOverlay) {
    closeSearchBtn.addEventListener('click', () => {
      searchOverlay.classList.remove('open');
    });
  }

  if (liveSearchInput && searchResultsContainer) {
    liveSearchInput.addEventListener('input', (e) => {
      const q = e.target.value.toLowerCase().trim();
      searchResultsContainer.innerHTML = '';
      if (!q) return;

      const allSarees = [
        ...occasionDatabase.bridal,
        ...occasionDatabase.festive,
        ...occasionDatabase.evening,
        ...occasionDatabase.day
      ];

      const filtered = allSarees.filter(s => s.title.toLowerCase().includes(q) || s.region.toLowerCase().includes(q));

      if (filtered.length === 0) {
        searchResultsContainer.innerHTML = `<div style="grid-column:1/-1; color:var(--gold-light); text-align:center; padding:20px;">No sarees matching "${escapeHTML(q)}"</div>`;
        return;
      }

      filtered.forEach(s => {
        const item = document.createElement('div');
        item.style.cssText = 'background:rgba(255,255,255,0.05); padding:12px; border:1px solid var(--gold-dim); display:flex; gap:12px; align-items:center; border-radius:2px;';
        item.innerHTML = `
          <img src="${safeImgUrl(s.img)}" alt="${escapeHTML(s.title)}" style="width:50px; height:65px; object-fit:cover; border-radius:2px;">
          <div>
            <a href="product.html" style="color:var(--ivory); font-family:var(--display); font-size:16px;">${escapeHTML(s.title)}</a>
            <div style="color:var(--gold); font-size:13px; margin-top:2px;">₹${Number(s.price || 0).toLocaleString('en-IN')}</div>
          </div>
        `;
        searchResultsContainer.appendChild(item);
      });
    });
  }

  /* ==================== 7. GLOBAL BUTTON EVENT DELEGATION & ACTIONS ==================== */
  // Mobile Navigation Drawer Toggle
  const mobileMenuBtn = id('mobile-menu-btn');
  const closeMobileMenuBtn = id('close-mobile-menu');
  const mobileDrawer = id('mobile-drawer');

  if (mobileMenuBtn && mobileDrawer) {
    mobileMenuBtn.addEventListener('click', () => {
      mobileDrawer.classList.add('open');
    });
  }
  if (closeMobileMenuBtn && mobileDrawer) {
    closeMobileMenuBtn.addEventListener('click', () => {
      mobileDrawer.classList.remove('open');
    });
  }
  document.querySelectorAll('.mobile-link').forEach(link => {
    link.addEventListener('click', () => {
      if (mobileDrawer) mobileDrawer.classList.remove('open');
    });
  });

  // Category Filtering in Heritage Section
  const catItems = document.querySelectorAll('.cat-item');
  const prodCards = document.querySelectorAll('#main-prod-grid .prod-card');

  if (catItems && prodCards) {
    catItems.forEach(item => {
      item.addEventListener('click', () => {
        const cat = item.dataset.cat;
        catItems.forEach(i => i.classList.remove('active'));
        item.classList.add('active');

        prodCards.forEach(card => {
          if (cat === 'all' || card.dataset.category === cat) {
            card.style.display = 'block';
          } else {
            card.style.display = 'none';
          }
        });
      });
    });
  }

  // Global Product Card Quick Actions Delegation
  document.addEventListener('click', (e) => {
    const actionBtn = e.target.closest('[data-action]');
    if (!actionBtn) return;
    const action = actionBtn.dataset.action;
    const card = actionBtn.closest('.prod-card');

    if (!card) return;
    const title = card.querySelector('h4') ? card.querySelector('h4').textContent.trim() : 'Maroon Temple Silk';
    const price = card.querySelector('.prod-price span') ? card.querySelector('.prod-price span').textContent.trim() : '₹18,500';
    const img = card.querySelector('img') ? card.querySelector('img').src : 'images/maroon_main.jpg';
    const region = card.querySelector('.region') ? card.querySelector('.region').textContent.trim() : 'Kanchipuram';

    if (action === 'addcart') {
      addToCart(title, price, img);
    } else if (action === 'wishlist') {
      toggleWishlist(title, price, img);
      actionBtn.classList.toggle('active');
    } else if (action === 'quickview') {
      openQuickViewModal(title, price, img, region);
    }
  });

  // Product Page CTA Actions & Stepper
  const addCartBtn = document.querySelector('[data-add-cart]');
  const buyNowBtn = document.querySelector('[data-buy-now]');
  const wishlistBtn = document.querySelector('[data-wishlist]');
  const prodQtyVal = id('prod-qty-val');

  document.querySelectorAll('.qty-box button').forEach(btn => {
    btn.addEventListener('click', () => {
      if (!prodQtyVal) return;
      let curr = parseInt(prodQtyVal.textContent) || 1;
      if (btn.dataset.action === 'inc') {
        curr += 1;
      } else if (btn.dataset.action === 'dec' && curr > 1) {
        curr -= 1;
      }
      prodQtyVal.textContent = curr;
    });
  });

  if (addCartBtn) {
    addCartBtn.addEventListener('click', () => {
      const h1 = document.querySelector('.product-info h1');
      const title = h1 ? h1.textContent.trim() : 'Maroon Temple Silk';
      const priceEl = document.querySelector('.product-info .price');
      const price = priceEl ? priceEl.textContent.trim() : '₹18,500';
      const imgEl = id('main-product-img');
      const img = imgEl ? imgEl.src : 'images/maroon_main.jpg';
      addToCart(title, price, img);
    });
  }

  if (buyNowBtn) {
    buyNowBtn.addEventListener('click', () => {
      const h1 = document.querySelector('.product-info h1');
      const title = h1 ? h1.textContent.trim() : 'Maroon Temple Silk';
      const priceEl = document.querySelector('.product-info .price');
      const price = priceEl ? priceEl.textContent.trim() : '₹18,500';
      const imgEl = id('main-product-img');
      const img = imgEl ? imgEl.src : 'images/maroon_main.jpg';
      addToCart(title, price, img);
      if (cartDrawerOverlay) cartDrawerOverlay.classList.add('open');
    });
  }

  if (wishlistBtn) {
    wishlistBtn.addEventListener('click', () => {
      const h1 = document.querySelector('.product-info h1');
      const title = h1 ? h1.textContent.trim() : 'Maroon Temple Silk';
      const priceEl = document.querySelector('.product-info .price');
      const price = priceEl ? priceEl.textContent.trim() : '₹18,500';
      const imgEl = id('main-product-img');
      const img = imgEl ? imgEl.src : 'images/maroon_main.jpg';
      toggleWishlist(title, price, img);
      wishlistBtn.classList.toggle('active');
    });
  }

  // Accordion Toggle Handlers
  document.querySelectorAll('.accordion-head').forEach(head => {
    head.addEventListener('click', () => {
      const item = head.closest('.accordion-item');
      if (item) item.classList.toggle('open');
    });
  });

  /* ==================== 8. QUICK VIEW MODAL HANDLER ==================== */
  const quickViewModal = document.getElementById('quickview-modal');
  const closeQuickViewBtn = document.getElementById('close-quickview');
  const qvTitle = id('qv-title');
  const qvPrice = id('qv-price');
  const qvRegion = id('qv-region');
  const qvImg = id('qv-img');

  function openQuickViewModal(title, price, img, region) {
    if (qvTitle) qvTitle.textContent = title || 'Maroon Temple Silk';
    if (qvPrice) qvPrice.textContent = typeof price === 'number' ? `₹${price.toLocaleString('en-IN')}` : price;
    if (qvRegion) qvRegion.textContent = region || 'Kanchipuram, Tamil Nadu';
    if (qvImg) qvImg.src = img || 'images/maroon_main.jpg';
    if (quickViewModal) quickViewModal.classList.add('open');

    // Trigger canvas resize when modal becomes visible to prevent blank/black WebGL renderer bugs
    setTimeout(() => {
      const qvCanvas = id('qv-3d-canvas');
      if (qvCanvas && qvRenderer && qvCamera) {
        qvCamera.aspect = qvCanvas.clientWidth / qvCanvas.clientHeight;
        qvCamera.updateProjectionMatrix();
        qvRenderer.setSize(qvCanvas.clientWidth, qvCanvas.clientHeight);
      }
    }, 80);
  }

  if (closeQuickViewBtn && quickViewModal) {
    closeQuickViewBtn.addEventListener('click', () => {
      quickViewModal.classList.remove('open');
    });
  }

  /* ==================== 8. PRODUCT PAGE GALLERY & SWATCHES ==================== */
  const mainProductImg = id('main-product-img');
  const galleryMain = id('galleryMain');
  const thumbs = document.querySelectorAll('.thumb');
  const swatches = document.querySelectorAll('.swatch');
  const colorLabel = id('color-label');

  if (thumbs && mainProductImg) {
    thumbs.forEach(thumb => {
      thumb.addEventListener('click', () => {
        thumbs.forEach(t => t.classList.remove('active'));
        thumb.classList.add('active');
        mainProductImg.src = thumb.dataset.full;
      });
    });
  }

  if (galleryMain && mainProductImg) {
    galleryMain.addEventListener('click', () => {
      galleryMain.classList.toggle('zoomed');
    });
    galleryMain.addEventListener('mousemove', (e) => {
      if (!galleryMain.classList.contains('zoomed')) return;
      const rect = galleryMain.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * 100;
      const y = ((e.clientY - rect.top) / rect.height) * 100;
      mainProductImg.style.transformOrigin = `${x}% ${y}%`;
    });
  }

  if (swatches) {
    swatches.forEach(sw => {
      sw.addEventListener('click', () => {
        swatches.forEach(s => s.classList.remove('active'));
        sw.classList.add('active');
        if (colorLabel && sw.dataset.color) colorLabel.textContent = sw.dataset.color;
        if (mainProductImg && sw.dataset.img) mainProductImg.src = sw.dataset.img;
      });
    });
  }

  /* ==================== 9. AI QUIZ ENGINE ==================== */
  let aiAnswers = {};
  const aiStep1 = id('ai-step-1');
  const aiStep2 = id('ai-step-2');
  const aiStep3 = id('ai-step-3');
  const aiResult = id('ai-result');
  const aiResetBtn = id('ai-reset-btn');

  if (aiStep1) {
    document.querySelectorAll('#ai-step-1 button').forEach(b => {
      b.addEventListener('click', () => {
        aiAnswers.occ = b.dataset.aiChoice;
        aiStep1.style.display = 'none';
        aiStep2.style.display = 'flex';
      });
    });
    document.querySelectorAll('#ai-step-2 button').forEach(b => {
      b.addEventListener('click', () => {
        aiAnswers.fabric = b.dataset.aiChoice;
        aiStep2.style.display = 'none';
        aiStep3.style.display = 'flex';
      });
    });
    document.querySelectorAll('#ai-step-3 button').forEach(b => {
      b.addEventListener('click', () => {
        aiAnswers.color = b.dataset.aiChoice;
        aiStep3.style.display = 'none';
        aiResult.style.display = 'block';
      });
    });
    if (aiResetBtn) {
      aiResetBtn.addEventListener('click', () => {
        aiAnswers = {};
        aiResult.style.display = 'none';
        aiStep1.style.display = 'flex';
      });
    }
  }

  /* ==================== 10. ARTISAN MAP DOTS & STORY SWITCHER ==================== */
  const mapDots = document.querySelectorAll('.map-dot');
  const storyPanels = document.querySelectorAll('.story-panel');
  const regionBtns = document.querySelectorAll('[data-region-btn]');

  function activateRegion(regionKey) {
    mapDots.forEach(d => {
      d.classList.toggle('active', d.dataset.region === regionKey);
    });
    regionBtns.forEach(b => {
      b.classList.toggle('active', b.dataset.regionBtn === regionKey);
    });
    storyPanels.forEach(p => {
      p.style.display = p.dataset.story === regionKey ? 'block' : 'none';
    });
  }

  mapDots.forEach(dot => {
    dot.addEventListener('click', () => activateRegion(dot.dataset.region));
  });
  regionBtns.forEach(btn => {
    btn.addEventListener('click', () => activateRegion(btn.dataset.regionBtn));
  });

  /* ==================== 11. FABRIC COMPARISON TABLE ==================== */
  const fabricTabs = document.querySelectorAll('.fabric-tab');
  const compareCols = document.querySelectorAll('.fabric-compare [data-col]');

  if (fabricTabs) {
    fabricTabs.forEach(t => {
      t.addEventListener('click', () => {
        const fab = t.dataset.fabric;
        fabricTabs.forEach(b => b.classList.remove('active'));
        t.classList.add('active');
        compareCols.forEach(col => {
          col.classList.toggle('active-col', col.dataset.col === fab);
        });
      });
    });
  }

  /* ==================== 12. TOAST NOTIFICATION HELPER ==================== */
  function showToast(msg) {
    const toast = id('toast');
    if (!toast) return;
    const span = toast.querySelector('span');
    if (span) span.textContent = msg;
    toast.classList.add('show');
    setTimeout(() => {
      toast.classList.remove('show');
    }, 3200);
  }

  function burstConfetti() {
    for (let i = 0; i < 20; i++) {
      const p = document.createElement('div');
      p.className = 'confetti-piece';
      p.style.left = Math.random() * 100 + 'vw';
      p.style.backgroundColor = i % 2 === 0 ? '#C08A2E' : '#6E1423';
      p.style.transform = `rotate(${Math.random() * 360}deg)`;
      document.body.appendChild(p);

      const animation = p.animate([
        { transform: `translate(0, 0) rotate(0deg)`, opacity: 1 },
        { transform: `translate(${(Math.random() - 0.5) * 200}px, ${window.innerHeight}px) rotate(720deg)`, opacity: 0 }
      ], {
        duration: 1500 + Math.random() * 1000,
        easing: 'cubic-bezier(0.25, 1, 0.5, 1)'
      });

      animation.onfinish = () => p.remove();
    }
  }

  /* ========================================================================
     13. AMBIENT SUNLIT GOLD-DUST PARTICLES OVER HERO COURTYARD IMAGE
     ======================================================================== */
  function initHero3D() {
    const canvas = id('hero-3d-canvas');
    if (!canvas || typeof THREE === 'undefined') return;
    // Skip decorative WebGL sparkle loop on mobile for smooth 60fps scrolling
    if (window.innerWidth <= 768) {
      canvas.style.display = 'none';
      return;
    }

    const getSize = () => ({
      w: canvas.clientWidth || canvas.parentElement?.clientWidth || window.innerWidth,
      h: canvas.clientHeight || canvas.parentElement?.clientHeight || window.innerHeight
    });

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false, powerPreference: 'low-power' });
    } catch (e) {
      console.warn('WebGL unavailable for ambient hero sparkles:', e);
      return;
    }

    canvas.style.pointerEvents = 'none';

    const { w: initW, h: initH } = getSize();
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, initW / Math.max(initH, 1), 0.1, 100);
    camera.position.set(0, 0, 6);

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
    renderer.setSize(initW, initH, false);

    function createSparkleTexture() {
      const c = document.createElement('canvas');
      c.width = 64;
      c.height = 64;
      const ctx = c.getContext('2d');
      const grad = ctx.createRadialGradient(32, 32, 1, 32, 32, 30);
      grad.addColorStop(0, 'rgba(255, 244, 210, 0.95)');
      grad.addColorStop(0.35, 'rgba(232, 194, 108, 0.55)');
      grad.addColorStop(1, 'rgba(232, 194, 108, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 64, 64);
      return new THREE.CanvasTexture(c);
    }

    const pCount = 85;
    const pGeo = new THREE.BufferGeometry();
    const pArr = new Float32Array(pCount * 3);
    const pSpeeds = new Float32Array(pCount);
    for (let i = 0; i < pCount; i++) {
      pArr[i * 3] = (Math.random() - 0.5) * 14;
      pArr[i * 3 + 1] = (Math.random() - 0.5) * 8;
      pArr[i * 3 + 2] = (Math.random() - 0.5) * 4;
      pSpeeds[i] = 0.002 + Math.random() * 0.004;
    }
    pGeo.setAttribute('position', new THREE.BufferAttribute(pArr, 3));

    const pMat = new THREE.PointsMaterial({
      size: 0.16,
      map: createSparkleTexture(),
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });

    const particles = new THREE.Points(pGeo, pMat);
    scene.add(particles);

    let mouseX = 0, mouseY = 0;
    window.addEventListener('pointermove', (e) => {
      mouseX = (e.clientX / window.innerWidth - 0.5) * 0.35;
      mouseY = (e.clientY / window.innerHeight - 0.5) * 0.25;
    }, { passive: true });

    let time = 0;
    let heroVisible = true;
    if ('IntersectionObserver' in window) {
      new IntersectionObserver((entries) => {
        heroVisible = entries[0]?.isIntersecting ?? true;
      }, { threshold: 0.01 }).observe(canvas);
    }
    function animate() {
      requestAnimationFrame(animate);
      if (!heroVisible || document.hidden) return;
      time += 0.01;
      const posAttr = pGeo.attributes.position;
      for (let i = 0; i < pCount; i++) {
        let y = posAttr.getY(i) + pSpeeds[i];
        let x = posAttr.getX(i) + Math.sin(time + i) * 0.0015;
        if (y > 4.2) y = -4.2;
        posAttr.setXY(i, x, y);
      }
      posAttr.needsUpdate = true;

      camera.position.x += (mouseX - camera.position.x) * 0.03;
      camera.position.y += (-mouseY - camera.position.y) * 0.03;
      renderer.render(scene, camera);
    }
    animate();

    window.addEventListener('resize', () => {
      const { w, h } = getSize();
      camera.aspect = w / Math.max(h, 1);
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    });
  }
  initHero3D();

  /* ========================================================================
     14. REAL 360° SAREE PRODUCT VIEWER (WEBGL INSPECTOR ON PRODUCT PAGE)
     ======================================================================== */
  let productScene, productCamera, productRenderer, productDrapeMesh, productZariMesh, productControls;

  function initProduct3D() {
    const canvas = id('product-3d-canvas');
    if (!canvas || typeof THREE === 'undefined') return;

    const pw = canvas.clientWidth || canvas.parentElement?.clientWidth || 500;
    const ph = canvas.clientHeight || canvas.parentElement?.clientHeight || 500;
    productScene = new THREE.Scene();
    productCamera = new THREE.PerspectiveCamera(40, pw / Math.max(ph, 1), 0.1, 1000);
    productCamera.position.set(0, 0, 4.8);

    productRenderer = new THREE.WebGLRenderer({ canvas: canvas, alpha: true, antialias: true });
    productRenderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    productRenderer.setSize(pw, ph, false);

    // Studio Lights
    const key = new THREE.DirectionalLight(0xFFF8ED, 1.8);
    key.position.set(3, 4, 3);
    productScene.add(key);

    const rim = new THREE.DirectionalLight(0xC08A2E, 1.2);
    rim.position.set(-3, -2, -3);
    productScene.add(rim);

    const amb = new THREE.AmbientLight(0xFFF8ED, 0.8);
    productScene.add(amb);

    // Reusable sculpted pleated silk saree drape geometry + woven zari bump texture
    const drapeGeo = new THREE.PlaneGeometry(2.15, 3.45, 36, 56);
    const dPos = drapeGeo.attributes.position;
    for (let i = 0; i < dPos.count; i++) {
      const x = dPos.getX(i);
      const y = dPos.getY(i);
      const u = x / 2.15 + 0.5;
      const v = y / 3.45 + 0.5;
      const pleat = Math.sin(u * Math.PI * 5.0) * 0.12 * (0.4 + v * 0.6);
      const curveX = Math.sin(v * Math.PI * 1.8) * 0.22;
      const curveZ = Math.cos(v * Math.PI * 1.6) * 0.28 + pleat;
      dPos.setXYZ(i, x * (0.88 + Math.sin(v * Math.PI) * 0.16) + curveX, y, curveZ);
    }
    drapeGeo.computeVertexNormals();

    const zariCanvas = document.createElement('canvas');
    zariCanvas.width = 512;
    zariCanvas.height = 512;
    const zCtx = zariCanvas.getContext('2d');
    zCtx.fillStyle = '#ffffff';
    zCtx.fillRect(0, 0, 512, 512);
    zCtx.strokeStyle = 'rgba(0,0,0,0.08)';
    for (let i = 0; i < 512; i += 6) {
      zCtx.beginPath(); zCtx.moveTo(i, 0); zCtx.lineTo(i, 512); zCtx.stroke();
      zCtx.beginPath(); zCtx.moveTo(0, i); zCtx.lineTo(512, i); zCtx.stroke();
    }
    const zGrad = zCtx.createLinearGradient(0, 0, 48, 0);
    zGrad.addColorStop(0, '#a6731f');
    zGrad.addColorStop(0.5, '#f6db92');
    zGrad.addColorStop(1, '#a6731f');
    zCtx.fillStyle = zGrad;
    zCtx.fillRect(0, 0, 46, 512);
    zCtx.fillRect(512 - 46, 0, 46, 512);
    const drapeTex = new THREE.CanvasTexture(zariCanvas);

    const drapeMat = new THREE.MeshStandardMaterial({
      color: 0x6E1423,
      map: drapeTex,
      roughness: 0.32,
      metalness: 0.25,
      side: THREE.DoubleSide
    });
    productDrapeMesh = new THREE.Mesh(drapeGeo, drapeMat);
    productScene.add(productDrapeMesh);

    // Subtle floating gold zari accent halo ring
    const zariGeo = new THREE.TorusGeometry(1.42, 0.022, 16, 96);
    const zariMat = new THREE.MeshStandardMaterial({ color: 0xE4C989, metalness: 0.92, roughness: 0.2, transparent: true, opacity: 0.65 });
    productZariMesh = new THREE.Mesh(zariGeo, zariMat);
    productZariMesh.position.z = -0.55;
    productZariMesh.rotation.set(0.25, -0.35, 0);
    productScene.add(productZariMesh);

    // Orbit Controls if available
    if (typeof THREE.OrbitControls !== 'undefined') {
      productControls = new THREE.OrbitControls(productCamera, canvas);
      productControls.enableDamping = true;
      productControls.dampingFactor = 0.05;
      productControls.autoRotate = true;
      productControls.autoRotateSpeed = 1.5;
    }

    function renderLoop() {
      requestAnimationFrame(renderLoop);
      if (productControls) productControls.update();
      productRenderer.render(productScene, productCamera);
    }
    renderLoop();

    // 3D Toolbar Button Actions
    const rotateBtn = id('p3d-rotate-toggle');
    const inspectBtn = id('p3d-inspect-btn');
    const resetBtn = id('p3d-reset-btn');
    const fsBtn = id('p3d-fullscreen-btn');
    const pinsLayer = id('fabric-pins-layer');

    if (rotateBtn && productControls) {
      rotateBtn.addEventListener('click', () => {
        productControls.autoRotate = !productControls.autoRotate;
        rotateBtn.classList.toggle('active', productControls.autoRotate);
      });
    }

    if (inspectBtn) {
      inspectBtn.addEventListener('click', () => {
        const isInspecting = pinsLayer && pinsLayer.style.display !== 'none';
        if (pinsLayer) pinsLayer.style.display = isInspecting ? 'none' : 'block';
        inspectBtn.classList.toggle('active', !isInspecting);

        if (typeof gsap !== 'undefined') {
          gsap.to(productCamera.position, {
            z: isInspecting ? 4.8 : 2.5,
            y: isInspecting ? 0 : -0.2,
            duration: 1.2,
            ease: 'power2.inOut'
          });
        }
      });
    }

    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        if (pinsLayer) pinsLayer.style.display = 'none';
        if (inspectBtn) inspectBtn.classList.remove('active');
        if (typeof gsap !== 'undefined') {
          gsap.to(productCamera.position, { x: 0, y: 0, z: 4.8, duration: 1.2 });
        } else {
          productCamera.position.set(0, 0, 4.8);
        }
      });
    }

    if (fsBtn) {
      fsBtn.addEventListener('click', () => {
        const wrapper = id('p3d-wrapper');
        if (!wrapper) return;
        if (!document.fullscreenElement) {
          wrapper.requestFullscreen().catch(err => console.log(err));
        } else {
          document.exitFullscreen();
        }
      });
    }

    // View Switcher (3D vs 2D Photo Gallery)
    const tab3D = id('tab-btn-3d');
    const tab2D = id('tab-btn-2d');
    const p3dWrap = id('p3d-wrapper');
    const p2dWrap = id('p2d-wrapper');

    if (tab3D && tab2D && p3dWrap && p2dWrap) {
      tab3D.addEventListener('click', () => {
        tab3D.classList.add('active');
        tab2D.classList.remove('active');
        p3dWrap.style.display = 'block';
        p2dWrap.style.display = 'none';

        // Trigger camera resize when canvas container becomes visible to prevent layout distort bugs
        setTimeout(() => {
          if (productRenderer && productCamera && canvas) {
            productCamera.aspect = canvas.clientWidth / canvas.clientHeight;
            productCamera.updateProjectionMatrix();
            productRenderer.setSize(canvas.clientWidth, canvas.clientHeight);
          }
        }, 80);
      });
      tab2D.addEventListener('click', () => {
        tab2D.classList.add('active');
        tab3D.classList.remove('active');
        p3dWrap.style.display = 'none';
        p2dWrap.style.display = 'block';
      });
    }
  }
  initProduct3D();

  /* ========================================================================
     15. REAL-TIME SAREE & BLOUSE COLORWAY MORPH ENGINE
     ======================================================================== */
  const productSwatches = document.querySelectorAll('#product-swatches .swatch');

  if (productSwatches) {
    productSwatches.forEach(sw => {
      sw.addEventListener('click', () => {
        productSwatches.forEach(s => s.classList.remove('active'));
        sw.classList.add('active');

        // Sync 2D Gallery Main Image and labels
        const cName = sw.dataset.color;
        const cImg = sw.dataset.img;
        if (colorLabel && cName) colorLabel.textContent = cName;
        if (mainProductImg && cImg) mainProductImg.src = cImg;

        // Sync 3D WebGL material morph
        const hexColor = sw.dataset['3dColor'] || sw.style.backgroundColor;
        if (productDrapeMesh && typeof gsap !== 'undefined') {
          const target = new THREE.Color(hexColor);
          gsap.to(productDrapeMesh.material.color, {
            r: target.r,
            g: target.g,
            b: target.b,
            duration: 0.8
          });
        }
      });
    });
  }

  // 3D Blouse Customizer Apply Action
  const applyBlouse3DBtn = id('apply-blouse-3d');
  const blouseModal = id('blouse-modal');
  if (applyBlouse3DBtn) {
    applyBlouse3DBtn.addEventListener('click', () => {
      const sleeve = id('blouse-sleeve-select') ? id('blouse-sleeve-select').value : 'Classic';
      const selectedLabel = id('blouse-selected-opt');
      if (selectedLabel) selectedLabel.textContent = `Custom 3D: ${sleeve}`;

      if (productZariMesh && typeof gsap !== 'undefined') {
        gsap.to(productZariMesh.scale, { x: 1.15, y: 1.15, z: 1.15, duration: 0.3, yoyo: true, repeat: 1 });
      }

      showToast('Updated 3D Blouse Preview on Saree Model ✨');
      if (blouseModal) blouseModal.classList.remove('open');
    });
  }

  /* ========================================================================
     16. BRIDAL SHOWCASE SUBTLE GOLD-DUST SHIMMER OVERLAY
     ======================================================================== */
  function initBridal3D() {
    const canvas = id('bridal-3d-canvas');
    if (!canvas || typeof THREE === 'undefined') return;
    // Skip decorative WebGL sparkle loop on mobile for smooth 60fps scrolling
    if (window.innerWidth <= 768) {
      canvas.style.display = 'none';
      return;
    }

    canvas.style.pointerEvents = 'none';
    const bw = canvas.clientWidth || canvas.parentElement?.clientWidth || 480;
    const bh = canvas.clientHeight || canvas.parentElement?.clientHeight || 480;
    const bScene = new THREE.Scene();
    const bCamera = new THREE.PerspectiveCamera(45, bw / Math.max(bh, 1), 0.1, 100);
    bCamera.position.set(0, 0, 5);

    const bRenderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false, powerPreference: 'low-power' });
    bRenderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
    bRenderer.setSize(bw, bh, false);

    // Delicate glowing golden dust particles drifting over the bridal portrait
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d');
    const grad = ctx.createRadialGradient(32, 32, 1, 32, 32, 30);
    grad.addColorStop(0, 'rgba(255, 244, 210, 0.95)');
    grad.addColorStop(0.35, 'rgba(232, 194, 108, 0.55)');
    grad.addColorStop(1, 'rgba(232, 194, 108, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);

    const count = 48;
    const pGeo = new THREE.BufferGeometry();
    const pArr = new Float32Array(count * 3);
    const pSpeeds = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      pArr[i * 3] = (Math.random() - 0.5) * 6;
      pArr[i * 3 + 1] = (Math.random() - 0.5) * 6;
      pArr[i * 3 + 2] = (Math.random() - 0.5) * 2;
      pSpeeds[i] = 0.002 + Math.random() * 0.003;
    }
    pGeo.setAttribute('position', new THREE.BufferAttribute(pArr, 3));

    const pMat = new THREE.PointsMaterial({
      size: 0.16,
      map: new THREE.CanvasTexture(c),
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    const particles = new THREE.Points(pGeo, pMat);
    bScene.add(particles);

    let t = 0;
    let bridalVisible = true;
    if ('IntersectionObserver' in window) {
      new IntersectionObserver((entries) => {
        bridalVisible = entries[0]?.isIntersecting ?? true;
      }, { threshold: 0.01 }).observe(canvas);
    }
    function bAnimate() {
      requestAnimationFrame(bAnimate);
      if (!bridalVisible || document.hidden) return;
      t += 0.012;
      const posAttr = pGeo.attributes.position;
      for (let i = 0; i < count; i++) {
        let y = posAttr.getY(i) + pSpeeds[i];
        let x = posAttr.getX(i) + Math.sin(t + i) * 0.0012;
        if (y > 3.2) y = -3.2;
        posAttr.setXY(i, x, y);
      }
      posAttr.needsUpdate = true;
      bRenderer.render(bScene, bCamera);
    }
    bAnimate();

    window.addEventListener('resize', () => {
      const w = canvas.clientWidth || canvas.parentElement?.clientWidth || 480;
      const h = canvas.clientHeight || canvas.parentElement?.clientHeight || 480;
      bCamera.aspect = w / Math.max(h, 1);
      bCamera.updateProjectionMatrix();
      bRenderer.setSize(w, h, false);
    });
  }
  initBridal3D();

  /* ========================================================================
     17. 3D QUICKVIEW MODAL WEBGL INSPECTOR & ADD TO BAG
     ======================================================================== */
  const qvAddCartBtn = id('qv-add-cart-btn');
  if (qvAddCartBtn) {
    qvAddCartBtn.addEventListener('click', (e) => {
      e.preventDefault();
      const title = qvTitle ? qvTitle.textContent.trim() : 'Maroon Temple Silk';
      const price = qvPrice ? qvPrice.textContent.trim() : '₹18,500';
      const img = qvImg ? qvImg.src : 'images/maroon_main.jpg';
      addToCart(title, price, img);
      if (quickViewModal) quickViewModal.classList.remove('open');
      if (cartDrawerOverlay) cartDrawerOverlay.classList.add('open');
    });
  }

  let qvScene, qvCamera, qvRenderer, qvMesh;
  function initQuickView3D() {
    const canvas = id('qv-3d-canvas');
    if (!canvas || typeof THREE === 'undefined') return;

    const qw = canvas.clientWidth || 420;
    const qh = canvas.clientHeight || 420;
    qvScene = new THREE.Scene();
    qvCamera = new THREE.PerspectiveCamera(40, qw / Math.max(qh, 1), 0.1, 1000);
    qvCamera.position.set(0, 0, 4.2);

    qvRenderer = new THREE.WebGLRenderer({ canvas: canvas, alpha: true, antialias: true });
    qvRenderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    qvRenderer.setSize(qw, qh, false);

    const qvLight = new THREE.DirectionalLight(0xE4C989, 1.6);
    qvLight.position.set(2, 3, 3);
    qvScene.add(qvLight);
    qvScene.add(new THREE.AmbientLight(0xFFF8ED, 0.8));

    // Sculpted pleated silk drape for Quick View (replaces plain cylinder)
    const qvGeo = new THREE.PlaneGeometry(1.9, 3.1, 30, 48);
    const qvPos = qvGeo.attributes.position;
    for (let i = 0; i < qvPos.count; i++) {
      const x = qvPos.getX(i);
      const y = qvPos.getY(i);
      const u = x / 1.9 + 0.5;
      const v = y / 3.1 + 0.5;
      const pleat = Math.sin(u * Math.PI * 4.5) * 0.11 * (0.4 + v * 0.6);
      qvPos.setXYZ(i, x + Math.sin(v * Math.PI * 1.8) * 0.18, y, Math.cos(v * Math.PI * 1.5) * 0.24 + pleat);
    }
    qvGeo.computeVertexNormals();
    const qvMat = new THREE.MeshStandardMaterial({ color: 0x6E1423, roughness: 0.32, metalness: 0.25, side: THREE.DoubleSide });
    qvMesh = new THREE.Mesh(qvGeo, qvMat);
    qvScene.add(qvMesh);

    function qvLoop() {
      requestAnimationFrame(qvLoop);
      if (qvMesh) qvMesh.rotation.y += 0.01;
      if (canvas.clientWidth > 0 && canvas.clientHeight > 0) {
        qvRenderer.render(qvScene, qvCamera);
      }
    }
    qvLoop();

    // QuickView Color Swatches Hue Morph & Image Switcher
    const qvSwatches = document.querySelectorAll('[data-qv-color]');
    const qvColorLabel = id('qv-color-label');

    if (qvSwatches) {
      qvSwatches.forEach(sw => {
        sw.addEventListener('click', () => {
          qvSwatches.forEach(s => s.classList.remove('active'));
          sw.classList.add('active');

          const hex = sw.dataset.qvColor;
          const cName = sw.dataset.qvName;
          const cImg = sw.dataset.qvImg;

          if (qvColorLabel && cName) qvColorLabel.textContent = cName;
          if (qvImg && cImg) qvImg.src = cImg;

          if (qvMesh && typeof gsap !== 'undefined') {
            const t = new THREE.Color(hex);
            gsap.to(qvMesh.material.color, { r: t.r, g: t.g, b: t.b, duration: 0.6 });
          }
        });
      });
    }
  }
  initQuickView3D();

  /* ========================================================================
     18. DYNAMIC PRODUCT PAGE ROUTER & DATA POPULATION
     ======================================================================== */
  function loadDynamicProductDetails() {
    if (!document.querySelector('.product-main')) return;
    const params = new URLSearchParams(window.location.search);
    const productId = params.get('id') || 'maroon_temple';

    const saree = masterCatalog.find(s => s.id === productId) || masterCatalog[0];
    if (!saree) return;

    document.title = `${saree.title} — 3D Interactive ${saree.region.split(',')[0]} | WeaveVerse`;

    const breadcrumb = document.querySelector('.breadcrumb');
    if (breadcrumb) {
      breadcrumb.innerHTML = `<a href="index.html">Home</a> / <a href="index.html#trending">Sarees</a> / <a href="index.html#collections">${escapeHTML(saree.region.split(',')[0])}</a> / <span style="color:var(--maroon-deep)">${escapeHTML(saree.title)}</span>`;
    }

    const h1 = document.querySelector('.product-info h1');
    if (h1) h1.textContent = saree.title;

    const regionSpan = document.querySelector('.product-info .region');
    if (regionSpan) regionSpan.textContent = saree.region;

    const priceEl = document.querySelector('.product-info .price');
    if (priceEl) priceEl.textContent = `₹${saree.price.toLocaleString('en-IN')}`;

    const oldPriceEl = document.querySelector('.product-info .old-price');
    if (oldPriceEl && saree.oldPrice) oldPriceEl.textContent = `₹${saree.oldPrice.toLocaleString('en-IN')}`;

    const descEl = document.querySelector('.product-info .product-desc');
    if (descEl) descEl.textContent = saree.desc;

    const fabricCareEl = id('pdp-fabric-care-text');
    if (fabricCareEl && saree.fabricCare) fabricCareEl.textContent = saree.fabricCare;

    const mainImg = id('main-product-img');
    if (mainImg) mainImg.src = saree.img;

    const swatchContainer = id('product-swatches');
    if (swatchContainer && saree.swatches && saree.swatches.length > 0) {
      swatchContainer.innerHTML = '';
      saree.swatches.forEach((sw, idx) => {
        const swDiv = document.createElement('div');
        swDiv.className = `swatch ${idx === 0 ? 'active' : ''}`;
        swDiv.dataset.color = sw.name;
        swDiv.dataset['3dColor'] = sw.hex;
        swDiv.dataset.img = sw.img;
        swDiv.style.backgroundColor = sw.hex;
        swDiv.title = sw.name;
        swatchContainer.appendChild(swDiv);

        swDiv.addEventListener('click', () => {
          document.querySelectorAll('#product-swatches .swatch').forEach(s => s.classList.remove('active'));
          swDiv.classList.add('active');
          const colorLabel = id('color-label');
          if (colorLabel) colorLabel.textContent = sw.name;
          if (mainImg) mainImg.src = sw.img;
          if (productDrapeMesh && typeof gsap !== 'undefined') {
            const t = new THREE.Color(sw.hex);
            gsap.to(productDrapeMesh.material.color, { r: t.r, g: t.g, b: t.b, duration: 0.8 });
          }
        });
      });

      const colorLabel = id('color-label');
      if (colorLabel) colorLabel.textContent = saree.swatches[0].name;
    }

    if (productDrapeMesh && saree.hexColor) {
      productDrapeMesh.material.color.set(saree.hexColor);
    }
  }
  loadDynamicProductDetails();

  /* ========================================================================
     19. LUXURY MULTI-STEP CHECKOUT ENGINE
     ======================================================================== */
  const chkOverlay = id('checkout-modal-overlay');
  const chkCloseBtn = id('close-checkout-btn');
  const chkStep1 = id('chk-step-1');
  const chkStep2 = id('chk-step-2');
  const chkStep3 = id('chk-step-3');
  const chkPill1 = id('chk-step-pill-1');
  const chkPill2 = id('chk-step-pill-2');
  const chkPill3 = id('chk-step-pill-3');
  const chkToStep2Btn = id('chk-to-step2');
  const chkBackToStep1Btn = id('chk-back-to-step1');
  const chkPlaceOrderBtn = id('chk-place-order-btn');
  const chkCloseFinalBtn = id('chk-close-final-btn');

  function updateCheckoutSummary() {
    const summaryItems = id('chk-summary-items');
    const subtotalEl = id('chk-sum-subtotal');
    const gstEl = id('chk-sum-gst');
    const totalEl = id('chk-sum-total');
    const btnAmount = id('chk-pay-btn-amount');

    if (!summaryItems) return;
    summaryItems.innerHTML = '';

    let subtotal = cartState.reduce((sum, i) => sum + (i.price * i.qty), 0);
    let gst = Math.round(subtotal * 0.05);
    let total = subtotal;

    cartState.forEach(item => {
      const el = document.createElement('div');
      el.className = 'chk-sum-item';
      el.innerHTML = `
        <img src="${safeImgUrl(item.img)}" alt="${escapeHTML(item.title)}">
        <div style="flex:1;">
          <div style="font-weight:600; color:var(--maroon-deep);">${escapeHTML(item.title)}</div>
          <div style="font-size:11px; color:var(--brown-soft)">Qty: ${Number(item.qty || 1)} × ₹${Number(item.price || 0).toLocaleString('en-IN')}</div>
        </div>
        <div style="font-weight:600;">₹${(Number(item.price || 0) * Number(item.qty || 1)).toLocaleString('en-IN')}</div>
      `;
      summaryItems.appendChild(el);
    });

    if (subtotalEl) subtotalEl.textContent = `₹${subtotal.toLocaleString('en-IN')}`;
    if (gstEl) gstEl.textContent = `₹${gst.toLocaleString('en-IN')}`;
    if (totalEl) totalEl.textContent = `₹${total.toLocaleString('en-IN')}`;
    if (btnAmount) btnAmount.textContent = `${total.toLocaleString('en-IN')}`;
  }

  function openCheckout() {
    if (cartState.length === 0) {
      showToast('Your shopping bag is empty.');
      return;
    }
    const overlay = document.getElementById('checkout-modal-overlay') || chkOverlay;
    const s1 = document.getElementById('chk-step-1') || chkStep1;
    const s2 = document.getElementById('chk-step-2') || chkStep2;
    const s3 = document.getElementById('chk-step-3') || chkStep3;
    const p1 = document.getElementById('chk-step-pill-1') || chkPill1;
    const p2 = document.getElementById('chk-step-pill-2') || chkPill2;
    const p3 = document.getElementById('chk-step-pill-3') || chkPill3;

    updateCheckoutSummary();

    if (s1) s1.style.display = 'block';
    if (s2) s2.style.display = 'none';
    if (s3) s3.style.display = 'none';
    if (p1) p1.className = 'chk-step active';
    if (p2) p2.className = 'chk-step';
    if (p3) p3.className = 'chk-step';

    if (cartDrawerOverlay) {
      cartDrawerOverlay.classList.remove('open');
      cartDrawerOverlay.setAttribute('aria-expanded', 'false');
    }

    if (overlay) {
      overlay.classList.add('open');
      overlay.setAttribute('aria-expanded', 'true');
    }
  }

  document.addEventListener('click', (e) => {
    const btn = e.target.closest('#cart-checkout-btn');
    if (btn) {
      e.preventDefault();
      openCheckout();
    }
  });

  if (chkCloseBtn && chkOverlay) {
    chkCloseBtn.addEventListener('click', () => {
      chkOverlay.classList.remove('open');
      chkOverlay.setAttribute('aria-expanded', 'false');
    });
  }

  if (chkToStep2Btn) {
    chkToStep2Btn.addEventListener('click', () => {
      const name = id('chk-name') ? id('chk-name').value.trim() : '';
      const phone = id('chk-phone') ? id('chk-phone').value.trim() : '';
      const address = id('chk-address') ? id('chk-address').value.trim() : '';
      if (!name || !phone || !address) {
        showToast('Please fill all required address fields.');
        return;
      }
      if (chkStep1) chkStep1.style.display = 'none';
      if (chkStep2) chkStep2.style.display = 'block';
      if (chkPill2) chkPill2.className = 'chk-step active';
    });
  }

  if (chkBackToStep1Btn) {
    chkBackToStep1Btn.addEventListener('click', () => {
      if (chkStep2) chkStep2.style.display = 'none';
      if (chkStep1) chkStep1.style.display = 'block';
      if (chkPill2) chkPill2.className = 'chk-step';
    });
  }

  if (chkPlaceOrderBtn) {
    chkPlaceOrderBtn.addEventListener('click', () => {
      const orderId = `#WV-2026-${Math.floor(1000 + Math.random() * 9000)}`;
      const confOrderIdEl = id('chk-conf-order-id');
      if (confOrderIdEl) confOrderIdEl.textContent = `Order ID: ${orderId}`;

      cartState = [];
      saveCart();
      renderCart();

      if (chkStep2) chkStep2.style.display = 'none';
      if (chkStep3) chkStep3.style.display = 'block';
      if (chkPill3) chkPill3.className = 'chk-step active';

      burstConfetti();
      showToast(`Order ${orderId} confirmed!`);
    });
  }

  if (chkCloseFinalBtn && chkOverlay) {
    chkCloseFinalBtn.addEventListener('click', () => {
      chkOverlay.classList.remove('open');
      chkOverlay.setAttribute('aria-expanded', 'false');
    });
  }

  /* ========================================================================
     20. AR VIRTUAL TRY-ON CAMERA ENGINE
     ======================================================================== */
  const arModal = id('ar-vto-modal');
  const closeArBtn = id('close-ar-vto-btn');
  const arVideo = id('ar-video-feed');
  const arCanvas = id('ar-canvas');
  const arFlipCamBtn = id('ar-flip-cam-btn');
  const arSnapshotBtn = id('ar-snapshot-btn');
  const arDemoToggleBtn = id('ar-demo-toggle-btn');
  const pdpArBtn = id('pdp-ar-btn');
  const qvArBtn = id('qv-ar-btn');

  let arStream = null;
  let arFacingMode = 'user';
  let arDrapeColor = '#6E1423';
  let arDemoMode = false;
  let arAnimId = null;

  function startArCamera() {
    if (arStream) {
      arStream.getTracks().forEach(t => t.stop());
    }

    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia && !arDemoMode) {
      navigator.mediaDevices.getUserMedia({
        video: { facingMode: arFacingMode, width: { ideal: 640 }, height: { ideal: 800 } }
      }).then(stream => {
        arStream = stream;
        if (arVideo) {
          arVideo.srcObject = stream;
          arVideo.play();
        }
        renderArLoop();
      }).catch(err => {
        console.warn('Camera permission denied or unavailable. Switching to AR Model Simulation.', err);
        arDemoMode = true;
        renderArLoop();
      });
    } else {
      arDemoMode = true;
      renderArLoop();
    }
  }

  function stopArCamera() {
    if (arStream) {
      arStream.getTracks().forEach(t => t.stop());
      arStream = null;
    }
    if (arAnimId) cancelAnimationFrame(arAnimId);
  }

  function renderArLoop() {
    if (!arCanvas) return;
    const ctx = arCanvas.getContext('2d');
    arCanvas.width = arCanvas.clientWidth || 540;
    arCanvas.height = arCanvas.clientHeight || 600;

    let time = 0;
    function loop() {
      time += 0.03;
      ctx.clearRect(0, 0, arCanvas.width, arCanvas.height);

      const w = arCanvas.width;
      const h = arCanvas.height;

      if (arDemoMode) {
        ctx.fillStyle = '#180B10';
        ctx.fillRect(0, 0, w, h);

        ctx.fillStyle = '#2A141C';
        ctx.beginPath();
        ctx.arc(w / 2, h * 0.28, w * 0.12, 0, Math.PI * 2);
        ctx.fill();

        ctx.beginPath();
        ctx.moveTo(w * 0.25, h * 0.55);
        ctx.lineTo(w * 0.75, h * 0.55);
        ctx.lineTo(w * 0.65, h * 0.95);
        ctx.lineTo(w * 0.35, h * 0.95);
        ctx.closePath();
        ctx.fill();
      }

      ctx.save();
      ctx.globalAlpha = 0.68;
      ctx.fillStyle = arDrapeColor;

      ctx.beginPath();
      ctx.moveTo(w * 0.22, h * 0.44 + Math.sin(time) * 4);
      ctx.quadraticCurveTo(w * 0.45, h * 0.38, w * 0.78, h * 0.44);
      ctx.quadraticCurveTo(w * 0.68, h * 0.92, w * 0.30, h * 0.92);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = '#C08A2E';
      ctx.lineWidth = 6;
      ctx.stroke();

      ctx.fillStyle = '#E4C989';
      ctx.globalAlpha = 0.85;
      for (let i = 0; i < 8; i++) {
        const sx = w * 0.35 + (i * 24) % (w * 0.35);
        const sy = h * 0.50 + (i * 35) % (h * 0.35) + Math.sin(time + i) * 3;
        ctx.beginPath();
        ctx.arc(sx, sy, 3, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();

      arAnimId = requestAnimationFrame(loop);
    }
    loop();
  }

  function openArModal(sareeTitle) {
    if (arModal) {
      arModal.classList.add('open');
      arModal.setAttribute('aria-expanded', 'true');
    }
    const titleEl = id('ar-vto-saree-title');
    if (titleEl && sareeTitle) titleEl.textContent = `${sareeTitle} — AR Try-On`;
    startArCamera();
  }

  if (pdpArBtn) {
    pdpArBtn.addEventListener('click', () => {
      const title = document.querySelector('.product-info h1') ? document.querySelector('.product-info h1').textContent.trim() : 'Maroon Temple Silk';
      openArModal(title);
    });
  }

  if (qvArBtn) {
    qvArBtn.addEventListener('click', () => {
      const title = qvTitle ? qvTitle.textContent.trim() : 'Maroon Temple Silk';
      openArModal(title);
    });
  }

  if (closeArBtn && arModal) {
    closeArBtn.addEventListener('click', () => {
      arModal.classList.remove('open');
      arModal.setAttribute('aria-expanded', 'false');
      stopArCamera();
    });
  }

  if (arFlipCamBtn) {
    arFlipCamBtn.addEventListener('click', () => {
      arFacingMode = arFacingMode === 'user' ? 'environment' : 'user';
      startArCamera();
    });
  }

  if (arDemoToggleBtn) {
    arDemoToggleBtn.addEventListener('click', () => {
      arDemoMode = !arDemoMode;
      startArCamera();
      showToast(arDemoMode ? 'Switched to Virtual Model Simulation' : 'Switched to Live Camera Stream');
    });
  }

  if (arSnapshotBtn) {
    arSnapshotBtn.addEventListener('click', () => {
      burstConfetti();
      showToast('Snapshot Saved to Photos! ✨');
    });
  }

  document.querySelectorAll('#ar-swatch-bar .swatch').forEach(sw => {
    sw.addEventListener('click', () => {
      document.querySelectorAll('#ar-swatch-bar .swatch').forEach(s => s.classList.remove('active'));
      sw.classList.add('active');
      if (sw.dataset.arColor) arDrapeColor = sw.dataset.arColor;
    });
  });

  /* ========================================================================
     21. ADMIN DASHBOARD ENGINE & CATALOG PERSISTENCE
     ======================================================================== */
  const adminNavLinks = document.querySelectorAll('#admin-nav a[data-tab]');
  const adminTabs = document.querySelectorAll('.admin-panel-tab');
  const adminTitle = id('admin-page-title');

  if (adminNavLinks && adminTabs) {
    adminNavLinks.forEach(link => {
      link.addEventListener('click', (e) => {
        e.preventDefault();
        const tabName = link.dataset.tab;
        adminNavLinks.forEach(l => l.classList.remove('active'));
        link.classList.add('active');

        adminTabs.forEach(t => {
          t.classList.toggle('active', t.id === `tab-${tabName}`);
        });

        if (adminTitle) {
          adminTitle.textContent = link.textContent.trim();
        }
      });
    });
  }

  const addSareeBtn = id('add-saree-btn');
  const addSareeModal = id('add-saree-modal');
  const closeAddSareeBtn = id('close-add-saree');
  const addSareeForm = id('add-saree-form');
  const adminTbody = id('admin-products-tbody');

  function renderAdminProductsTable() {
    if (!adminTbody) return;
    adminTbody.innerHTML = '';
    masterCatalog.forEach((saree) => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td class="prod-name-cell"><img class="prod-thumb" src="${safeImgUrl(saree.img)}" alt="${escapeHTML(saree.title)}" loading="lazy"> <a href="product.html?id=${encodeURIComponent(saree.id)}" style="color:inherit; font-weight:600;">${escapeHTML(saree.title)}</a></td>
        <td>${escapeHTML(saree.region.split(',')[0])}</td>
        <td>₹${Number(saree.price || 0).toLocaleString('en-IN')}</td>
        <td>15 in stock</td>
        <td><span class="pill paid">Active</span></td>
        <td style="text-align:right;">
          <button class="cart-item-remove" data-admin-action="delete" data-id="${escapeHTML(saree.id)}" style="color:var(--maroon); font-size:12px; font-weight:600; cursor:pointer; background:none; border:none; padding:4px 8px;">Delete</button>
        </td>
      `;
      adminTbody.appendChild(tr);
    });
  }
  renderAdminProductsTable();

  if (addSareeBtn && addSareeModal) {
    addSareeBtn.addEventListener('click', () => {
      addSareeModal.classList.add('open');
      addSareeModal.setAttribute('aria-expanded', 'true');
    });
  }
  if (closeAddSareeBtn && addSareeModal) {
    closeAddSareeBtn.addEventListener('click', () => {
      addSareeModal.classList.remove('open');
      addSareeModal.setAttribute('aria-expanded', 'false');
    });
  }

  if (addSareeForm) {
    addSareeForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const title = id('new-saree-title') ? id('new-saree-title').value.trim() : 'Custom Saree';
      const region = id('new-saree-region') ? id('new-saree-region').value : 'Kanchipuram';
      const price = id('new-saree-price') ? parseInt(id('new-saree-price').value.replace(/[^0-9]/g, '')) || 24500 : 24500;
      const oldPrice = id('new-saree-oldprice') ? parseInt(id('new-saree-oldprice').value.replace(/[^0-9]/g, '')) || 29000 : 29000;
      const img = id('new-saree-img') ? id('new-saree-img').value : 'images/scarlet_red.jpg';

      const newId = title.toLowerCase().replace(/[^a-z0-9]/g, '_');
      const newSaree = {
        id: newId,
        title: title,
        price: price,
        oldPrice: oldPrice,
        region: `${region}, India`,
        category: region.toLowerCase(),
        occasion: 'bridal',
        img: img,
        desc: `Handcrafted ${title} handloomed in ${region} using pure silk threads and gold zari borders.`,
        fabricCare: '100% pure silk. Dry clean only.',
        hexColor: '#8A2233',
        swatches: [{ name: title, hex: '#8A2233', img: img }]
      };

      masterCatalog.push(newSaree);
      saveCatalog();
      renderAdminProductsTable();

      showToast(`Added "${title}" to Catalog!`);
      if (addSareeModal) addSareeModal.classList.remove('open');
    });
  }

  if (adminTbody) {
    adminTbody.addEventListener('click', (e) => {
      const delBtn = e.target.closest('[data-admin-action="delete"]');
      if (!delBtn) return;
      const sId = delBtn.dataset.id;
      const idx = masterCatalog.findIndex(s => s.id === sId);
      if (idx >= 0) {
        const deletedTitle = masterCatalog[idx].title;
        masterCatalog.splice(idx, 1);
        saveCatalog();
        renderAdminProductsTable();
        showToast(`Deleted "${deletedTitle}" from Catalog.`);
      }
    });
  }

  /* ==================== 22. GLOBAL ACCESSIBILITY & ESC KEY ==================== */
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      document.querySelectorAll('.cart-drawer-overlay, .wishlist-drawer-overlay, .search-modal-overlay, .occasion-drawer-overlay, .modal-overlay, .checkout-modal-overlay, .ar-vto-modal-overlay, .mobile-drawer').forEach(el => {
        el.classList.remove('open');
        el.setAttribute('aria-expanded', 'false');
      });
      stopArCamera();
    }
  });

  /* ========================================================================
     23. AUTHENTICATION & ROLE-BASED ACCESS CONTROL (RBAC) ENGINE
     ======================================================================== */
  const navAdminItem = id('nav-admin-item');
  const mobileAdminLink = id('mobile-admin-link');
  const userNameDisplay = id('user-name-display');
  const userRoleBadge = id('user-role-badge');
  const userSignoutBtn = id('user-signout-btn');
  const userSigninModalBtn = id('user-signin-modal-btn');
  const openAuthBtn = id('open-auth-btn');
  const authModal = id('auth-modal');
  const closeAuthModalBtn = id('close-auth-modal');
  const authTabSignin = id('auth-tab-signin');
  const authTabRegister = id('auth-tab-register');
  const signinForm = id('signin-form');
  const registerForm = id('register-form');
  const quickLoginAdmin = id('quick-login-admin');
  const quickLoginUser = id('quick-login-user');
  const adminDeniedModal = id('admin-access-denied-modal');
  const adminDeniedLoginBtn = id('admin-denied-login-btn');
  const adminShellEl = id('admin-shell');

  function updateHeaderAuthState() {
    currentUser = getStorageItem('WEAVEVERSE_CURRENT_USER', null);
    const isAdmin = currentUser && currentUser.role === 'admin';

    if (navAdminItem) navAdminItem.style.display = isAdmin ? 'block' : 'none';
    if (mobileAdminLink) mobileAdminLink.style.display = isAdmin ? 'block' : 'none';

    if (userNameDisplay) userNameDisplay.textContent = currentUser ? currentUser.name : 'Guest User';
    if (userRoleBadge) {
      if (currentUser) {
        userRoleBadge.textContent = currentUser.role === 'admin' ? 'Role: Administrator' : 'Role: Standard User';
        userRoleBadge.style.color = currentUser.role === 'admin' ? 'var(--maroon-deep)' : 'var(--gold)';
      } else {
        userRoleBadge.textContent = 'Role: Guest';
        userRoleBadge.style.color = 'var(--brown-soft)';
      }
    }

    if (userSignoutBtn) userSignoutBtn.style.display = currentUser ? 'block' : 'none';
    if (userSigninModalBtn) userSigninModalBtn.style.display = currentUser ? 'none' : 'block';

    const adminUserLabel = id('admin-current-user-label');
    if (adminUserLabel && currentUser) {
      adminUserLabel.textContent = `${currentUser.name} (${currentUser.role})`;
    }
  }

  function checkAdminAccess() {
    if (!adminShellEl) return;
    currentUser = getStorageItem('WEAVEVERSE_CURRENT_USER', null);

    if (!currentUser || currentUser.role !== 'admin') {
      adminShellEl.style.display = 'none';
      if (adminDeniedModal) {
        adminDeniedModal.classList.add('open');
        adminDeniedModal.setAttribute('aria-expanded', 'true');
      }
    } else {
      adminShellEl.style.display = 'grid';
      if (adminDeniedModal) {
        adminDeniedModal.classList.remove('open');
        adminDeniedModal.setAttribute('aria-expanded', 'false');
      }
    }
  }

  // Initial Auth Check
  updateHeaderAuthState();
  checkAdminAccess();

  // Auth Navigation via Global Delegation (always route to Firebase login.html)
  document.addEventListener('click', (e) => {
    const trigger = e.target.closest('#user-signin-modal-btn, #admin-denied-login-btn');
    if (trigger) {
      e.preventDefault();
      window.location.href = 'login.html';
      return;
    }

    const accountIcon = e.target.closest('#open-auth-btn');
    if (accountIcon) {
      e.preventDefault();
      const dropdown = document.getElementById('user-dropdown-menu');
      if (dropdown && window.matchMedia('(hover: none)').matches) {
        dropdown.style.opacity = dropdown.style.opacity === '1' ? '' : '1';
        dropdown.style.visibility = dropdown.style.visibility === 'visible' ? '' : 'visible';
        dropdown.style.pointerEvents = dropdown.style.pointerEvents === 'auto' ? '' : 'auto';
      } else {
        window.location.href = 'login.html';
      }
      return;
    }

    const closeBtn = e.target.closest('#close-auth-modal');
    if (closeBtn) {
      e.preventDefault();
      const modal = document.getElementById('auth-modal');
      if (modal) {
        modal.classList.remove('open');
        modal.setAttribute('aria-expanded', 'false');
      }
    }
  });

  // Auth Tabs Toggle
  if (authTabSignin && authTabRegister) {
    authTabSignin.addEventListener('click', () => {
      authTabSignin.classList.add('active');
      authTabRegister.classList.remove('active');
      if (signinForm) signinForm.style.display = 'flex';
      if (registerForm) registerForm.style.display = 'none';
    });
    authTabRegister.addEventListener('click', () => {
      authTabRegister.classList.add('active');
      authTabSignin.classList.remove('active');
      if (registerForm) registerForm.style.display = 'flex';
      if (signinForm) signinForm.style.display = 'none';
    });
  }

  // Sign In Form Submit
  if (signinForm) {
    signinForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const email = id('signin-email') ? id('signin-email').value.trim() : '';
      const password = id('signin-password') ? id('signin-password').value.trim() : '';

      usersList = getStorageItem('WEAVEVERSE_USERS', defaultUsers);
      const user = usersList.find(u => u.email.toLowerCase() === email.toLowerCase() && u.password === password);

      if (!user) {
        showToast('Invalid email or password.');
        return;
      }

      currentUser = user;
      saveCurrentUser();
      updateHeaderAuthState();
      checkAdminAccess();
      if (authModal) authModal.classList.remove('open');

      showToast(`Welcome back, ${user.name}! (${user.role.toUpperCase()}) ✨`);
      burstConfetti();
    });
  }

  // Register Form Submit (Default Role: 'user')
  if (registerForm) {
    registerForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const name = id('reg-name') ? id('reg-name').value.trim() : 'User';
      const email = id('reg-email') ? id('reg-email').value.trim() : '';
      const password = id('reg-password') ? id('reg-password').value.trim() : '';

      usersList = getStorageItem('WEAVEVERSE_USERS', defaultUsers);
      const existing = usersList.find(u => u.email.toLowerCase() === email.toLowerCase());

      if (existing) {
        showToast('An account with this email already exists.');
        return;
      }

      const newUser = {
        id: `usr_${Date.now()}`,
        name: name,
        email: email,
        password: password,
        role: 'user', // DEFAULT ROLE IS USER
        orders: 0
      };

      usersList.push(newUser);
      saveUsers();

      currentUser = newUser;
      saveCurrentUser();
      updateHeaderAuthState();
      checkAdminAccess();
      if (authModal) authModal.classList.remove('open');

      showToast(`Registered successfully! Role: USER ✨`);
      burstConfetti();
    });
  }

  // Legacy quick-demo auth bypasses removed — authentication is enforced via Firebase Auth.

  // Mandatory Firebase Auth gate & profile sync across all pages
  onAuthStateChanged(auth, async (fbUser) => {
    if (!fbUser) {
      currentUser = null;
      saveCurrentUser();
      if (!isLoginPage) {
        window.location.replace('login.html');
        return;
      }
      authAllowed = true;
      updateHeaderAuthState();
      tryHideLoader();
      return;
    }

    try {
      currentUser = await syncUserProfile(fbUser);
    } catch (err) {
      console.warn('Auth profile sync warning:', err);
      currentUser = {
        id: fbUser.uid,
        name: fbUser.displayName || fbUser.email?.split('@')[0] || 'User',
        email: fbUser.email || '',
        role: 'user',
        orders: 0
      };
    }
    saveCurrentUser();

    if (isLoginPage) {
      if (deferLoginRedirect) return;
      window.location.replace(currentUser.role === 'admin' ? 'admin.html' : 'index.html');
      return;
    }

    authAllowed = true;
    updateHeaderAuthState();
    checkAdminAccess();
    tryHideLoader();
  });

  // Sync Mobile Drawer Profile & Logout button with header auth state
  const mobileUserName = id('mobile-user-name');
  const mobileUserRole = id('mobile-user-role');
  const mobileSigninBtn = id('mobile-signin-btn');
  const mobileSignoutBtn = id('mobile-signout-btn');

  function syncMobileAccountUI() {
    if (!mobileUserName || !mobileUserRole) return;
    if (currentUser) {
      mobileUserName.textContent = currentUser.name || 'User';
      mobileUserRole.textContent = currentUser.email || (currentUser.role === 'admin' ? 'Admin' : 'Member');
      if (mobileSigninBtn) mobileSigninBtn.style.display = 'none';
      if (mobileSignoutBtn) mobileSignoutBtn.style.display = 'block';
    } else {
      mobileUserName.textContent = 'Guest User';
      mobileUserRole.textContent = 'Profile';
      if (mobileSigninBtn) mobileSigninBtn.style.display = 'block';
      if (mobileSignoutBtn) mobileSignoutBtn.style.display = 'none';
    }
  }
  syncMobileAccountUI();

  if (mobileSignoutBtn) {
    mobileSignoutBtn.addEventListener('click', async () => {
      try {
        await signOut(auth);
      } catch (err) {
        console.warn('Mobile sign out warning:', err);
      }
      currentUser = null;
      saveCurrentUser();
      showToast('Signed out successfully.');
      window.location.replace('login.html');
    });
  }

  // Keep mobile account UI synced whenever header auth text updates
  if (id('user-name-display')) {
    new MutationObserver(syncMobileAccountUI).observe(id('user-name-display'), {
      childList: true,
      characterData: true,
      subtree: true
    });
  }

  // Sign Out Handler (Firebase Auth -> redirect to login.html)
  if (userSignoutBtn) {
    userSignoutBtn.addEventListener('click', async () => {
      try {
        await signOut(auth);
      } catch (err) {
        console.warn('Sign out warning:', err);
      }
      currentUser = null;
      saveCurrentUser();
      showToast('Signed out successfully.');
      window.location.replace('login.html');
    });
  }

  /* ========================================================================
     24. ADMIN USER MANAGEMENT & ROLE PROMOTION / DEMOTION
     ======================================================================== */
  const adminUsersTbody = id('admin-users-tbody');

  function renderAdminUsersTable() {
    if (!adminUsersTbody) return;
    usersList = getStorageItem('WEAVEVERSE_USERS', defaultUsers);
    adminUsersTbody.innerHTML = '';

    usersList.forEach(u => {
      const tr = document.createElement('tr');
      const isAdmin = u.role === 'admin';
      const isRootAdmin = u.email === 'admin@weaveverse.com';

      tr.innerHTML = `
        <td>
          <div style="font-weight:600; color:var(--maroon-deep);">${escapeHTML(u.name)}</div>
          <div style="font-size:11px; color:var(--brown-soft);">${escapeHTML(u.email)}</div>
        </td>
        <td>
          <span class="pill ${isAdmin ? 'admin' : 'user'}">${escapeHTML(u.role.toUpperCase())}</span>
        </td>
        <td>${Number(u.orders || 0)} orders</td>
        <td style="text-align:right;">
          ${!isAdmin ? `
            <button class="btn btn-solid" data-user-action="promote" data-id="${escapeHTML(u.id)}" style="font-size:11px; padding:6px 12px;">Grant Admin Access</button>
          ` : `
            <button class="cart-item-remove" data-user-action="revoke" data-id="${escapeHTML(u.id)}" ${isRootAdmin ? 'disabled style="opacity:0.3; cursor:not-allowed;"' : 'style="color:var(--maroon); font-size:12px; font-weight:600;"'}>
              ${isRootAdmin ? 'Primary Admin' : 'Remove Admin Access'}
            </button>
          `}
        </td>
      `;
      adminUsersTbody.appendChild(tr);
    });
  }
  renderAdminUsersTable();

  if (adminUsersTbody) {
    adminUsersTbody.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-user-action]');
      if (!btn || btn.disabled) return;

      const action = btn.dataset.userAction;
      const uId = btn.dataset.id;
      usersList = getStorageItem('WEAVEVERSE_USERS', defaultUsers);
      const targetUser = usersList.find(u => u.id === uId);

      if (!targetUser) return;

      if (action === 'promote') {
        targetUser.role = 'admin';
        saveUsers();
        renderAdminUsersTable();

        if (currentUser && currentUser.id === targetUser.id) {
          currentUser.role = 'admin';
          saveCurrentUser();
          updateHeaderAuthState();
        }

        showToast(`Promoted "${targetUser.name}" to Administrator! ✨`);
        burstConfetti();
      } else if (action === 'revoke') {
        if (targetUser.email === 'admin@weaveverse.com') {
          showToast('Cannot revoke Primary Administrator privileges.');
          return;
        }

        targetUser.role = 'user';
        saveUsers();
        renderAdminUsersTable();

        if (currentUser && currentUser.id === targetUser.id) {
          currentUser.role = 'user';
          saveCurrentUser();
          updateHeaderAuthState();
          checkAdminAccess();
        }

        showToast(`Revoked Admin privileges from "${targetUser.name}".`);
      }
    });
  }

  /* ========================================================================
     25. STANDALONE LOGIN PAGE CONTROLLER (login.html)
     ======================================================================== */
  function initLoginPage() {
    const loginCard = document.querySelector('.login-card');
    if (!loginCard) return;

    const tabSignin = id('auth-tab-signin-page');
    const tabRegister = id('auth-tab-register-page');
    const formSignin = id('signin-page-form');
    const formRegister = id('register-page-form');
    const heading = id('login-heading');
    const subheading = id('login-subheading');

    if (tabSignin && tabRegister) {
      tabSignin.addEventListener('click', () => {
        tabSignin.classList.add('active');
        tabRegister.classList.remove('active');
        if (formSignin) formSignin.style.display = 'flex';
        if (formRegister) formRegister.style.display = 'none';
        if (heading) heading.textContent = 'Welcome Back';
        if (subheading) subheading.textContent = 'Sign in to access your saved sarees, bag, and account preferences';
      });

      tabRegister.addEventListener('click', () => {
        tabRegister.classList.add('active');
        tabSignin.classList.remove('active');
        if (formRegister) formRegister.style.display = 'flex';
        if (formSignin) formSignin.style.display = 'none';
        if (heading) heading.textContent = 'Create Account';
        if (subheading) subheading.textContent = 'Join WeaveVerse to explore exclusive handloom heritage collections';
      });
    }

    // Page Sign In Form Submit (Firebase Email/Password)
    if (formSignin) {
      formSignin.addEventListener('submit', async (e) => {
        e.preventDefault();
        const email = id('page-signin-email') ? id('page-signin-email').value.trim() : '';
        const password = id('page-signin-password') ? id('page-signin-password').value : '';

        try {
          const cred = await signInWithEmailAndPassword(auth, email, password);
          currentUser = await syncUserProfile(cred.user);
          saveCurrentUser();
          showToast(`Welcome back, ${currentUser.name}!`);
          setTimeout(() => {
            window.location.href = currentUser.role === 'admin' ? 'admin.html' : 'index.html';
          }, 500);
        } catch (err) {
          console.warn('Sign in failed:', err.code || err.message);
          showToast(err.code === 'auth/invalid-credential'
            ? 'Invalid email or password.'
            : 'Unable to sign in. Please check your credentials.');
        }
      });
    }

    // Page Register Form Submit (Firebase Email/Password -> role: 'user')
    if (formRegister) {
      formRegister.addEventListener('submit', async (e) => {
        e.preventDefault();
        const name = id('page-reg-name') ? id('page-reg-name').value.trim() : 'User';
        const email = id('page-reg-email') ? id('page-reg-email').value.trim() : '';
        const password = id('page-reg-password') ? id('page-reg-password').value : '';

        if (password.length < 8) {
          showToast('Password must be at least 8 characters long.');
          return;
        }

        try {
          const cred = await createUserWithEmailAndPassword(auth, email, password);
          await updateProfile(cred.user, { displayName: name });
          currentUser = await syncUserProfile(cred.user, name);
          saveCurrentUser();
          showToast('Account created successfully!');
          setTimeout(() => {
            window.location.href = 'index.html';
          }, 500);
        } catch (err) {
          console.warn('Registration failed:', err.code || err.message);
          showToast(err.code === 'auth/email-already-in-use'
            ? 'An account with this email already exists.'
            : 'Could not create account. Please try again.');
        }
      });
    }

    // Google 3D Authentication Animation Overlay controller (Laptop & Mobile)
    const gaOverlay = id('google-auth-overlay');
    const gaTitle = id('ga-status-title');
    const gaSub = id('ga-status-sub');

    function showGoogleAuthOverlay(mode, titleText, subText) {
      if (!gaOverlay) return;
      gaOverlay.setAttribute('aria-hidden', 'false');
      gaOverlay.classList.add('active');
      if (mode === 'success') {
        gaOverlay.classList.add('is-success');
      } else {
        gaOverlay.classList.remove('is-success');
      }
      if (gaTitle && titleText) gaTitle.textContent = titleText;
      if (gaSub && subText) gaSub.textContent = subText;
    }

    function hideGoogleAuthOverlay() {
      if (!gaOverlay) return;
      gaOverlay.classList.remove('active', 'is-success');
      gaOverlay.setAttribute('aria-hidden', 'true');
    }

    let finishGoogleStarted = false;
    let redirectTimer = null;

    // Reset overlay if browser restores login.html from bfcache (mobile/laptop Back button)
    window.addEventListener('pageshow', () => {
      finishGoogleStarted = false;
      deferLoginRedirect = false;
      if (redirectTimer) {
        clearTimeout(redirectTimer);
        redirectTimer = null;
      }
      hideGoogleAuthOverlay();
      const gBtn = id('page-google-signin-btn');
      if (gBtn) gBtn.disabled = false;
    });

    function navigateAfterGoogle(target) {
      if (redirectTimer) {
        clearTimeout(redirectTimer);
        redirectTimer = null;
      }
      window.location.replace(target);
    }

    function finishGoogleLoginSuccess(user) {
      if (finishGoogleStarted) return;
      finishGoogleStarted = true;
      deferLoginRedirect = true;
      const target = user.role === 'admin' ? 'admin.html' : 'index.html';

      // Allow tapping/clicking the overlay to enter immediately
      if (gaOverlay) {
        gaOverlay.style.cursor = 'pointer';
        gaOverlay.onclick = () => navigateAfterGoogle(target);
      }

      // Stage 1: orbiting Google 3D loader (650ms)
      showGoogleAuthOverlay(
        'loading',
        `Welcome, ${user.name}!`,
        'Preparing your WeaveVerse experience…'
      );

      // Stage 2: emerald checkmark celebration (950ms)
      setTimeout(() => {
        showGoogleAuthOverlay(
          'success',
          `Welcome, ${user.name}!`,
          'Signed in securely with Google.'
        );
        showToast(`Welcome, ${user.name}!`);
      }, 650);

      // Guaranteed redirect using replace() so it never gets stuck on login.html
      redirectTimer = setTimeout(() => {
        navigateAfterGoogle(target);
      }, 1600);
    }

    // Handle returning Google redirect sign-in (fallback when popup is blocked)
    getRedirectResult(auth)
      .then(async (cred) => {
        if (cred && cred.user) {
          deferLoginRedirect = true;
          currentUser = await syncUserProfile(cred.user);
          saveCurrentUser();
          finishGoogleLoginSuccess(currentUser);
        }
      })
      .catch((err) => {
        deferLoginRedirect = false;
        hideGoogleAuthOverlay();
        console.warn('Google redirect sign-in failed:', err.code || err.message);
        if (err && err.code) {
          showToast(`Google sign-in failed (${err.code}).`);
        }
      });

    // Google Sign-In Button
    const pageGoogleBtn = id('page-google-signin-btn');
    if (pageGoogleBtn) {
      pageGoogleBtn.addEventListener('click', async () => {
        const origHtml = pageGoogleBtn.innerHTML;
        pageGoogleBtn.disabled = true;
        deferLoginRedirect = true;
        try {
          const cred = await signInWithPopup(auth, googleProvider);
          currentUser = await syncUserProfile(cred.user);
          saveCurrentUser();
          finishGoogleLoginSuccess(currentUser);
        } catch (err) {
          deferLoginRedirect = false;
          const code = err?.code || '';
          console.warn('Google sign-in failed:', code, err?.message);
          if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
            showToast('Popup blocked — redirecting to Google Sign-In...');
            try {
              await signInWithRedirect(auth, googleProvider);
              return;
            } catch (redirectErr) {
              console.warn('Google redirect fallback failed:', redirectErr?.code || redirectErr?.message);
              showToast(`Google sign-in failed (${redirectErr?.code || 'redirect-error'}).`);
            }
          } else {
            hideGoogleAuthOverlay();
            if (code === 'auth/unauthorized-domain') {
              showToast(`Add "${window.location.hostname}" to Firebase Authorized Domains.`);
            } else if (code === 'auth/operation-not-allowed') {
              showToast('Enable Google Sign-In in Firebase Console → Authentication → Sign-in method.');
            } else if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
              showToast('Google sign-in popup was closed.');
            } else {
              showToast(`Google sign-in failed${code ? ` (${code})` : ''}.`);
            }
          }
          pageGoogleBtn.disabled = false;
          pageGoogleBtn.innerHTML = origHtml;
        }
      });
    }
  }
  initLoginPage();

  // Newsletter form submission saved to Firestore (with styled toast feedback)
  const newsletterForm = id('newsletter-form');
  if (newsletterForm) {
    newsletterForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const input = newsletterForm.querySelector('input[type="email"]');
      const email = input ? input.value.trim().toLowerCase() : '';
      if (!email) return;
      try {
        await addDoc(collection(db, 'newsletter'), {
          email,
          createdAt: serverTimestamp()
        });
        if (input) input.value = '';
        showToast('Thank you for subscribing to the WeaveVerse Heritage Guild.');
      } catch (err) {
        console.warn('Newsletter save failed:', err.code || err.message);
        showToast('Could not subscribe right now. Please try again.');
      }
    });
  }

  /* ==================== 26. 3D GOLD NAV & SITE-WIDE ICON SYSTEM ==================== */
  function init3DNavIcons() {
    const iconDefs = {
      collections: `
        <path d="M12 2.5L21 7.2L12 11.9L3 7.2L12 2.5Z" fill="url(#wvGoldTop)" stroke="url(#wvGoldEdge)" stroke-width="0.6"/>
        <path d="M3 11.8L12 16.5L21 11.8" fill="none" stroke="url(#wvGoldSide)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M3 16.2L12 20.9L21 16.2" fill="none" stroke="url(#wvGoldDark)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M12 2.5L21 7.2L12 11.9V2.5Z" fill="url(#wvGoldShine)" opacity="0.55"/>
      `,
      sarees: `
        <path d="M6 3.5C9.5 2.5 14.5 2.5 18 3.5L20 19.5C15.5 21 8.5 21 4 19.5L6 3.5Z" fill="url(#wvGoldSide)" stroke="url(#wvGoldEdge)" stroke-width="0.6"/>
        <path d="M7.5 4.2C10.5 3.4 13.5 3.4 16.5 4.2L15 19.8C12 20.4 9.5 20.2 7 19.6L7.5 4.2Z" fill="url(#wvGoldTop)"/>
        <path d="M4.6 15.8C9.2 17.2 14.8 17.2 19.4 15.8" stroke="url(#wvMaroonAccent)" stroke-width="1.6" fill="none"/>
        <path d="M4.2 18.2C9 19.6 15 19.6 19.8 18.2" stroke="url(#wvGoldEdge)" stroke-width="1.1" fill="none"/>
      `,
      bridal: `
        <path d="M12 2L20.5 6.8V16.4L12 21.2L3.5 16.4V6.8L12 2Z" fill="url(#wvGoldDark)" opacity="0.9"/>
        <path d="M12 2L20.5 6.8L12 11.6L3.5 6.8L12 2Z" fill="url(#wvGoldTop)"/>
        <path d="M12 11.6L20.5 6.8V16.4L12 21.2V11.6Z" fill="url(#wvGoldSide)"/>
        <path d="M12 11.6L3.5 6.8V16.4L12 21.2V11.6Z" fill="url(#wvGoldDark)"/>
        <path d="M12 2L20.5 6.8L12 11.6V2Z" fill="url(#wvGoldShine)" opacity="0.5"/>
      `,
      occasion: `
        <path d="M12 2.2C13.6 7.4 16.6 10.4 21.8 12C16.6 13.6 13.6 16.6 12 21.8C10.4 16.6 7.4 13.6 2.2 12C7.4 10.4 10.4 7.4 12 2.2Z" fill="url(#wvGoldTop)" stroke="url(#wvGoldEdge)" stroke-width="0.6"/>
        <path d="M12 2.2C13.6 7.4 16.6 10.4 21.8 12L12 12V2.2Z" fill="url(#wvGoldShine)" opacity="0.6"/>
        <path d="M12 12L21.8 12C16.6 13.6 13.6 16.6 12 21.8V12Z" fill="url(#wvGoldSide)" opacity="0.85"/>
        <circle cx="12" cy="12" r="2.2" fill="#FFF7DC"/>
      `,
      artisans: `
        <path d="M12 2.5C15.8 5.2 18.8 8.8 19.5 13.2L12 21.5L4.5 13.2C5.2 8.8 8.2 5.2 12 2.5Z" fill="url(#wvGoldSide)" stroke="url(#wvGoldEdge)" stroke-width="0.6"/>
        <path d="M12 2.5C15.8 5.2 18.8 8.8 19.5 13.2L12 12.2V2.5Z" fill="url(#wvGoldTop)"/>
        <ellipse cx="12" cy="11.8" rx="3.3" ry="5.2" fill="url(#wvMaroonAccent)" stroke="url(#wvGoldTop)" stroke-width="0.9"/>
        <circle cx="12" cy="11.8" r="1.3" fill="#FFF2C4"/>
      `,
      reviews: `
        <path d="M12 2.2L14.9 8.2L21.5 9.1L16.7 13.7L17.9 20.3L12 17.2L6.1 20.3L7.3 13.7L2.5 9.1L9.1 8.2L12 2.2Z" fill="url(#wvGoldSide)" stroke="url(#wvGoldEdge)" stroke-width="0.5"/>
        <path d="M12 2.2L14.9 8.2L21.5 9.1L12 12V2.2Z" fill="url(#wvGoldTop)"/>
        <path d="M12 2.2L9.1 8.2L2.5 9.1L12 12V2.2Z" fill="url(#wvGoldShine)" opacity="0.65"/>
        <path d="M12 12L17.9 20.3L12 17.2V12Z" fill="url(#wvGoldDark)"/>
      `,
      contact: `
        <rect x="2.5" y="5" width="19" height="14" rx="2.4" fill="url(#wvGoldSide)" stroke="url(#wvGoldEdge)" stroke-width="0.6"/>
        <path d="M3 6.2L12 13.2L21 6.2" fill="url(#wvGoldTop)" stroke="url(#wvGoldEdge)" stroke-width="0.6"/>
        <path d="M3 18L9.6 11.6M21 18L14.4 11.6" stroke="url(#wvGoldDark)" stroke-width="1.1"/>
        <circle cx="12" cy="12.6" r="2.1" fill="url(#wvMaroonAccent)" stroke="#FFF2C4" stroke-width="0.6"/>
      `,
      admin: `
        <path d="M12 2.2L20 5.5V11.6C20 16.5 16.5 20.2 12 21.8C7.5 20.2 4 16.5 4 11.6V5.5L12 2.2Z" fill="url(#wvGoldSide)" stroke="url(#wvGoldEdge)" stroke-width="0.6"/>
        <path d="M12 2.2L20 5.5V11.6C20 16.5 16.5 20.2 12 21.8V2.2Z" fill="url(#wvGoldDark)" opacity="0.6"/>
        <path d="M12 4.5L17.5 6.8V11.4C17.5 15 15.1 17.9 12 19.2V4.5Z" fill="url(#wvGoldTop)" opacity="0.45"/>
        <path d="M9 12.2L11.2 14.4L15.4 9.6" fill="none" stroke="#FFF7DC" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
      `
    };

    // Inject shared SVG gradient definitions once into document
    if (!document.getElementById('wv-3d-icon-defs')) {
      const defsSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      defsSvg.setAttribute('id', 'wv-3d-icon-defs');
      defsSvg.setAttribute('aria-hidden', 'true');
      defsSvg.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden;pointer-events:none;';
      defsSvg.innerHTML = `
        <defs>
          <linearGradient id="wvGoldTop" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#FFF5D1"/>
            <stop offset="45%" stop-color="#E8BE67"/>
            <stop offset="100%" stop-color="#C08A2E"/>
          </linearGradient>
          <linearGradient id="wvGoldSide" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="#E4C171"/>
            <stop offset="55%" stop-color="#B98227"/>
            <stop offset="100%" stop-color="#7B4E11"/>
          </linearGradient>
          <linearGradient id="wvGoldDark" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#9E6C1D"/>
            <stop offset="100%" stop-color="#533208"/>
          </linearGradient>
          <linearGradient id="wvGoldEdge" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#FFF2C4"/>
            <stop offset="100%" stop-color="#6B420D"/>
          </linearGradient>
          <linearGradient id="wvGoldShine" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="#FFFFFF"/>
            <stop offset="100%" stop-color="#FFFFFF" stop-opacity="0"/>
          </linearGradient>
          <linearGradient id="wvMaroonAccent" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#A6283E"/>
            <stop offset="100%" stop-color="#430B14"/>
          </linearGradient>
        </defs>
      `;
      document.body.prepend(defsSvg);
    }

    function detectIconKey(link) {
      const text = (link.textContent || '').toLowerCase();
      const href = (link.getAttribute('href') || '').toLowerCase();
      if (text.includes('collection') || href.includes('#collections')) return 'collections';
      if (text.includes('saree') || href.includes('#trending')) return 'sarees';
      if (text.includes('bridal') || href.includes('#bridal')) return 'bridal';
      if (text.includes('occasion') || href.includes('#occasion')) return 'occasion';
      if (text.includes('artisan') || href.includes('#artisans')) return 'artisans';
      if (text.includes('review') || href.includes('#reviews')) return 'reviews';
      if (text.includes('contact') || href.includes('contact.html')) return 'contact';
      if (text.includes('admin') || href.includes('admin.html')) return 'admin';
      return null;
    }

    document.querySelectorAll('.nav-links a, .mobile-drawer-content a.mobile-link').forEach((link) => {
      if (link.querySelector('.nav-3d-icon')) return;
      const key = detectIconKey(link);
      if (!key || !iconDefs[key]) return;
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('viewBox', '0 0 24 24');
      svg.setAttribute('class', 'nav-3d-icon');
      svg.setAttribute('aria-hidden', 'true');
      svg.innerHTML = iconDefs[key];
      link.prepend(svg);
    });
  }
  init3DNavIcons();

  /* ==================== 27. MOBILE FLOATING PILL NAVBAR (<= 768px) ==================== */
  function initMobilePillNav() {
    if (!document.getElementById('main-nav') && !document.querySelector('.nav')) return;
    if (document.getElementById('mobile-pill-nav')) return;

    const path = (window.location.pathname || '').toLowerCase();
    const isHome = path === '/' || path.endsWith('/index.html') || path.endsWith('index.html');
    const isContact = path.includes('contact.html');

    const pill = document.createElement('nav');
    pill.id = 'mobile-pill-nav';
    pill.className = 'mobile-pill-nav';
    pill.setAttribute('aria-label', 'Mobile Navigation');
    pill.innerHTML = `
      <a href="index.html" class="pill-nav-item ${isHome ? 'active' : ''}" aria-label="Home" title="Home">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M3.5 10.2L12 3l8.5 7.2V19a1.8 1.8 0 0 1-1.8 1.8H5.3A1.8 1.8 0 0 1 3.5 19v-8.8z"/>
          <path d="M9.5 20.8V14h5v6.8"/>
        </svg>
      </a>
      <button type="button" class="pill-nav-item ${isContact ? 'active' : ''}" id="pill-menu-btn" aria-label="Menu" title="Menu">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <rect x="3.5" y="3.5" width="7" height="7" rx="1.8"/>
          <rect x="13.5" y="3.5" width="7" height="7" rx="1.8"/>
          <rect x="3.5" y="13.5" width="7" height="7" rx="1.8"/>
          <rect x="13.5" y="13.5" width="7" height="7" rx="1.8"/>
        </svg>
      </button>
      <button type="button" class="pill-nav-item" id="pill-cart-btn" aria-label="Shopping Bag" title="Bag">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M5 8h14l-1.2 11.2a1.8 1.8 0 0 1-1.8 1.6H8a1.8 1.8 0 0 1-1.8-1.6L5 8z"/>
          <path d="M8.8 8V6.5a3.2 3.2 0 0 1 6.4 0V8"/>
          <path d="M9.5 12a2.5 2.5 0 0 0 5 0"/>
        </svg>
        <span class="pill-badge" id="pill-cart-badge" data-empty="true">0</span>
      </button>
      <button type="button" class="pill-nav-item" id="pill-wishlist-btn" aria-label="Wishlist" title="Wishlist">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.6l-1-1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 21l7.8-7.8 1-1a5.5 5.5 0 0 0 0-7.6z"/>
        </svg>
        <span class="pill-badge" id="pill-wishlist-badge" data-empty="true">0</span>
      </button>
    `;
    document.body.appendChild(pill);

    // Wire buttons to existing drawers
    const pillMenuBtn = document.getElementById('pill-menu-btn');
    const pillCartBtn = document.getElementById('pill-cart-btn');
    const pillWishBtn = document.getElementById('pill-wishlist-btn');

    if (pillMenuBtn) {
      pillMenuBtn.addEventListener('click', () => {
        const trigger = document.getElementById('mobile-menu-btn');
        if (trigger) {
          trigger.click();
        } else {
          window.location.href = 'contact.html';
        }
      });
    }
    if (pillCartBtn) {
      pillCartBtn.addEventListener('click', () => {
        const trigger = document.getElementById('open-cart-btn');
        if (trigger) trigger.click();
      });
    }
    if (pillWishBtn) {
      pillWishBtn.addEventListener('click', () => {
        const trigger = document.getElementById('open-wishlist-btn');
        if (trigger) trigger.click();
      });
    }

    // Keep cart & wishlist counts synced with header badges
    function syncBadge(srcId, destId) {
      const src = document.getElementById(srcId);
      const dest = document.getElementById(destId);
      if (!src || !dest) return;
      const update = () => {
        const val = (src.textContent || '0').trim();
        dest.textContent = val;
        dest.setAttribute('data-empty', val === '0' || val === '' ? 'true' : 'false');
      };
      update();
      new MutationObserver(update).observe(src, { childList: true, characterData: true, subtree: true });
    }
    syncBadge('cart-badge', 'pill-cart-badge');
    syncBadge('wishlist-badge', 'pill-wishlist-badge');
  }
  initMobilePillNav();

  /* ==================== 28. FULL-SITE TAMIL / ENGLISH LANGUAGE SWITCHER ==================== */
  function initLanguageSwitcher() {
    const STORAGE_KEY = 'weaveverse_lang';
    const textMap = {
      // Navigation & Chrome
      'Collections': 'தொகுப்புகள்',
      'Sarees': 'புடவைகள்',
      'Bridal 3D': 'திருமண 3D',
      'Occasion': 'விழாக்கள்',
      'Language': 'மொழி',
      'LANGUAGE': 'மொழி',
      'Reviews': 'மதிப்புரைகள்',
      'Contact': 'தொடர்பு',
      'Home': 'முகப்பு',
      'Admin': 'நிர்வாகம்',
      'Admin Dashboard': 'நிர்வாகப் பலகை',
      'Guest User': 'விருந்தினர்',
      'Role: Guest': 'பங்கு: விருந்தினர்',
      'Sign Out': 'வெளியேறுக',
      'Sign In / Register': 'உள்நுழை / பதிவு',
      'Scroll': 'கீழே செல்க',
      'SCROLL': 'கீழே செல்க',
      'Silk Mark Certified Handloom': 'பட்டு முத்திரை சான்றளிக்கப்பட்ட கைத்தறி',

      // Hero Section
      'Royal Heritage Collection 2026': 'அரச பாரம்பரியத் தொகுப்பு 2026',
      'Woven by Time,': 'காலத்தால் நெய்யப்பட்டது,',
      'Draped in Majesty': 'கம்பீரமாய் அணிவோம்',
      'Pure mulberry silks, real silver zari, and handloomed masterworks directly from India’s sacred weaving clusters.': 'இந்தியாவின் புகழ்பெற்ற நெசவு மையங்களிலிருந்து நேரடியாக வரும் தூய மல்பெரி பட்டு மற்றும் வெள்ளி ஜரிகை கைத்தறி புடவைகள்.',
      'Explore Collection': 'தொகுப்பைக் காண்க',
      'Meet Our Artisans': 'நெசவாளர்களைச் சந்திக்க',

      // Collections & Categories
      'Curated Collections': 'தேர்ந்தெடுக்கப்பட்ட தொகுப்புகள்',
      'This Season’s Weave': 'இந்தப் பருவ நெசவு',
      'Three collections, each named for the season and light in which its silk was chosen.': 'ஒவ்வொரு பருவத்திற்கும் ஒளிக்கும் ஏற்ப தேர்ந்தெடுக்கப்பட்ட மூன்று சிறப்புப் பட்டுத் தொகுப்புகள்.',
      'Bridal': 'திருமணம்',
      'The Kanjivaram Edit': 'காஞ்சிவரம் சிறப்புத் தொகுப்பு',
      'Festive': 'பண்டிகை',
      'Banarasi Zari': 'பனாரசி ஜரிகை',
      'Everyday': 'தினசரி',
      'Chanderi Cotton': 'சந்தேரி பருத்தி',
      'View Collection →': 'தொகுப்பைக் காண்க →',
      'Explore Weaves': 'நெசவுகளை ஆராய்க',
      'Shop by Heritage Cluster': 'பாரம்பரிய நெசவுப் பகுதிகள்',
      'All Weaves': 'அனைத்து நெசவுகள்',
      '64 Masterpieces': '64 தலைசிறந்த படைப்புகள்',
      'Kanchipuram': 'காஞ்சிபுரம்',
      'Temple Borders': 'கோயில் கரைகள்',
      'Banarasi': 'பனாரசி',
      'Silver & Gold Zari': 'வெள்ளி & தங்க ஜரிகை',
      'Chanderi': 'சந்தேரி',
      'Translucent Weaves': 'மென்மையான நெசவுகள்',
      'Organza': 'ஆர்கன்சா',
      'Lightweight Sheen': 'இலகுவான பளபளப்பு',

      // Trending Sarees & Products
      'Handcrafted Treasures': 'கைவினைப் பொக்கிஷங்கள்',
      'Trending Sarees': 'பிரபலமான புடவைகள்',
      'Each saree takes between 10 to 45 days of patient hand-loom weaving.': 'ஒவ்வொரு புடவையும் 10 முதல் 45 நாட்கள் வரை பொறுமையாகக் கைத்தறியில் நெய்யப்படுகிறது.',
      'Best Seller': 'சிறந்த விற்பனை',
      '🌿 Silk Mark': '🌿 பட்டு முத்திரை',
      'Royal Brocade': 'அரச ப்ரோகேட்',
      '🌿 GI Tagged': '🌿 புவிசார் குறியீடு',
      'Handspun': 'கைநூற்பு',
      '🌿 Organic': '🌿 இயற்கை',
      'New Season': 'புதிய பருவம்',
      '🌿 Pure Silk': '🌿 தூய பட்டு',
      'Maroon Temple Silk': 'அரக்குக் கோயில் பட்டு',
      'Gold Zari Banarasi': 'தங்க ஜரிகை பனாரசி',
      'Ivory Cotton Silk': 'தந்தநிற பருத்திப் பட்டு',
      'Emerald Organza': 'மரகத ஆர்கன்சா',
      'Varanasi': 'வாரணாசி',
      'Mysore': 'மைசூர்',

      // Bridal 3D Showcase
      'Royal Wedding Gallery': 'அரச திருமணக் காட்சியகம்',
      'For Your Most Beautiful Beginning': 'உங்கள் அழகான தொடக்கத்திற்கு',
      'Handcrafted 3-shuttle Korvai Kanjivaram & pure Gold Zari Banarasi masterworks tailored for sacred wedding vows.': 'புனித திருமணத் தருணங்களுக்காக 3-ஷட்டில் கோர்வை காஞ்சிவரம் மற்றும் தூய தங்க ஜரிகை பனாரசி புடவைகள்.',
      '✨ 100% Pure Mulberry Silk': '✨ 100% தூய மல்பெரி பட்டு',
      '👑 Real Silver-Gold Zari': '👑 தூய வெள்ளி-தங்க ஜரிகை',
      '📜 Certified Silk Mark': '📜 சான்றளிக்கப்பட்ட பட்டு முத்திரை',
      'Explore Bridal Collection →': 'திருமணத் தொகுப்பைக் காண்க →',
      '✨ Royal Kanjivaram Bridal Drape · Certified Silk Mark': '✨ அரச காஞ்சிவரம் திருமணப் புடவை · பட்டு முத்திரை சான்று',

      // Occasions
      'Drape for the Moment': 'தருணத்திற்கேற்ற புடவை',
      'Shop by Occasion': 'விழாவிற்கேற்ப வாங்குங்கள்',
      'Bridal & Weddings': 'திருமணப் புடவைகள்',
      'Diwali & Festivities': 'தீபாவளி & பண்டிகைகள்',
      'Evening Galas': 'மாலை விழாக்கள்',
      'Day Celebrations': 'பகல் கொண்டாட்டங்கள்',

      // AI Saree Quiz
      'Interactive Matchmaker': 'பொருத்தமான புடவை தேர்வு',
      'Find Your Perfect Drape': 'உங்களுக்குப் பொருத்தமான புடவை',
      'Answer 3 quick questions to discover the exact handloom weave suited to your event and style preference.': 'உங்கள் விழாவிற்கும் விருப்பத்திற்கும் ஏற்ற கைத்தறிப் புடவையைக் கண்டறிய 3 கேள்விகளுக்குப் பதிலளிக்கவும்.',
      'Question 01 / 03': 'கேள்வி 01 / 03',
      'Question 02 / 03': 'கேள்வி 02 / 03',
      'Question 03 / 03': 'கேள்வி 03 / 03',
      'What is the primary occasion for your saree?': 'புடவையின் முக்கிய நிகழ்வு என்ன?',
      'Grand Wedding / Reception': 'பெரிய திருமணம் / வரவேற்பு',
      'Festive Celebration / Puja': 'பண்டிகை / பூஜை',
      'Evening Cocktail / Gala': 'மாலை விருந்து / விழா',
      'Formal Office / Executive Event': 'அலுவலக நிகழ்வு',
      'Which fabric weight do you prefer?': 'எந்தத் துணி எடை உங்களுக்குப் பிடிக்கும்?',
      'Heavy Rich Silk with Solid Drape': 'கனமான செழுமையான பட்டு',
      'Medium Soft Silk with Natural Sheen': 'மிதமான மென்மையான பட்டு',
      'Ultra-Light Translucent Organza/Cotton': 'மிக இலகுவான ஆர்கன்சா/பருத்தி',
      'What color tone resonates with you today?': 'எந்த நிறம் உங்களுக்கு மிகவும் பிடிக்கும்?',
      'Royal Deep Maroon / Crimson': 'அரக்கு / அடர் சிவப்பு',
      'Luminous Gold Zari Brocade': 'ஒளிரும் தங்க ஜரிகை',
      'Jewel Emerald Green / Royal Blue': 'மரகதப் பச்சை / அரச நீலம்',
      'Pastel Ivory / Mint Green': 'வெளிர் தந்தம் / புதினாப் பச்சை',
      'Your Perfect Match': 'உங்களுக்குச் சரியான தேர்வு',
      'Kanchipuram Maroon Temple Silk': 'காஞ்சிபுரம் அரக்குக் கோயில் பட்டு',
      'Handwoven three-shuttle mulberry silk featuring pure silver zari temple borders, woven by master weavers in Tamil Nadu.': 'தமிழ்நாட்டின் திறமையான நெசவாளர்களால் நெய்யப்பட்ட தூய வெள்ளி ஜரிகை கோயில் கரை மல்பெரிப் பட்டுப் புடவை.',
      'View Your Match →': 'உங்கள் தேர்வைக் காண்க →',
      'Retake Quiz': 'மீண்டும் தொடங்கவும்',

      // Artisans & Timeline
      'Living Heritage & Geography': 'வாழும் பாரம்பரியமும் புவியியலும்',
      '8 Iconic Saree Weaving Clusters': '8 புகழ்பெற்ற புடவை நெசவு மையங்கள்',
      'Click any cluster on the map or select a region below to meet master weavers preserving ancient looms.': 'பழமையான தறிகளைப் பாதுகாக்கும் நெசவாளர்களைச் சந்திக்க வரைபடத்தில் உள்ள பகுதியைத் தேர்ந்தெடுக்கவும்.',
      'Varanasi (Banarasi)': 'வாரணாசி (பனாரசி)',
      'Kanchipuram (Kanjivaram)': 'காஞ்சிபுரம் (காஞ்சிவரம்)',
      'Paithan (Paithani)': 'பைத்தான் (பைத்தானி)',
      'Chanderi (Cotton Silk)': 'சந்தேரி (பருத்திப் பட்டு)',
      'Mysore (Gold Crepe)': 'மைசூர் (தங்க கிரேப்)',
      'Patan (Patola Ikat)': 'பட்டான் (படோலா இக்காட்)',
      'Bengal (Jamdani)': 'வங்காளம் (ஜாம்தானி)',
      'Pochampally (Ikat)': 'போச்சம்பள்ளி (இக்காட்)',
      'Varanasi, Uttar Pradesh': 'வாரணாசி, உத்தரப் பிரதேசம்',
      'Kadwa Brocades & Gold Zari': 'கட்வா ப்ரோகேட் & தங்க ஜரிகை',
      'In the narrow alleys of Madanpura, master weaver Ustad Rahimuddin continues the ancient Kadwa technique where each motif is individually hand-embroidered into the silk warp without any loose threads on the reverse.': 'மதன்புராவின் நெசவாளர் உஸ்தாத் ரஹீமுதீன், ஒவ்வொரு வடிவத்தையும் தனித்தனியாகக் கையால் நெய்யும் பழமையான கட்வா நுட்பத்தைத் தொடர்கிறார்.',
      'Ustad Rahimuddin': 'உஸ்தாத் ரஹீமுதீன்',
      'National Award Master Weaver · Varanasi': 'தேசிய விருது பெற்ற நெசவாளர் · வாரணாசி',
      'Kanchipuram, Tamil Nadu': 'காஞ்சிபுரம், தமிழ்நாடு',
      'Three-Shuttle Korvai Weaving': 'மூன்று-ஷட்டில் கோர்வை நெசவு',
      'Woven with three separate shuttles, the body and heavy temple borders are crafted independently and interlocked with interlocking stitches so strong the border outlives the silk itself.': 'மூன்று தனி ஷட்டில்களால் உடல் மற்றும் கனமான கோயில் கரைகள் இணைத்து உறுதியாக நெய்யப்படுகின்றன.',
      'S. Narayanan & Sons': 'எஸ். நாராயணன் & சன்ஸ்',
      '5th Generation Loom Guild · Kanchipuram': '5-ஆம் தலைமுறை நெசவாளர் · காஞ்சிபுரம்',
      'Craftsmanship Journey': 'கைவினைப் பயணம்',
      'The Hands Behind the Weave: Production Timeline': 'நெசவுக்குப் பின்னாலுள்ள கரங்கள்: தயாரிப்புப் படிகள்',
      'Silk Selection': 'பட்டுத் தேர்வு',
      'Pure Grade-A Mulberry silk cocoons hand-picked from sericulture cooperatives.': 'கூட்டுறவு மையங்களிலிருந்து தேர்ந்தெடுக்கப்பட்ட உயர்தர மல்பெரிப் பட்டு.',
      'Organic Dyeing': 'இயற்கைச் சாயம்',
      'Yarn soaked in natural crimson, indigo, and marigold extracts for lasting radiance.': 'நீண்ட நாள் பளபளப்பிற்காக இயற்கைச் சாயங்களில் நூல் தோய்க்கப்படுகிறது.',
      'Warping & Tensioning': 'பாவு தயாரிப்பு',
      '5,400 silk threads manually spooled and aligned across traditional loom frames.': '5,400 பட்டு நூல்கள் கைகளால் தறிச் சட்டத்தில் சீராக அமைக்கப்படுகின்றன.',
      'Jacquard Hand Weaving': 'ஜக்காடு கைநெசவு',
      'Master weavers interlock body and border over 14 to 45 days of continuous work.': '14 முதல் 45 நாட்கள் வரை தொடர்ந்து நெசவாளர்கள் நெய்கின்றனர்.',
      'Zari Crafting': 'ஜரிகை வேலைப்பாடு',
      'Real silver thread electroplated in 24k gold woven into sacred temple motifs.': '24 காரட் தங்கம் பூசப்பட்ட தூய வெள்ளி ஜரிகை கோயில் வடிவங்களில் நெய்யப்படுகிறது.',
      'Silk Mark Audit': 'பட்டு முத்திரை சோதனை',
      'Purity testing & serial hologram tagging by the Silk Mark Organisation of India.': 'இந்தியப் பட்டு முத்திரை அமைப்பால் தூய்மை பரிசோதிக்கப்பட்டு ஹாலோகிராம் ஒட்டப்படுகிறது.',
      'Your Saree Delivered': 'உங்கள் புடவை விநியோகம்',
      'Packaged in a climate-controlled mulberry silk preservation box with artisan certificate.': 'நெசவாளர் சான்றிதழுடன் சிறப்புப் பாதுகாப்புப் பெட்டியில் அனுப்பப்படுகிறது.',

      // Why WeaveVerse
      'Direct-from-Loom': 'தறியிலிருந்து நேரடியாக',
      'Fair pricing with 70% of proceeds going directly to weaver cooperatives without middleman markups.': 'இடைத்தரகர்கள் இன்றி 70% வருமானம் நேரடியாக நெசவாளர் கூட்டுறவுகளுக்குச் செல்கிறது.',
      'Silk Mark Certified': 'பட்டு முத்திரை சான்று',
      '100% pure mulberry silk and real silver zari tested and stamped with official Silk Mark certification.': '100% தூய மல்பெரி பட்டு மற்றும் வெள்ளி ஜரிகை அதிகாரப்பூர்வ சான்றுடன்.',
      'Heritage Traceability': 'பாரம்பரியக் கண்காணிப்பு',
      'Scan your saree’s unique QR code to view its weaver signature, loom location, and crafting timeline.': 'புடவையின் QR குறியீட்டை ஸ்கேன் செய்து நெசவாளர் விவரங்களை அறியலாம்.',
      'Custom Blouse Tailoring': 'பிரத்யேக ரவிக்கை தையல்',
      'Complementary unstitched matching blouse fabric or custom designer stitching available at checkout.': 'பொருந்தும் ரவிக்கைத் துணி அல்லது தனிப்பயன் தையல் வசதி உள்ளது.',

      // Reviews
      'Patron Voices': 'வாடிக்கையாளர் கருத்துக்கள்',
      'Loved by Connoisseurs': 'பட்டுப் பிரியர்களின் விருப்பம்',
      '"The weight of the pure mulberry silk and the gleam of the temple zari took my breath away on my wedding day."': '"எனது திருமண நாளில் தூய மல்பெரிப் பட்டின் கம்பீரமும் ஜரிகையின் பளபளப்பும் அனைவரையும் கவர்ந்தன."',
      '"Finding authentic handloom Banarasi brocades directly linked to master weavers gives complete peace of mind."': '"நெசவாளர்களிடமிருந்து நேரடியாக உண்மையான பனாரசிப் புடவைகள் கிடைப்பது மிகுந்த மனநிறைவைத் தருகிறது."',
      '"The Chanderi saree drapes like a dream — light as air yet so regal for summer celebrations."': '"சந்தேரிப் புடவை மிகவும் இலகுவாகவும் கோடை விழாக்களுக்கு அரச கம்பீரத்துடனும் உள்ளது."',
      'Sanjana V.': 'சஞ்சனா வி.',
      'Hyderabad · Married Dec 2025': 'ஹைதராபாத் · டிசம்பர் 2025',
      'Divya S.': 'திவ்யா எஸ்.',
      'Mumbai · Textile Collector': 'மும்பை · துணிச் சேகரிப்பாளர்',
      'Ritu M.': 'ரிது எம்.',
      'New Delhi · Fashion Stylist': 'புது தில்லி · ஆடை வடிவமைப்பாளர்',

      // Newsletter & Footer
      'Join the Heritage Guild': 'பாரம்பரியக் குழுவில் இணையுங்கள்',
      'Receive Private Weave Drops': 'புதிய நெசவு வெளியீடுகளைப் பெறுங்கள்',
      'Subscribe to receive invitations to private artisan trunk shows, rare weave releases, and handloom care guides.': 'சிறப்பு நெசவு வெளியீடுகள் மற்றும் பராமரிப்பு வழிகாட்டிகளைப் பெறப் பதிவு செய்யுங்கள்.',
      'Join Guild': 'இணையுங்கள்',
      'Preserving centuries of Indian handloom heritage through direct artisan partnerships and sustainable luxury design.': 'நெசவாளர்களுடனான நேரடிக் கூட்டாண்மை மூலம் இந்தியக் கைத்தறிப் பாரம்பரியத்தைப் பாதுகாக்கிறோம்.',
      'Heritage Weaves': 'பாரம்பரிய நெசவுகள்',
      'Kanchipuram Silks': 'காஞ்சிபுரம் பட்டுப் புடவைகள்',
      'Banarasi Brocades': 'பனாரசி ப்ரோகேட்கள்',
      'Chanderi Cottons': 'சந்தேரி பருத்திப் புடவைகள்',
      'Mysore Organza': 'மைசூர் ஆர்கன்சா',
      'Experience': 'அனுபவம்',
      'Artisan Stories': 'நெசவாளர் கதைகள்',
      'Silk Mark Verification': 'பட்டு முத்திரை சரிபார்ப்பு',
      'Bridal Concierge': 'திருமண ஆலோசனை',
      'Artisan Portal': 'நெசவாளர் தளம்',
      'Customer Care': 'வாடிக்கையாளர் சேவை',
      'Shipping & Returns': 'விநியோகம் & திருப்பி அனுப்புதல்',
      'Custom Blouse Stitching': 'பிரத்யேக ரவிக்கை தையல்',
      'Handloom Care Guide': 'கைத்தறி பராமரிப்பு வழிகாட்டி',
      'Contact Heritage Desk': 'பாரம்பரிய உதவி மையத்தைத் தொடர்பு கொள்க',
      '© 2026 WeaveVerse. All rights reserved. Handcrafted in India.': '© 2026 WeaveVerse. அனைத்து உரிமைகளும் பாதுகாக்கப்பட்டவை. இந்தியாவில் கைவினையாகத் தயாரிக்கப்பட்டது.',
      'Privacy Policy': 'தனியுரிமைக் கொள்கை',
      'Terms of Heritage Service': 'சேவை விதிமுறைகள்',

      // Contact Page
      'Heritage Desk & Concierge': 'பாரம்பரிய உதவி மையம்',
      'We Are Here to Guide': 'உங்கள் புடவைத் தேர்வில்',
      'Your Drape': 'நாங்கள் துணை',
      'Whether you are curating a bridal trousseau, verifying a Silk Mark certificate, requesting custom blouse tailoring, or checking on an order, our specialists respond with personal care.': 'திருமணப் புடவைத் தேர்வு, பட்டு முத்திரை சரிபார்ப்பு, ரவிக்கை தையல் அல்லது ஆர்டர் விவரங்களுக்கு எங்கள் குழுவினர் தனிப்பட்ட கவனத்துடன் பதிலளிப்பார்கள்.',
      'Flagship Atelier': 'தலைமை நிலையம்',
      'Hyderabad Showroom': 'ஹைதராபாத் காட்சியகம்',
      'Direct Assistance': 'நேரடி உதவி',
      'Email & Concierge Line': 'மின்னஞ்சல் & உதவி எண்',
      'Typical reply within 24 business hours (Mon–Sat, 10:00 AM – 7:00 PM IST).': 'வழக்கமாக 24 மணி நேரத்திற்குள் பதில் (திங்கள்–சனி, காலை 10 – மாலை 7).',
      'Weaving Cluster Liaisons': 'நெசவு மையத் தொடர்புகள்',
      'Kanchipuram & Varanasi': 'காஞ்சிபுரம் & வாரணாசி',
      'Kanchipuram Guild': 'காஞ்சிபுரம் சங்கம்',
      'Varanasi Loom House': 'வாரணாசி தறி இல்லம்',
      'Silk Mark Assurance': 'பட்டு முத்திரை உத்தரவாதம்',
      'Every inquiry regarding authenticity, zari composition, or artisan traceability is answered directly with your saree’s loom dossier.': 'தூய்மை, ஜரிகை தரம் மற்றும் நெசவாளர் விவரங்கள் குறித்த அனைத்துக் கேள்விகளுக்கும் நேரடியாகப் பதில் அளிக்கப்படும்.',
      'Send a Message': 'செய்தி அனுப்பவும்',
      'Write to the Heritage Desk': 'எங்களுக்கு எழுதுங்கள்',
      'Share a few details below and our concierge team will get back to you promptly.': 'கீழே சில விவரங்களைப் பகிர்ந்தால் எங்கள் குழுவினர் விரைவில் தொடர்பு கொள்வார்கள்.',
      'Full Name *': 'முழுப் பெயர் *',
      'Email Address *': 'மின்னஞ்சல் முகவரி *',
      'Phone / WhatsApp': 'தொலைபேசி / வாட்ஸ்அப்',
      'Inquiry Topic *': 'விசாரணைத் தலைப்பு *',
      'Bridal Concierge & Trousseau': 'திருமண ஆலோசனை & தொகுப்பு',
      'Silk Mark & Authenticity': 'பட்டு முத்திரை & உண்மைத்தன்மை',
      'Order Status & Shipping': 'ஆர்டர் நிலை & விநியோகம்',
      'Private Trunk Show / Bulk': 'தனிப்பட்ட கண்காட்சி / மொத்த ஆர்டர்',
      'General Inquiry': 'பொது விசாரணை',
      'Order ID (Optional)': 'ஆர்டர் எண் (விருப்பம்)',
      'Your Message *': 'உங்கள் செய்தி *',
      'Send Inquiry →': 'விசாரணை அனுப்பவும் →',
      'Your details are kept private and used only to respond to your inquiry.': 'உங்கள் விவரங்கள் பாதுகாப்பாக வைக்கப்பட்டு உங்கள் கேள்விக்குப் பதிலளிக்க மட்டுமே பயன்படுத்தப்படும்.',
      'Message Received': 'செய்தி பெறப்பட்டது',
      'Thank You for Reaching Out': 'தொடர்பு கொண்டதற்கு நன்றி',
      'Send Another Message': 'மற்றொரு செய்தி அனுப்பவும்',
      'Explore Sarees': 'புடவைகளைக் காண்க',
      'Quick Answers': 'விரைவான பதில்கள்',
      'Frequently Asked Questions': 'அடிக்கடி கேட்கப்படும் கேள்விகள்',
      'How long does custom blouse tailoring take?': 'பிரத்யேக ரவிக்கை தையலுக்கு எவ்வளவு நாட்கள் ஆகும்?',
      'How do I verify my saree’s Silk Mark certification?': 'பட்டு முத்திரைச் சான்றிதழை எப்படி சரிபார்ப்பது?',
      'Do you offer video consultations for bridal sarees?': 'திருமணப் புடவைகளுக்கு வீடியோ ஆலோசனை உள்ளதா?',
      'What is your shipping and return policy?': 'விநியோகம் மற்றும் திருப்பி அனுப்பும் கொள்கை என்ன?',

      // Drawers & Modals
      'Saved Wishlist': 'சேமித்த விருப்பங்கள்',
      'Your Shopping Bag': 'உங்கள் ஷாப்பிங் பை',
      'Subtotal': 'மொத்தத் தொகை',
      'Proceed to Checkout': 'கட்டணம் செலுத்தச் செல்லவும்',
      'Add to Cart': 'பையில் சேர்க்க',
      'Buy Now': 'இப்போதே வாங்க',
      'Quantity': 'எண்ணிக்கை',
      'Matching Blouse Included': 'பொருந்தும் ரவிக்கை அடங்கும்',
      'Customize 3D': '3D வடிவமைப்பு',
      'Fabric Details & Care': 'துணி விவரம் & பராமரிப்பு',
      'Compare Fabrics': 'துணிகளை ஒப்பிடுக',
      'The Story Behind the Saree': 'புடவையின் பின்னணிக் கதை',
      'Meet the Master Artisan': 'தலைமை நெசவாளரைச் சந்திக்க'
    };

    const placeholderMap = {
      'Enter your email address...': 'உங்கள் மின்னஞ்சல் முகவரியை உள்ளிடவும்...',
      'Enter Your Full Name': 'உங்கள் முழுப் பெயரை உள்ளிடவும்',
      'Enter Your Email Address': 'உங்கள் மின்னஞ்சல் முகவரியை உள்ளிடவும்',
      'Enter Your Phone Number': 'உங்கள் தொலைபேசி எண்ணை உள்ளிடவும்',
      'e.g. #WV-2026-9842': 'உதாரணம்: #WV-2026-9842',
      'Tell us about the weave, occasion, or question you have...': 'புடவை, விழா அல்லது உங்கள் கேள்வியை எழுதுங்கள்...',
      'Search Kanjivaram, Banarasi, Silk...': 'காஞ்சிவரம், பனாரசி, பட்டு எனத் தேடுங்கள்...'
    };

    const origTextMap = new WeakMap();
    const origPlaceholderMap = new WeakMap();
    const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'SVG', 'PATH', 'CIRCLE', 'ELLIPSE', 'RECT', 'LINE', 'TEXT', 'NOSCRIPT', 'CANVAS']);

    function shouldSkipElement(el) {
      if (!el) return true;
      if (SKIP_TAGS.has(el.tagName)) return true;
      if (el.closest('.brand, .footer-brand, .lang-btn, svg, script, style')) return true;
      return false;
    }

    function applyLanguage(lang) {
      const target = lang === 'ta' ? 'ta' : 'en';
      document.documentElement.setAttribute('lang', target);
      try {
        localStorage.setItem(STORAGE_KEY, target);
      } catch (_) {}

      document.querySelectorAll('.lang-btn').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.lang === target);
      });

      // Translate every matching text node across the entire page
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
        acceptNode(node) {
          const parent = node.parentElement;
          if (!parent || shouldSkipElement(parent)) return NodeFilter.FILTER_REJECT;
          if (!node.nodeValue || !node.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
          return NodeFilter.FILTER_ACCEPT;
        }
      });

      let node;
      while ((node = walker.nextNode())) {
        if (!origTextMap.has(node)) {
          origTextMap.set(node, node.nodeValue);
        }
        const orig = origTextMap.get(node);
        const lead = (orig.match(/^\s*/) || [''])[0];
        const trail = (orig.match(/\s*$/) || [''])[0];
        const key = orig.replace(/\s+/g, ' ').trim();

        if (target === 'ta' && textMap[key]) {
          node.nodeValue = lead + textMap[key] + trail;
        } else if (target === 'en') {
          node.nodeValue = orig;
        }
      }

      // Translate input / textarea placeholders
      document.querySelectorAll('input[placeholder], textarea[placeholder]').forEach((el) => {
        if (!origPlaceholderMap.has(el)) {
          origPlaceholderMap.set(el, el.getAttribute('placeholder') || '');
        }
        const orig = origPlaceholderMap.get(el);
        if (target === 'ta' && placeholderMap[orig]) {
          el.setAttribute('placeholder', placeholderMap[orig]);
        } else if (target === 'en') {
          el.setAttribute('placeholder', orig);
        }
      });
    }

    const langToggle = document.getElementById('nav-lang-toggle');
    const langMenu = document.getElementById('lang-dropdown-menu');

    function closeLangMenu() {
      if (langMenu) langMenu.classList.remove('open');
      if (langToggle) langToggle.setAttribute('aria-expanded', 'false');
    }

    if (langToggle && langMenu) {
      langToggle.addEventListener('click', (e) => {
        e.stopPropagation();
        const willOpen = !langMenu.classList.contains('open');
        langMenu.classList.toggle('open', willOpen);
        langToggle.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
      });
      document.addEventListener('click', (e) => {
        if (!langMenu.contains(e.target) && !langToggle.contains(e.target)) {
          closeLangMenu();
        }
      });
    }

    document.querySelectorAll('.lang-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const lang = btn.dataset.lang || 'en';
        applyLanguage(lang);
        closeLangMenu();
        showToast(lang === 'ta' ? 'முழு இணையதளமும் தமிழுக்கு மாற்றப்பட்டது' : 'Website switched to English');
      });
    });

    let saved = 'en';
    try {
      saved = localStorage.getItem(STORAGE_KEY) || 'en';
    } catch (_) {}
    if (saved === 'ta') {
      applyLanguage('ta');
    }
  }
  initLanguageSwitcher();

  initQuickView3D();

});
