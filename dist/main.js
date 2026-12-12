(function () {
  // 1. Mobile navigation toggle
  const menuToggle = document.getElementById("menu-toggle");
  const mainNav = document.getElementById("main-nav");
  if (menuToggle && mainNav) {
    menuToggle.addEventListener("click", () => {
      const isOpen = mainNav.classList.toggle("open");
      menuToggle.setAttribute("aria-expanded", String(isOpen));
    });
    mainNav.querySelectorAll("a").forEach((link) => {
      link.addEventListener("click", () => {
        mainNav.classList.remove("open");
        menuToggle.setAttribute("aria-expanded", "false");
      });
    });
  }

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

  // 3. Gallery Lightbox
  const lightbox = document.getElementById("lightbox");
  const lightboxImg = document.getElementById("lightbox-img");
  const lightboxCaption = document.getElementById("lightbox-caption");
  const lightboxClose = document.getElementById("lightbox-close");

  function closeLightbox() {
    if (!lightbox) return;
    lightbox.hidden = true;
    document.body.style.overflow = "";
  }

  document.querySelectorAll(".gallery-card").forEach((card) => {
    card.addEventListener("click", () => {
      const img = card.querySelector("img");
      const cap = card.querySelector("figcaption");
      if (!img || !lightbox || !lightboxImg || !lightboxCaption) return;
      lightboxImg.src = img.src;
      lightboxImg.alt = img.alt;
      lightboxCaption.textContent = cap ? cap.textContent : "";
      lightbox.hidden = false;
      document.body.style.overflow = "hidden";
    });
  });

  if (lightboxClose) lightboxClose.addEventListener("click", closeLightbox);
  if (lightbox) {
    lightbox.addEventListener("click", (e) => {
      if (e.target === lightbox) closeLightbox();
    });
  }
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeLightbox();
  });

  // 3b. Custom Cute Select Dropdowns (enhances every <select> on the page)
  const allCustomSelects = [];
  document.querySelectorAll("select").forEach((nativeSelect) => {
    const wrapper = document.createElement("div");
    wrapper.className = "custom-select";
    nativeSelect.parentNode.insertBefore(wrapper, nativeSelect);
    wrapper.appendChild(nativeSelect);
    nativeSelect.classList.add("native-select-hidden");
    nativeSelect.tabIndex = -1;

    const trigger = document.createElement("button");
    trigger.type = "button";
    trigger.className = "custom-select-trigger";
    trigger.setAttribute("aria-haspopup", "listbox");
    trigger.setAttribute("aria-expanded", "false");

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
    chevron.innerHTML = '<polyline points="6 9 12 15 18 9"/>';

    trigger.appendChild(labelSpan);
    trigger.appendChild(chevron);
    wrapper.appendChild(trigger);

    const menu = document.createElement("ul");
    menu.className = "custom-select-menu";
    menu.setAttribute("role", "listbox");
    menu.hidden = true;

    const optionItems = [];
    Array.from(nativeSelect.options).forEach((opt, idx) => {
      const li = document.createElement("li");
      li.className = "custom-select-option" + (idx === nativeSelect.selectedIndex ? " selected" : "");
      li.setAttribute("role", "option");
      li.setAttribute("aria-selected", idx === nativeSelect.selectedIndex ? "true" : "false");
      li.tabIndex = 0;

      const textSpan = document.createElement("span");
      textSpan.textContent = opt.textContent;
      const checkSpan = document.createElement("span");
      checkSpan.className = "custom-select-check";
      checkSpan.setAttribute("aria-hidden", "true");
      checkSpan.textContent = "✓";

      li.appendChild(textSpan);
      li.appendChild(checkSpan);

      function choose() {
        nativeSelect.selectedIndex = idx;
        nativeSelect.dispatchEvent(new Event("change", { bubbles: true }));
        labelSpan.textContent = opt.textContent;
        optionItems.forEach((item, i) => {
          item.classList.toggle("selected", i === idx);
          item.setAttribute("aria-selected", i === idx ? "true" : "false");
        });
        closeMenu();
        trigger.focus();
      }

      li.addEventListener("click", choose);
      li.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          choose();
        } else if (e.key === "ArrowDown") {
          e.preventDefault();
          (optionItems[idx + 1] || optionItems[0]).focus();
        } else if (e.key === "ArrowUp") {
          e.preventDefault();
          (optionItems[idx - 1] || optionItems[optionItems.length - 1]).focus();
        } else if (e.key === "Escape") {
          closeMenu();
          trigger.focus();
        }
      });

      optionItems.push(li);
      menu.appendChild(li);
    });

    wrapper.appendChild(menu);

    function closeMenu() {
      wrapper.classList.remove("open");
      menu.hidden = true;
      trigger.setAttribute("aria-expanded", "false");
    }

    function openMenu() {
      allCustomSelects.forEach((s) => s.close());
      wrapper.classList.add("open");
      menu.hidden = false;
      trigger.setAttribute("aria-expanded", "true");
    }

    trigger.addEventListener("click", () => {
      if (menu.hidden) openMenu();
      else closeMenu();
    });

    trigger.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown" || e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        openMenu();
        (optionItems[nativeSelect.selectedIndex] || optionItems[0]).focus();
      }
    });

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
  if (menuTabs.length && menuPanels.length) {
    menuTabs.forEach((tab) => {
      tab.addEventListener("click", () => {
        const target = tab.getAttribute("data-day-index");
        menuTabs.forEach((t) => {
          const isActive = t.getAttribute("data-day-index") === target;
          t.classList.toggle("active", isActive);
          t.setAttribute("aria-selected", String(isActive));
        });
        menuPanels.forEach((p) => {
          p.hidden = p.getAttribute("data-day-panel") !== target;
        });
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
    if (a11yPanel) {
      a11yPanel.querySelectorAll("[data-a11y]").forEach((btn) => {
        const key = btn.getAttribute("data-a11y");
        if (key === "contrast") btn.classList.toggle("active", !!a11yState.contrast);
        if (key === "grayscale") btn.classList.toggle("active", !!a11yState.grayscale);
        if (key === "links") btn.classList.toggle("active", !!a11yState.links);
        if (key === "readable-font") btn.classList.toggle("active", !!a11yState.readable);
      });
    }
    try {
      localStorage.setItem("kg_a11y", JSON.stringify(a11yState));
    } catch (_) {}
  }

  applyA11y();

  if (a11yToggle && a11yPanel) {
    a11yToggle.addEventListener("click", () => {
      const opening = a11yPanel.hidden;
      a11yPanel.hidden = !opening;
      a11yToggle.setAttribute("aria-expanded", String(opening));
    });

    if (a11yClose) {
      a11yClose.addEventListener("click", () => {
        a11yPanel.hidden = true;
        a11yToggle.setAttribute("aria-expanded", "false");
        a11yToggle.focus();
      });
    }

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
      if (e.key === "Escape" && !a11yPanel.hidden) {
        a11yPanel.hidden = true;
        a11yToggle.setAttribute("aria-expanded", "false");
      }
    });
  }

  // 4. Lead Form -> Google Sheets (Google Apps Script Web App)
  const form = document.getElementById("lead-form");
  const formSuccess = document.getElementById("form-success");
  const demoNotice = document.getElementById("demo-notice");
  const statusEl = document.getElementById("form-status");
  const submitBtn = document.getElementById("form-submit-btn");

  if (form && submitBtn) {
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (statusEl) statusEl.textContent = "";

      // Basic native validation
      if (!form.checkValidity()) {
        form.reportValidity();
        return;
      }

      // Honeypot check (if filled by a bot, silently pretend success)
      const hp = form.querySelector('input[name="website"]');
      if (hp && hp.value.trim() !== "") {
        form.hidden = true;
        if (formSuccess) formSuccess.hidden = false;
        return;
      }

      const endpoint = (form.dataset.endpoint || "").trim();
      const isDemo = form.dataset.demo === "true" || !endpoint;
      const payload = {
        parentName: form.parentName.value.trim(),
        phone: form.phone.value.trim(),
        childAge: form.childAge.value.trim(),
        startDate: form.startDate.value,
        contactPref:
          (form.querySelector('input[name="contactPref"]:checked') || {}).value || "",
        notes: form.notes.value.trim(),
        language: form.dataset.lang || "he",
        pageUrl: window.location.href,
      };

      submitBtn.disabled = true;
      submitBtn.textContent = form.dataset.submitting || "...";

      try {
        if (isDemo) {
          await new Promise((r) => setTimeout(r, 450));
          form.hidden = true;
          if (formSuccess) formSuccess.hidden = false;
          if (demoNotice) demoNotice.hidden = false;
          return;
        }

        // Google Apps Script Web Apps work reliably with no-cors JSON/form POST
        await fetch(endpoint, {
          method: "POST",
          mode: "no-cors",
          headers: { "Content-Type": "text/plain;charset=utf-8" },
          body: JSON.stringify(payload),
        });

        form.hidden = true;
        if (formSuccess) formSuccess.hidden = false;
      } catch (err) {
        if (statusEl) {
          statusEl.textContent = form.dataset.errorMsg || "Error sending form.";
        }
        submitBtn.disabled = false;
        submitBtn.textContent = form.dataset.submitLabel || "Submit";
      }
    });
  }
})();
