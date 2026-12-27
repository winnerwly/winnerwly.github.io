(function () {
  const root = document.documentElement;
  const themeToggle = document.getElementById('theme-toggle');
  const menuToggle = document.getElementById('menu-toggle');
  const navigation = document.getElementById('site-navigation');
  const menu = document.getElementById('site-menu');
  const compactNavigation = window.matchMedia('(max-width: 780px)');

  function updateThemeLabel() {
    const label = root.dataset.theme === 'light' ? '切换到深色模式' : '切换到浅色模式';
    themeToggle.setAttribute('aria-label', label);
    themeToggle.title = label;
  }

  updateThemeLabel();
  themeToggle.hidden = false;
  themeToggle.addEventListener('click', function () {
    const theme = root.dataset.theme === 'light' ? 'dark' : 'light';
    root.dataset.theme = theme;
    updateThemeLabel();
    try {
      localStorage.setItem('theme-preference', theme);
    } catch (error) {
      // The current page still uses the selected palette.
    }
  });

  if (typeof menu.showModal === 'function') {
    const controls = menuToggle.parentElement;
    const closeButton = menu.querySelector('.site-menu-close');

    function syncNavigation() {
      if (compactNavigation.matches) {
        menu.append(navigation);
        menuToggle.hidden = false;
      } else {
        menu.close();
        controls.before(navigation);
        menuToggle.hidden = true;
        menuToggle.setAttribute('aria-expanded', 'false');
      }
    }

    syncNavigation();
    compactNavigation.addEventListener('change', syncNavigation);
    menuToggle.addEventListener('click', function () {
      menu.showModal();
      menuToggle.setAttribute('aria-expanded', 'true');
    });
    closeButton.addEventListener('click', function () {
      menu.close();
    });
    menu.addEventListener('click', function (event) {
      if (event.target !== menu) return;
      const bounds = menu.getBoundingClientRect();
      if (event.clientX < bounds.left || event.clientX > bounds.right ||
          event.clientY < bounds.top || event.clientY > bounds.bottom) {
        menu.close();
      }
    });
    menu.addEventListener('close', function () {
      if (menu.open) return;
      menuToggle.setAttribute('aria-expanded', 'false');
      if (!menuToggle.hidden) menuToggle.focus();
    });
  }

  const contents = document.getElementById('article-toc');
  if (!contents) return;

  const wideArticle = window.matchMedia('(min-width: 1180px)');
  const list = contents.querySelector('.toc-list');
  const expand = document.getElementById('toc-expand');
  const summary = contents.querySelector('summary');
  const sections = Array.from(list.querySelectorAll('.toc-link'), link => {
    link.title = link.textContent.trim();
    return { link, heading: document.getElementById(decodeURIComponent(link.hash.slice(1))) };
  }).filter(section => section.heading);
  if (!sections.length) return;

  let currentLink;
  let frame;

  function revealCurrentLink() {
    if (!wideArticle.matches || !contents.open || !currentLink) return;
    const bounds = list.getBoundingClientRect();
    const item = currentLink.getBoundingClientRect();
    // 仅移动目录，避免 scrollIntoView 同时改变正文的滚动位置。
    if (item.top < bounds.top) {
      list.scrollTop -= bounds.top - item.top + item.height;
    } else if (item.bottom > bounds.bottom) {
      list.scrollTop += item.bottom - bounds.bottom + item.height;
    }
  }

  function updateCurrentLink() {
    frame = null;
    const offset = parseFloat(getComputedStyle(root).scrollPaddingTop) + 4;
    let active = sections[0];
    for (const section of sections) {
      if (section.heading.getBoundingClientRect().top > offset) break;
      active = section;
    }
    // 篇末多个标题可能共用同一滚动位置，优先保留本次锚点指向的章节。
    if (window.scrollY + window.innerHeight >= root.scrollHeight - 1) {
      const target = sections.find(section => section.heading.matches(':target'));
      if (target && target.heading.getBoundingClientRect().top >= offset - 5) {
        active = target;
      } else if (window.scrollY > 0) {
        active = sections[sections.length - 1];
      }
    }
    if (currentLink === active.link) return;
    if (currentLink) currentLink.removeAttribute('aria-current');
    currentLink = active.link;
    currentLink.setAttribute('aria-current', 'location');
    revealCurrentLink();
  }

  function scheduleUpdate() {
    if (!frame) frame = requestAnimationFrame(updateCurrentLink);
  }

  function updateToggle() {
    summary.title = contents.open ? '收起目录' : '展开目录';
    revealCurrentLink();
  }

  function setContentsOpen() {
    contents.open = wideArticle.matches;
    updateToggle();
  }

  if (list.querySelector('.toc-child')) {
    expand.hidden = false;
    list.classList.add('is-compact');
    expand.addEventListener('click', function () {
      const expanded = !list.classList.toggle('is-compact');
      expand.setAttribute('aria-expanded', String(expanded));
      expand.textContent = expanded ? '收起层级' : '展开全部';
    });
  }

  setContentsOpen();
  updateCurrentLink();
  contents.addEventListener('toggle', updateToggle);
  wideArticle.addEventListener('change', setContentsOpen);
  window.addEventListener('scroll', scheduleUpdate, { passive: true });
  window.addEventListener('resize', scheduleUpdate);
  window.addEventListener('hashchange', scheduleUpdate);
  new ResizeObserver(scheduleUpdate).observe(document.querySelector('.article-content'));
  new ResizeObserver(revealCurrentLink).observe(list);
})();
