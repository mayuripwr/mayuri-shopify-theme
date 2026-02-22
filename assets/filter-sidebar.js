/* ============================================
   FILTER SIDEBAR — filter-sidebar.js
   Purpose: Makes filters interactive.
   - Checkbox changes update the URL + reload products
   - Price range updates after user stops typing
   - Collapsible filter groups
   - Mobile open/close sidebar
============================================ */

(function () {
  'use strict';

  // ─── Wait for the page to fully load ───────────────────────────────────────
  document.addEventListener('DOMContentLoaded', function () {
    const sidebar = document.getElementById('FilterSidebar');
    const overlay = document.getElementById('FilterSidebarOverlay');
    const toggleBtn = document.getElementById('FilterToggleBtn');
    const closeBtn = document.getElementById('FilterSidebarClose');
    const clearBtn = document.getElementById('FilterClearBtn');

    if (!sidebar) return; // only run on collection pages that have the sidebar

    // ── 1. CHECKBOX FILTERS ──────────────────────────────────────────────────
    // When user checks/unchecks any filter → apply filters immediately
    sidebar.querySelectorAll('input[type="checkbox"]').forEach(function (checkbox) {
      checkbox.addEventListener('change', applyFilters);
    });

    // ── 2. PRICE RANGE FILTERS ───────────────────────────────────────────────
    // Wait 800ms after user stops typing before applying (debounce)
    sidebar.querySelectorAll('input[type="number"]').forEach(function (input) {
      input.addEventListener('input', debounce(applyFilters, 800));
    });

    // ── 3. COLLAPSIBLE FILTER GROUP TITLES ───────────────────────────────────
    // Click a filter group title → collapse or expand its options
    sidebar.querySelectorAll('.filter-group__title').forEach(function (title) {
      title.addEventListener('click', function () {
        const group = title.closest('.filter-group');
        const list = group.querySelector('.filter-group__list, .price-range');

        if (list) {
          const isCollapsed = list.style.display === 'none';
          list.style.display = isCollapsed ? '' : 'none';
          title.classList.toggle('is-collapsed', !isCollapsed);
        }
      });
    });

    // ── 4. MOBILE SIDEBAR OPEN / CLOSE ───────────────────────────────────────
    if (toggleBtn) {
      toggleBtn.addEventListener('click', function () {
        sidebar.classList.add('is-open');
        overlay && overlay.classList.add('is-active');
        document.body.style.overflow = 'hidden'; // prevent background scroll
      });
    }

    function closeSidebar() {
      sidebar.classList.remove('is-open');
      overlay && overlay.classList.remove('is-active');
      document.body.style.overflow = '';
    }

    if (closeBtn) closeBtn.addEventListener('click', closeSidebar);
    if (overlay) overlay.addEventListener('click', closeSidebar);

    // ── 5. CLEAR ALL FILTERS ─────────────────────────────────────────────────
    // Uncheck everything and go back to base collection URL
    if (clearBtn) {
      clearBtn.addEventListener('click', function (e) {
        e.preventDefault();
        // Remove all filter params from URL, keep only the base path
        window.location.href = window.location.pathname;
      });
    }

    // ── 6. SHOW ACTIVE FILTER COUNT ──────────────────────────────────────────
    // Displays "Filters (3)" on mobile toggle button when filters are active
    updateActiveFilterCount();

    function updateActiveFilterCount() {
      if (!toggleBtn) return;
      const activeCount = sidebar.querySelectorAll('input[type="checkbox"]:checked').length;
      const label = toggleBtn.querySelector('.filter-toggle-label');
      if (label) {
        label.textContent = activeCount > 0 ? `Filters (${activeCount})` : 'Filters';
      }
    }

    // ── 7. APPLY FILTERS FUNCTION ─────────────────────────────────────────────
    // Reads all active checkboxes + price inputs → builds URL → navigates
    function applyFilters() {
      const params = new URLSearchParams();

      // Collect all checked checkboxes
      sidebar.querySelectorAll('input[type="checkbox"]:checked').forEach(function (cb) {
        // Shopify filter params look like: filter.p.m.color=Red
        // The name attribute on each checkbox holds this key
        params.append(cb.name, cb.value);
      });

      // Collect price range values
      const minInput = sidebar.querySelector('input[name*="filter.v.price.gte"]');
      const maxInput = sidebar.querySelector('input[name*="filter.v.price.lte"]');

      if (minInput && minInput.value !== '') {
        // Shopify expects price in cents, so multiply by 100
        params.set(minInput.name, parseFloat(minInput.value) * 100);
      }
      if (maxInput && maxInput.value !== '') {
        params.set(maxInput.name, parseFloat(maxInput.value) * 100);
      }

      // Keep existing sort_by if present
      const currentParams = new URLSearchParams(window.location.search);
      if (currentParams.has('sort_by')) {
        params.set('sort_by', currentParams.get('sort_by'));
      }

      // Navigate to the new filtered URL
      window.location.search = params.toString();
    }

    // ── 8. DEBOUNCE HELPER ────────────────────────────────────────────────────
    // Prevents applyFilters from firing on every keystroke
    // Waits until user stops typing for `delay` milliseconds
    function debounce(fn, delay) {
      let timer;
      return function () {
        clearTimeout(timer);
        timer = setTimeout(fn, delay);
      };
    }
  }); // end DOMContentLoaded
})(); // end IIFE (self-contained, no global variable pollution)
