(function () {
  // 1. Mobile navigation toggle
  const menuToggle = document.getElementById("menu-toggle");
  const mainNav = document.getElementById("main-nav");
  //    The nav comes before the toggle in the DOM, so opening the menu moves focus
  //    to the first link, Tab from the last link returns to the toggle, Escape
  //    closes it (focus back on the toggle) and it closes when focus leaves both.
  if (menuToggle && mainNav) {
    const navLinks = () => Array.from(mainNav.querySelectorAll("a"));
    function closeNav(returnFocus) {
      if (!mainNav.classList.contains("open")) return;
      mainNav.classList.remove("open");
      menuToggle.setAttribute("aria-expanded", "false");
      if (returnFocus) menuToggle.focus();
    }
    menuToggle.addEventListener("click", () => {
      const isOpen = mainNav.classList.toggle("open");
      menuToggle.setAttribute("aria-expanded", String(isOpen));
      if (isOpen) {
        const first = navLinks()[0];
        if (first) first.focus();
      }
    });
    navLinks().forEach((link) => {
      link.addEventListener("click", () => closeNav(false));
    });
    mainNav.addEventListener("keydown", (e) => {
      if (!mainNav.classList.contains("open")) return;
      if (e.key === "Escape") {
        e.preventDefault();
        closeNav(true);
      } else if (e.key === "Tab" && !e.shiftKey) {
        const links = navLinks();
        if (document.activeElement === links[links.length - 1]) {
          e.preventDefault();
          menuToggle.focus();
        }
      }
    });
    menuToggle.addEventListener("keydown", (e) => {
      if (e.key === "Escape") closeNav(false);
    });
    [mainNav, menuToggle].forEach((el) =>
      el.addEventListener("focusout", (e) => {
        const to = e.relatedTarget;
        if (to && (mainNav.contains(to) || to === menuToggle)) return;
        // relatedTarget is null for clicks on non-focusable page areas; leave the menu as is then.
        if (to) closeNav(false);
      })
    );
  }

  // 1b. Header fit. The desktop/hamburger switch is a px media query, so with the
  //     accessibility toolbar's larger text the desktop header row can overflow and
  //     the language pills / theme toggle get clipped off-screen. If the row doesn't
  //     fit, html.nav-collapsed applies the hamburger layout at any width. Also keeps
  //     --header-h (used by scroll-padding-top) equal to the real sticky header height.
  function fitHeader() {
    const root = document.documentElement;
    const header = document.querySelector(".site-header");
    const inner = header && header.querySelector(".header-inner");
    if (!inner) return;
    if (menuToggle && mainNav) {
      const wasCollapsed = root.classList.contains("nav-collapsed");
      root.classList.remove("nav-collapsed");
      // Only collapse when a header control would actually leave the viewport
      // (html/body clip horizontal overflow), so the normal desktop look is unchanged.
      const vw = root.clientWidth;
      const overflow = Array.from(inner.querySelectorAll("a, button")).some((el) => {
        const r = el.getBoundingClientRect();
        if (!r.width) return false;
        return r.left < -1 || r.right > vw + 1;
      });
      root.classList.toggle("nav-collapsed", overflow);
      if (wasCollapsed && !overflow && mainNav.classList.contains("open")) {
        mainNav.classList.remove("open");
        menuToggle.setAttribute("aria-expanded", "false");
      }
    }
    if (header.offsetHeight) root.style.setProperty("--header-h", header.offsetHeight + "px");
  }
  let fitTimer = 0;
  window.addEventListener("resize", () => {
    clearTimeout(fitTimer);
    fitTimer = setTimeout(fitHeader, 100);
  });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitHeader);

  // 2. Remember chosen language when clicking language switcher
  document.querySelectorAll(".lang-pill").forEach((pill) => {
    pill.addEventListener("click", () => {
      const lang = pill.getAttribute("data-lang");
      if (lang) {
        try {
          localStorage.setItem("kg_lang", lang);
        } catch (_) {}
      }
    });
  });

  // Localized strings for texts main.js creates at runtime (filled in by build.py).
  let UI = {};
  try {
    const uiEl = document.getElementById("ui-strings");
    if (uiEl) UI = JSON.parse(uiEl.textContent) || {};
  } catch (_) {}

  // Focusable elements inside a container (for focus traps and moving focus in).
  function focusablesIn(container) {
    return Array.from(
      container.querySelectorAll(
        'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      )
    ).filter((el) => !el.hidden && el.getClientRects().length > 0);
  }

  // 3. Gallery Lightbox: an accessible modal. Opening moves focus to the close
  //    button, Tab stays inside, Escape or the backdrop closes it, and focus goes
  //    back to the card that opened it.
  const lightbox = document.getElementById("lightbox");
  const lightboxImg = document.getElementById("lightbox-img");
  const lightboxCaption = document.getElementById("lightbox-caption");
  const lightboxClose = document.getElementById("lightbox-close");
  let lightboxOpener = null;

  function closeLightbox() {
    if (!lightbox || lightbox.hidden) return;
    lightbox.hidden = true;
    document.body.style.overflow = "";
    if (lightboxOpener && document.contains(lightboxOpener)) lightboxOpener.focus();
    lightboxOpener = null;
  }

  function openLightbox(card, opener) {
    const img = card.querySelector("img");
    const cap = card.querySelector("figcaption");
    if (!img || !lightbox || !lightboxImg || !lightboxCaption) return;
    lightboxOpener = opener || null;
    lightboxImg.src = img.src;
    // The caption below the image already describes it; don't read it twice.
    lightboxImg.alt = "";
    lightboxCaption.textContent = cap ? cap.textContent : "";
    lightbox.hidden = false;
    document.body.style.overflow = "hidden";
    if (lightboxClose) lightboxClose.focus();
  }

  document.querySelectorAll(".gallery-card").forEach((card) => {
    const opener = card.querySelector(".gallery-open");
    if (opener) {
      opener.addEventListener("click", () => openLightbox(card, opener));
    } else {
      card.addEventListener("click", () => openLightbox(card, null));
    }
  });

  if (lightboxClose) lightboxClose.addEventListener("click", closeLightbox);
  if (lightbox) {
    lightbox.addEventListener("click", (e) => {
      if (e.target === lightbox) closeLightbox();
    });
    lightbox.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        closeLightbox();
      } else if (e.key === "Tab") {
        const items = focusablesIn(lightbox);
        if (!items.length) {
          e.preventDefault();
          return;
        }
        const first = items[0];
        const last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        } else if (!lightbox.contains(document.activeElement)) {
          e.preventDefault();
          first.focus();
        }
      }
    });
    // If focus somehow leaves the open dialog (e.g. a click on the page behind), pull it back.
    document.addEventListener("focusin", (e) => {
      if (!lightbox.hidden && !lightbox.contains(e.target) && lightboxClose) lightboxClose.focus();
    });
  }

  // 3b. Custom Cute Select Dropdowns (enhances every <select> on the page).
  //     A "select-only combobox" (WAI-ARIA APG): one tab stop, named by the visible
  //     <label>, focus stays on the combobox and aria-activedescendant points at the
  //     highlighted option. The hidden native <select> stays the source of truth
  //     (it is what the form reads and submits).
  const allCustomSelects = [];
  let selectCounter = 0;
  document.querySelectorAll("select").forEach((nativeSelect) => {
    selectCounter += 1;
    const baseId = nativeSelect.id || "custom-select-" + selectCounter;
    const wrapper = document.createElement("div");
    wrapper.className = "custom-select";
    nativeSelect.parentNode.insertBefore(wrapper, nativeSelect);
    wrapper.appendChild(nativeSelect);
    nativeSelect.classList.add("native-select-hidden");
    nativeSelect.tabIndex = -1;
    // Screen readers use the combobox below; hide the duplicate native control.
    nativeSelect.setAttribute("aria-hidden", "true");

    const label = nativeSelect.id ? document.querySelector('label[for="' + nativeSelect.id + '"]') : null;
    if (label && !label.id) label.id = baseId + "-label";

    const trigger = document.createElement("div");
    trigger.className = "custom-select-trigger";
    trigger.id = baseId + "-combobox";
    trigger.tabIndex = 0;
    trigger.setAttribute("role", "combobox");
    trigger.setAttribute("aria-haspopup", "listbox");
    trigger.setAttribute("aria-expanded", "false");
    trigger.setAttribute("aria-controls", baseId + "-listbox");
    if (label) trigger.setAttribute("aria-labelledby", label.id);

    const labelSpan = document.createElement("span");
    labelSpan.className = "custom-select-value";
    labelSpan.textContent =
      (nativeSelect.options[nativeSelect.selectedIndex] || {}).textContent || "";

    const chevron = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    chevron.setAttribute("viewBox", "0 0 24 24");
    chevron.setAttribute("class", "custom-select-chevron");
    chevron.setAttribute("fill", "none");
    chevron.setAttribute("stroke", "currentColor");
    chevron.setAttribute("stroke-width", "2.4");
    chevron.setAttribute("stroke-linecap", "round");
    chevron.setAttribute("stroke-linejoin", "round");
    chevron.setAttribute("aria-hidden", "true");
    const polyline = document.createElementNS("http://www.w3.org/2000/svg", "polyline");
    polyline.setAttribute("points", "6 9 12 15 18 9");
    chevron.appendChild(polyline);

    trigger.appendChild(labelSpan);
    trigger.appendChild(chevron);
    wrapper.appendChild(trigger);

    const menu = document.createElement("ul");
    menu.className = "custom-select-menu";
    menu.id = baseId + "-listbox";
    menu.setAttribute("role", "listbox");
    menu.tabIndex = -1;
    if (label) menu.setAttribute("aria-labelledby", label.id);
    menu.hidden = true;

    const optionItems = [];
    let activeIdx = Math.max(0, nativeSelect.selectedIndex);

    function setActive(idx) {
      activeIdx = idx;
      optionItems.forEach((item, i) => item.classList.toggle("active", i === idx));
      const item = optionItems[idx];
      if (item) {
        trigger.setAttribute("aria-activedescendant", item.id);
        if (item.scrollIntoView) item.scrollIntoView({ block: "nearest" });
      }
    }

    function choose(idx) {
      const changed = nativeSelect.selectedIndex !== idx;
      nativeSelect.selectedIndex = idx;
      if (changed) nativeSelect.dispatchEvent(new Event("change", { bubbles: true }));
      syncFromNative();
    }

    function syncFromNative() {
      const idx = nativeSelect.selectedIndex;
      labelSpan.textContent = (nativeSelect.options[idx] || {}).textContent || "";
      optionItems.forEach((item, i) => {
        item.classList.toggle("selected", i === idx);
        item.setAttribute("aria-selected", i === idx ? "true" : "false");
      });
    }

    Array.from(nativeSelect.options).forEach((opt, idx) => {
      const li = document.createElement("li");
      li.className = "custom-select-option";
      li.id = baseId + "-opt-" + idx;
      li.setAttribute("role", "option");

      const textSpan = document.createElement("span");
      textSpan.textContent = opt.textContent;
      const checkSpan = document.createElement("span");
      checkSpan.className = "custom-select-check";
      checkSpan.setAttribute("aria-hidden", "true");
      checkSpan.textContent = "✓";

      li.appendChild(textSpan);
      li.appendChild(checkSpan);

      // Keep focus on the combobox while clicking an option.
      li.addEventListener("mousedown", (e) => e.preventDefault());
      li.addEventListener("click", () => {
        choose(idx);
        closeMenu();
        trigger.focus();
      });
      li.addEventListener("mousemove", () => {
        if (activeIdx !== idx) setActive(idx);
      });

      optionItems.push(li);
      menu.appendChild(li);
    });
    syncFromNative();

    wrapper.appendChild(menu);

    function isOpen() {
      return !menu.hidden;
    }

    function closeMenu() {
      wrapper.classList.remove("open");
      menu.hidden = true;
      trigger.setAttribute("aria-expanded", "false");
      trigger.removeAttribute("aria-activedescendant");
    }

    function openMenu(idx) {
      allCustomSelects.forEach((s) => {
        if (s.wrapper !== wrapper) s.close();
      });
      wrapper.classList.add("open");
      menu.hidden = false;
      trigger.setAttribute("aria-expanded", "true");
      setActive(typeof idx === "number" ? idx : Math.max(0, nativeSelect.selectedIndex));
    }

    // Type-ahead: jump to the next option starting with the typed letters.
    let typed = "";
    let typedTimer = null;
    function typeAhead(ch) {
      typed += ch.toLowerCase();
      clearTimeout(typedTimer);
      typedTimer = setTimeout(() => (typed = ""), 600);
      const n = optionItems.length;
      const start = typed.length === 1 ? activeIdx + 1 : activeIdx;
      for (let k = 0; k < n; k++) {
        const i = (start + k) % n;
        if (optionItems[i].textContent.trim().toLowerCase().startsWith(typed)) return i;
      }
      return -1;
    }

    trigger.addEventListener("click", () => {
      if (isOpen()) closeMenu();
      else openMenu();
    });

    trigger.addEventListener("keydown", (e) => {
      const last = optionItems.length - 1;
      if (!isOpen()) {
        if (e.key === "ArrowDown" || e.key === "ArrowUp" || e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          openMenu();
        } else if (e.key === "Home") {
          e.preventDefault();
          openMenu(0);
        } else if (e.key === "End") {
          e.preventDefault();
          openMenu(last);
        } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
          const i = typeAhead(e.key);
          if (i >= 0) choose(i);
        }
        return;
      }
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setActive(Math.min(last, activeIdx + 1));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        if (e.altKey) {
          choose(activeIdx);
          closeMenu();
        } else setActive(Math.max(0, activeIdx - 1));
      } else if (e.key === "Home" || e.key === "PageUp") {
        e.preventDefault();
        setActive(0);
      } else if (e.key === "End" || e.key === "PageDown") {
        e.preventDefault();
        setActive(last);
      } else if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        choose(activeIdx);
        closeMenu();
      } else if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        closeMenu();
      } else if (e.key === "Tab") {
        // Standard select behaviour: Tab keeps the highlighted option and moves on.
        choose(activeIdx);
        closeMenu();
      } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const i = typeAhead(e.key);
        if (i >= 0) setActive(i);
      }
    });

    trigger.addEventListener("blur", () => {
      if (isOpen()) closeMenu();
    });

    // Clicking the visible label focuses the combobox (not the hidden native select).
    if (label) {
      label.addEventListener("click", (e) => {
        e.preventDefault();
        trigger.focus();
      });
    }

    // Keep the combobox in sync if the native select changes (e.g. form reset).
    nativeSelect.addEventListener("change", syncFromNative);

    allCustomSelects.push({ wrapper, close: closeMenu });
  });

  document.addEventListener("click", (e) => {
    allCustomSelects.forEach(({ wrapper, close }) => {
      if (!wrapper.contains(e.target)) close();
    });
  });

  // 3c. Mobile Weekly Menu Day Tabs
  const menuTabs = document.querySelectorAll(".menu-day-tab");
  const menuPanels = document.querySelectorAll(".menu-day-panel");
  //     WAI-ARIA tabs: one Tab stop (roving tabindex), arrow keys move between days
  //     (mirrored in RTL), Home/End jump to the first/last day.
  if (menuTabs.length && menuPanels.length) {
    const tabList = Array.from(menuTabs);
    function selectMenuTab(tab, moveFocus) {
      const target = tab.getAttribute("data-day-index");
      tabList.forEach((t) => {
        const isActive = t === tab;
        t.classList.toggle("active", isActive);
        t.setAttribute("aria-selected", String(isActive));
        t.tabIndex = isActive ? 0 : -1;
      });
      menuPanels.forEach((p) => {
        p.hidden = p.getAttribute("data-day-panel") !== target;
      });
      if (moveFocus) tab.focus();
    }
    tabList.forEach((tab, idx) => {
      tab.addEventListener("click", () => selectMenuTab(tab, false));
      tab.addEventListener("keydown", (e) => {
        const rtl = getComputedStyle(tab).direction === "rtl";
        let next = null;
        if (e.key === "ArrowRight") next = rtl ? idx - 1 : idx + 1;
        else if (e.key === "ArrowLeft") next = rtl ? idx + 1 : idx - 1;
        else if (e.key === "Home") next = 0;
        else if (e.key === "End") next = tabList.length - 1;
        if (next === null) return;
        e.preventDefault();
        next = (next + tabList.length) % tabList.length;
        selectMenuTab(tabList[next], true);
      });
    });
  }

  // 3d. Built-in Accessibility Toolbar (IS 5568)
  const a11yToggle = document.getElementById("a11y-toggle");
  const a11yPanel = document.getElementById("a11y-panel");
  const a11yClose = document.getElementById("a11y-close");
  const rootEl = document.documentElement;

  let a11yState = {
    fontScale: 100,
    contrast: false,
    grayscale: false,
    links: false,
    readable: false,
  };

  try {
    const saved = JSON.parse(localStorage.getItem("kg_a11y") || "null");
    if (saved && typeof saved === "object") {
      a11yState = Object.assign(a11yState, saved);
    }
  } catch (_) {}

  function applyA11y() {
    rootEl.style.fontSize = a11yState.fontScale + "%";
    rootEl.classList.toggle("a11y-contrast", !!a11yState.contrast);
    rootEl.classList.toggle("a11y-grayscale", !!a11yState.grayscale);
    rootEl.classList.toggle("a11y-links", !!a11yState.links);
    rootEl.classList.toggle("a11y-readable", !!a11yState.readable);
    fitHeader();
    if (a11yPanel) {
      const pressed = {
        contrast: !!a11yState.contrast,
        grayscale: !!a11yState.grayscale,
        links: !!a11yState.links,
        "readable-font": !!a11yState.readable,
      };
      a11yPanel.querySelectorAll("[data-a11y]").forEach((btn) => {
        const key = btn.getAttribute("data-a11y");
        if (key in pressed) {
          btn.classList.toggle("active", pressed[key]);
          btn.setAttribute("aria-pressed", String(pressed[key]));
        }
      });
    }
    try {
      localStorage.setItem("kg_a11y", JSON.stringify(a11yState));
    } catch (_) {}
  }

  applyA11y();

  if (a11yToggle && a11yPanel) {
    function openA11yPanel() {
      a11yPanel.hidden = false;
      a11yToggle.setAttribute("aria-expanded", "true");
      const first = a11yPanel.querySelector(".a11y-controls button") || a11yClose;
      if (first) first.focus();
    }

    function closeA11yPanel(returnFocus) {
      if (a11yPanel.hidden) return;
      a11yPanel.hidden = true;
      a11yToggle.setAttribute("aria-expanded", "false");
      if (returnFocus) a11yToggle.focus();
    }

    a11yToggle.addEventListener("click", () => {
      if (a11yPanel.hidden) openA11yPanel();
      else closeA11yPanel(false);
    });

    if (a11yClose) a11yClose.addEventListener("click", () => closeA11yPanel(true));

    // Non-modal panel: close it once keyboard focus moves out of it (and off its toggle),
    // so it never stays open over the content the user has tabbed into.
    a11yPanel.addEventListener("focusout", (e) => {
      const to = e.relatedTarget;
      if (to && !a11yPanel.contains(to) && to !== a11yToggle) closeA11yPanel(false);
    });

    a11yPanel.querySelectorAll("[data-a11y]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const action = btn.getAttribute("data-a11y");
        if (action === "font-inc") a11yState.fontScale = Math.min(150, a11yState.fontScale + 10);
        else if (action === "font-dec") a11yState.fontScale = Math.max(90, a11yState.fontScale - 10);
        else if (action === "contrast") a11yState.contrast = !a11yState.contrast;
        else if (action === "grayscale") a11yState.grayscale = !a11yState.grayscale;
        else if (action === "links") a11yState.links = !a11yState.links;
        else if (action === "readable-font") a11yState.readable = !a11yState.readable;
        else if (action === "reset") {
          a11yState = { fontScale: 100, contrast: false, grayscale: false, links: false, readable: false };
        }
        applyA11y();
      });
    });

    document.addEventListener("keydown", (e) => {
      if (e.key !== "Escape" || a11yPanel.hidden) return;
      if (lightbox && !lightbox.hidden) return;
      closeA11yPanel(a11yPanel.contains(document.activeElement));
    });
  }

  // 4. Lead Form
  //    data-mode="sheet":    POST to the Google Apps Script and read its {ok} reply.
  //                          Any failure keeps the form and offers WhatsApp instead.
  //    data-mode="whatsapp": no Sheet connected yet, so hand the details to WhatsApp.
  //    Either way, a lead is never shown a success message that didn't happen.
  const form = document.getElementById("lead-form");
  const formSuccess = document.getElementById("form-success");
  const statusEl = document.getElementById("form-status");
  const submitBtn = document.getElementById("form-submit-btn");
  const errorWaBtn = document.getElementById("form-error-wa");
  const SUBMIT_TIMEOUT_MS = 20000;

  function fieldLabel(el) {
    const label =
      (el.id && form.querySelector('label[for="' + el.id + '"]')) ||
      (el.closest("fieldset") || {}).querySelector?.("legend") ||
      (el.closest(".field") || {}).querySelector?.("label");
    if (!label) return el.name;
    // "Notes (optional)" -> "Notes", "How should we contact you?" -> "How should we contact you"
    return label.textContent
      .replace(/\*/g, "")
      .replace(/\s*\([^)]*\)\s*$/, "")
      .replace(/[?？:]\s*$/, "")
      .trim();
  }

  // Human-readable lines for the WhatsApp message (visible labels, not codes).
  function whatsappUrlFor() {
    const lines = [];
    ["parentName", "phone", "childAge", "startDate"].forEach((name) => {
      const el = form.elements[name];
      if (!el) return;
      const value =
        el.tagName === "SELECT" ? (el.options[el.selectedIndex] || {}).text : el.value.trim();
      if (value) lines.push(fieldLabel(el) + ": " + value);
    });
    const pref = form.querySelector('input[name="contactPref"]:checked');
    if (pref) {
      const span = pref.parentElement.querySelector("span");
      lines.push(fieldLabel(pref) + ": " + (span ? span.textContent.trim() : pref.value));
    }
    const notes = form.elements.notes && form.elements.notes.value.trim();
    if (notes) lines.push(fieldLabel(form.elements.notes) + ": " + notes);

    const text = [form.dataset.waPrefill || "", "", ...lines].join("\n").trim();
    return "https://wa.me/" + form.dataset.waNumber + "?text=" + encodeURIComponent(text);
  }

  function showSuccess(viaWhatsapp, waUrl) {
    form.hidden = true;
    if (!formSuccess) return;
    if (viaWhatsapp) {
      ["form-success-title", "form-success-message", "form-success-wa"].forEach((id) => {
        const el = document.getElementById(id);
        if (el && el.dataset.waText) el.textContent = el.dataset.waText;
      });
      const waLink = document.getElementById("form-success-wa");
      if (waLink) waLink.href = waUrl;
    }
    formSuccess.hidden = false;
    // Move focus to the confirmation so keyboard and screen-reader users hear it.
    const title = document.getElementById("form-success-title");
    if (title) title.focus();
  }

  // Inline, localized validation (replaces the browser's own bubbles, which
  // appear in the browser's language and vanish). Each invalid field gets
  // aria-invalid and an error message linked with aria-describedby.
  function errorElFor(el) {
    const id = el.id + "-error";
    let msg = document.getElementById(id);
    if (!msg) {
      msg = document.createElement("p");
      msg.id = id;
      msg.className = "field-error";
      msg.hidden = true;
      const field = el.closest(".field") || el.parentElement;
      field.appendChild(msg);
    }
    return msg;
  }

  function setFieldError(el, text) {
    const msg = errorElFor(el);
    const ids = (el.getAttribute("aria-describedby") || "").split(/\s+/).filter(Boolean);
    const has = ids.indexOf(msg.id) !== -1;
    if (text) {
      msg.textContent = text;
      msg.hidden = false;
      el.setAttribute("aria-invalid", "true");
      if (!has) ids.unshift(msg.id);
    } else {
      msg.textContent = "";
      msg.hidden = true;
      el.removeAttribute("aria-invalid");
      if (has) ids.splice(ids.indexOf(msg.id), 1);
    }
    if (ids.length) el.setAttribute("aria-describedby", ids.join(" "));
    else el.removeAttribute("aria-describedby");
    const field = el.closest(".field");
    if (field) field.classList.toggle("has-error", !!text);
  }

  // The consent checkbox uses aria-required (not native `required`) so it isn't
  // announced as invalid before the user has done anything.
  function isRequired(el) {
    return el.required || el.getAttribute("aria-required") === "true";
  }

  function isValidIsraeliPhone(raw) {
    // Reject letters or unexpected symbols; allow digits, spaces, -, (), ., optional leading +
    if (!/^\+?[\d\s\-().]+$/.test(raw)) return false;
    let normalized = raw.replace(/[\s\-().]/g, "");
    if (normalized.startsWith("+972")) {
      normalized = "0" + normalized.slice(4);
    } else if (normalized.startsWith("972") && (normalized.length === 11 || normalized.length === 12)) {
      normalized = "0" + normalized.slice(3);
    }
    // Israeli mobile (05X-XXXXXXX), VoIP/07X (07X-XXXXXXX), or landline (02/03/04/08/09-XXXXXXX)
    return /^05[0-9]\d{7}$/.test(normalized) || /^07[1-9]\d{7}$/.test(normalized) || /^0[23489]\d{7}$/.test(normalized);
  }

  function errorFor(el) {
    if (el.type === "checkbox") return isRequired(el) && !el.checked ? UI.errorConsent || "" : "";
    const value = el.value.trim();
    if (el.required && !value) return UI.errorRequired || "";
    if (el.name === "parentName" && value) {
      // Must contain at least 2 Hebrew, Latin, or Cyrillic letters and no digits
      const letters = value.match(/[A-Za-z\u0590-\u05FF\u0400-\u04FF]/g) || [];
      if (letters.length < 2 || /\d/.test(value)) return UI.errorName || UI.errorRequired || "";
    }
    if (el.type === "tel" && value) {
      if (!isValidIsraeliPhone(value)) return UI.errorPhone || "";
    }
    if (el.name === "childAge" && value) {
      if (!/[A-Za-z0-9\u0590-\u05FF\u0400-\u04FF]/.test(value)) return UI.errorAge || UI.errorRequired || "";
    }
    return "";
  }

  function validatedFields() {
    return Array.from(form.querySelectorAll('input[required], input[aria-required="true"], textarea[required], input[type=tel]'));
  }

  // Returns the first invalid field (or null) and shows/clears every message.
  function validateForm() {
    let firstInvalid = null;
    validatedFields().forEach((el) => {
      const text = errorFor(el);
      setFieldError(el, text);
      if (text && !firstInvalid) firstInvalid = el;
    });
    return firstInvalid;
  }

  function showError(waUrl) {
    if (statusEl) statusEl.textContent = form.dataset.errorMsg || "";
    if (errorWaBtn) {
      errorWaBtn.href = waUrl;
      errorWaBtn.hidden = false;
    }
    submitBtn.disabled = false;
    submitBtn.textContent = form.dataset.submitLabel || submitBtn.textContent;
    (errorWaBtn && !errorWaBtn.hidden ? errorWaBtn : submitBtn).focus();
  }

  if (form && submitBtn) {
    // Once a field has shown an error, re-check it as the parent types/ticks.
    validatedFields().forEach((el) => {
      const recheck = () => {
        if (el.getAttribute("aria-invalid") === "true") setFieldError(el, errorFor(el));
      };
      el.addEventListener("input", recheck);
      el.addEventListener("change", recheck);
    });

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (statusEl) statusEl.textContent = "";
      if (errorWaBtn) errorWaBtn.hidden = true;

      const firstInvalid = validateForm();
      if (firstInvalid) {
        firstInvalid.focus();
        return;
      }

      // Honeypot check (if filled by a bot, silently pretend success)
      const hp = form.querySelector('input[name="website"]');
      if (hp && hp.value.trim() !== "") {
        showSuccess(false);
        return;
      }

      const endpoint = (form.dataset.endpoint || "").trim();
      const waUrl = whatsappUrlFor();

      if (form.dataset.mode !== "sheet" || !endpoint) {
        // Must run synchronously inside the submit event, or popup blockers stop it.
        // The success panel also shows a WhatsApp button in case it was blocked.
        const win = window.open(waUrl, "_blank");
        if (win) win.opener = null;
        showSuccess(true, waUrl);
        return;
      }

      const payload = {
        parentName: form.parentName.value.trim(),
        phone: form.phone.value.trim(),
        childAge: form.childAge.value.trim(),
        startDate: form.startDate.value,
        contactPref:
          (form.querySelector('input[name="contactPref"]:checked') || {}).value || "",
        notes: form.notes.value.trim(),
        // The submit only gets here with the consent box ticked (see validateForm).
        consent: form.legalConsent ? form.legalConsent.checked === true : false,
        policyVersion: form.dataset.policyVersion || "",
        language: form.dataset.lang || "he",
        pageUrl: window.location.href,
      };

      submitBtn.disabled = true;
      submitBtn.textContent = form.dataset.submitting || "...";

      // Apps Script containers can cold-start or drop a transient 302 on the
      // very first hit. One automatic retry is safe because the script
      // deduplicates identical payloads for 10 minutes via SHA-256 fingerprint.
      async function postOnce() {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), SUBMIT_TIMEOUT_MS);
        try {
          // text/plain keeps this a "simple" CORS request (no preflight), which
          // Apps Script web apps answer with a readable JSON body.
          const res = await fetch(endpoint, {
            method: "POST",
            redirect: "follow",
            headers: { "Content-Type": "text/plain;charset=utf-8" },
            body: JSON.stringify(payload),
            signal: controller.signal,
          });
          const data = await res.json();
          if (!data || data.ok !== true) throw new Error((data && data.error) || "not ok");
        } finally {
          clearTimeout(timer);
        }
      }

      try {
        try {
          await postOnce();
        } catch (firstErr) {
          // Do not retry explicit server rejections like rate_limited or invalid.
          if (firstErr && (firstErr.message === "rate_limited" || firstErr.message === "invalid")) {
            throw firstErr;
          }
          await new Promise((r) => setTimeout(r, 600));
          await postOnce();
        }
        showSuccess(false);
      } catch (err) {
        showError(waUrl);
      }
    });
  }

  // 3e. Light / dark theme toggle. The inline <head> script sets the initial theme;
  //     an explicit choice is saved, otherwise the system setting is followed live.
  const themeToggle = document.getElementById("theme-toggle");
  const darkQuery = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;
  function setTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    if (themeToggle) themeToggle.setAttribute("aria-pressed", String(theme === "dark"));
  }
  setTheme(document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light");
  if (themeToggle) {
    themeToggle.addEventListener("click", () => {
      const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
      setTheme(next);
      try {
        localStorage.setItem("kg_theme", next);
      } catch (_) {}
    });
  }
  if (darkQuery && darkQuery.addEventListener) {
    darkQuery.addEventListener("change", (e) => {
      let saved = null;
      try {
        saved = localStorage.getItem("kg_theme");
      } catch (_) {}
      if (!saved) setTheme(e.matches ? "dark" : "light");
    });
  }

  // 4b. Holiday calendar: grey out holidays that are over, highlight the next one.
  (function markHolidays() {
    const rows = document.querySelectorAll(".holidays-table tr[data-to]");
    if (!rows.length) return;
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    let nextMarked = false;
    rows.forEach((row) => {
      const [y, m, d] = row.dataset.to.split("-").map(Number);
      const past = new Date(y, m - 1, d) < today;
      row.classList.toggle("is-past", past);
      const label = past ? UI.holidayPast : !nextMarked ? UI.holidayNext : "";
      if (!past && !nextMarked) {
        row.classList.add("is-next");
        nextMarked = true;
      }
      const th = row.querySelector("th");
      if (th && label) {
        const tag = document.createElement("span");
        tag.className = "visually-hidden";
        tag.textContent = " " + label;
        th.appendChild(tag);
      }
    });
  })();

  // 5. Registration countdown ("opens in N days" -> "open!"), recomputed in
  //    the browser because the static HTML only knows the build date.
  const regDataEl = document.getElementById("reg-data");
  if (regDataEl) {
    try {
      const reg = JSON.parse(regDataEl.textContent);
      const [y, m, d] = reg.openDate.split("-").map(Number);
      const now = new Date();
      const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const days = Math.round((new Date(y, m - 1, d) - today) / 86400000);
      const lang = document.documentElement.lang || "he";
      const plural = new Intl.PluralRules(lang);

      const textFor = (strings) => {
        if (days <= 0) return strings.open;
        if (days === 1) return strings.tomorrow;
        const tpl = strings.days[plural.select(days)] || strings.days.other;
        return tpl.replace("{n}", String(days));
      };
      document.querySelectorAll("[data-reg]").forEach((el) => {
        const strings = reg[el.dataset.reg];
        if (strings) el.textContent = textFor(strings);
      });
    } catch (_) {
      // Keep the build-time text.
    }
  }
})();
