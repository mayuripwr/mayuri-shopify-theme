/* ============================================
   CART DRAWER — cart-drawer.js
   Purpose: Handles all AJAX cart operations:
   - Opening/closing the drawer
   - Adding items without page reload
   - Updating quantities
   - Removing items
   - Refreshing the drawer HTML
============================================ */

(function () {
  'use strict';

  class CartDrawer {
    constructor() {
      // ── Cache DOM elements ────────────────────────────────────────────────
      this.drawer = document.getElementById('CartDrawer');
      this.overlay = document.getElementById('CartOverlay');
      this.closeBtn = document.getElementById('CloseCartDrawer');
      this.continueBtn = document.getElementById('ContinueShopping');
      this.itemsEl = document.getElementById('CartItems');
      this.countEl = document.getElementById('CartCount');

      if (!this.drawer) return; // safety check

      this.isLoading = false;
      this.bindEvents();
    }

    // ── Bind all event listeners ──────────────────────────────────────────
    bindEvents() {
      // Close drawer via X button
      this.closeBtn?.addEventListener('click', () => this.close());

      // Close drawer when clicking the dark overlay
      this.overlay?.addEventListener('click', () => this.close());

      // Close via "Continue Shopping" button
      this.continueBtn?.addEventListener('click', () => this.close());

      // Close drawer when Escape key is pressed (accessibility)
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') this.close();
      });

      // ── Intercept ALL "Add to Cart" button clicks on the page ────────────
      // This uses event delegation: one listener catches all buttons
      document.addEventListener('click', (e) => {
        // Check if the clicked element (or its parent) is an "Add to Cart" button
        const btn = e.target.closest('[data-add-to-cart]');
        if (!btn) return;

        e.preventDefault(); // stop normal form submission

        const variantId = btn.dataset.variantId;
        const quantity = parseInt(btn.dataset.quantity) || 1;

        if (!variantId) {
          console.warn('CartDrawer: No variant ID found on button');
          return;
        }

        this.addItem(variantId, quantity, btn);
      });

      // ── Quantity +/- buttons inside the drawer ────────────────────────────
      document.addEventListener('click', (e) => {
        const qtyBtn = e.target.closest('.cart-item__qty-btn');
        if (!qtyBtn) return;

        const key = qtyBtn.dataset.key;
        const quantity = parseInt(qtyBtn.dataset.quantity);
        this.updateQuantity(key, quantity);
      });

      // ── Remove button inside the drawer ───────────────────────────────────
      document.addEventListener('click', (e) => {
        const removeBtn = e.target.closest('.cart-item__remove');
        if (!removeBtn) return;

        const key = removeBtn.dataset.key;
        this.removeItem(key);
      });
    }

    // ── ADD ITEM TO CART ──────────────────────────────────────────────────
    // Sends a POST request to Shopify's /cart/add.js endpoint
    async addItem(variantId, quantity, triggerBtn) {
      if (this.isLoading) return;

      // Show loading state on the button
      const originalBtnText = triggerBtn?.textContent;
      if (triggerBtn) {
        triggerBtn.textContent = 'Adding...';
        triggerBtn.disabled = true;
      }

      try {
        const response = await fetch('/cart/add.js', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: variantId,
            quantity: quantity,
          }),
        });

        if (!response.ok) {
          const errorData = await response.json();
          throw new Error(errorData.description || 'Could not add item to cart');
        }

        // Refresh drawer content with the new cart state
        await this.refreshDrawer();

        // Open the drawer
        this.open();
      } catch (error) {
        console.error('CartDrawer addItem error:', error);
        this.showError(error.message || 'Sorry, item could not be added. Please try again.');
      } finally {
        // Reset button state
        if (triggerBtn) {
          triggerBtn.textContent = originalBtnText;
          triggerBtn.disabled = false;
        }
      }
    }

    // ── UPDATE ITEM QUANTITY ──────────────────────────────────────────────
    // Uses /cart/change.js — sets quantity to an absolute value
    async updateQuantity(key, newQuantity) {
      if (this.isLoading) return;

      if (newQuantity < 1) {
        return this.removeItem(key); // treat 0 quantity as removal
      }

      this.setLoadingState(true);

      try {
        const response = await fetch('/cart/change.js', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: key, quantity: newQuantity }),
        });

        if (!response.ok) throw new Error('Could not update quantity');

        await this.refreshDrawer();
      } catch (error) {
        console.error('CartDrawer updateQuantity error:', error);
        this.showError('Could not update quantity. Please try again.');
      } finally {
        this.setLoadingState(false);
      }
    }

    // ── REMOVE ITEM ───────────────────────────────────────────────────────
    async removeItem(key) {
      if (this.isLoading) return;
      this.setLoadingState(true);

      try {
        await fetch('/cart/change.js', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: key, quantity: 0 }),
        });

        await this.refreshDrawer();
      } catch (error) {
        console.error('CartDrawer removeItem error:', error);
      } finally {
        this.setLoadingState(false);
      }
    }

    // ── REFRESH DRAWER CONTENT ────────────────────────────────────────────
    // Fetches the latest cart HTML from Shopify and injects it into the drawer
    // This is the "AJAX" part — no page reload, just HTML swap
    async refreshDrawer() {
      try {
        // Fetch the cart-drawer section HTML
        // Shopify renders sections on-demand via ?section_id=
        const response = await fetch('/?section_id=cart-drawer');
        const html = await response.text();

        // Parse the HTML string into a DOM tree
        const parser = new DOMParser();
        const parsed = parser.parseFromString(html, 'text/html');

        // Swap out the items container
        const newItems = parsed.getElementById('CartItems');
        if (newItems && this.itemsEl) {
          this.itemsEl.innerHTML = newItems.innerHTML;
        }

        // Swap out the footer (total price changes)
        const newFooter = parsed.getElementById('CartFooter');
        const oldFooter = document.getElementById('CartFooter');
        if (newFooter && oldFooter) {
          oldFooter.innerHTML = newFooter.innerHTML;
        }

        // Update the item count in the header
        const newCount = parsed.getElementById('CartCount');
        if (newCount && this.countEl) {
          this.countEl.textContent = newCount.textContent;
        }

        // Also update any cart count icons in the header navbar
        this.updateHeaderCartCount(parsed);
      } catch (error) {
        console.error('CartDrawer refreshDrawer error:', error);
      }
    }

    // ── UPDATE HEADER CART ICON COUNT ─────────────────────────────────────
    // Many themes show a cart bubble in the header (e.g. "Cart (2)")
    // This updates that count after cart changes
    updateHeaderCartCount(parsedDoc) {
      try {
        // Fetch cart data to get item count
        fetch('/cart.js')
          .then((r) => r.json())
          .then((cart) => {
            // Update any element with data-cart-count attribute
            document.querySelectorAll('[data-cart-count]').forEach((el) => {
              el.textContent = cart.item_count;
            });

            // Update Dawn theme's cart bubble specifically
            const bubbles = document.querySelectorAll('.cart-count-bubble span[aria-hidden]');
            bubbles.forEach((bubble) => {
              bubble.textContent = cart.item_count;
            });
          });
      } catch (e) {
        // Non-critical, fail silently
      }
    }

    // ── OPEN DRAWER ───────────────────────────────────────────────────────
    open() {
      this.drawer.classList.add('is-open');
      this.drawer.setAttribute('aria-hidden', 'false');
      document.body.style.overflow = 'hidden'; // prevent background page scroll

      // Move focus to the drawer for accessibility
      this.closeBtn?.focus();
    }

    // ── CLOSE DRAWER ──────────────────────────────────────────────────────
    close() {
      this.drawer.classList.remove('is-open');
      this.drawer.setAttribute('aria-hidden', 'true');
      document.body.style.overflow = '';
    }

    // ── LOADING STATE ─────────────────────────────────────────────────────
    setLoadingState(isLoading) {
      this.isLoading = isLoading;
      this.itemsEl?.classList.toggle('is-loading', isLoading);
    }

    // ── SHOW ERROR MESSAGE ────────────────────────────────────────────────
    showError(message) {
      // You can replace this with a nicer toast notification
      const errorEl = document.createElement('div');
      errorEl.className = 'cart-drawer__error';
      errorEl.textContent = message;
      errorEl.style.cssText = `
        position: fixed;
        bottom: 20px;
        left: 50%;
        transform: translateX(-50%);
        background: #e53e3e;
        color: white;
        padding: 12px 24px;
        border-radius: 6px;
        font-size: 14px;
        z-index: 99999;
        box-shadow: 0 4px 12px rgba(0,0,0,0.2);
      `;
      document.body.appendChild(errorEl);

      // Auto-remove after 4 seconds
      setTimeout(() => errorEl.remove(), 4000);
    }
  }

  // ── Initialize when page is ready ──────────────────────────────────────
  document.addEventListener('DOMContentLoaded', () => {
    window.cartDrawer = new CartDrawer();
  });
})();
