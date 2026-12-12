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
  function setContentsOpen() {
    contents.open = wideArticle.matches;
  }
  setContentsOpen();
  wideArticle.addEventListener('change', setContentsOpen);

  document.addEventListener('DOMContentLoaded', function () {
    if (!window.tocbot) return;

    const expand = document.getElementById('toc-expand');
    const list = contents.querySelector('.tocbot-list');
    const hasNestedHeadings = Boolean(list.querySelector('ol ol, ul ul'));

    function renderContents(expanded) {
      const headingOffset = parseFloat(getComputedStyle(root).scrollPaddingTop);
      window.tocbot.init({
        tocSelector: '.tocbot-list',
        contentSelector: '.article-content',
        headingSelector: 'h1, h2, h3, h4, h5, h6',
        collapseDepth: expanded ? 6 : 1,
        orderedList: false,
        scrollSmooth: !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
        scrollSmoothOffset: -headingOffset,
        headingsOffset: headingOffset + 4
      });
      expand.setAttribute('aria-expanded', String(expanded));
      expand.textContent = expanded ? '收起层级' : '展开全部';
    }

    renderContents(false);
    expand.hidden = !hasNestedHeadings;
    expand.addEventListener('click', function () {
      renderContents(expand.getAttribute('aria-expanded') === 'false');
    });
  });
})();
