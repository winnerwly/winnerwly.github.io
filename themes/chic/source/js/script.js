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

  const tagSearch = document.getElementById('tag-search');
  if (tagSearch) {
    const filter = tagSearch.closest('.tag-filter');
    const status = filter.querySelector('.tag-filter-status');
    const clear = filter.querySelector('.tag-filter-clear');
    const random = filter.querySelector('.tag-random');
    const explorer = document.getElementById('tag-explorer');
    const trail = explorer.querySelector('.tag-explorer-trail');
    const back = explorer.querySelector('.tag-explorer-back');
    const preview = explorer.querySelector('.tag-explorer-content');
    const history = [];
    const tags = [...document.querySelectorAll('#tag-index [data-tag-name]')].map(item => ({
      item,
      name: item.dataset.tagName.normalize('NFKC').toLowerCase(),
      link: item.querySelector('a'),
      template: item.querySelector('template')
    }));

    function filterTags() {
      const query = tagSearch.value.normalize('NFKC').trim().toLowerCase();
      let matches = 0;
      tags.forEach(({item, name}) => {
        const visible = name.includes(query);
        item.hidden = !visible;
        if (visible) matches++;
      });
      status.textContent = matches ? `显示 ${matches} 个标签` : '没有找到匹配的标签';
      clear.disabled = tagSearch.value === '';
      random.disabled = matches === 0;
    }

    function renderDiscovery() {
      const current = history[history.length - 1];
      tags.forEach(tag => tag.link.classList.toggle('is-discovered', tag === current));
      preview.replaceChildren(current.template.content.cloneNode(true));
      trail.replaceChildren(...history.slice(-4).map((tag, index, recent) => {
        const step = document.createElement('li');
        step.textContent = tag.item.dataset.tagName;
        if (index === recent.length - 1) step.setAttribute('aria-current', 'step');
        return step;
      }));
      back.hidden = history.length < 2;
      explorer.hidden = false;
      preview.querySelector('h2').focus();
    }

    tagSearch.addEventListener('input', filterTags);
    tagSearch.addEventListener('keydown', function (event) {
      if (event.key === 'Enter' && !event.isComposing) {
        document.querySelector('#tag-index li:not([hidden]) a')?.focus();
      }
    });
    clear.addEventListener('click', function () {
      tagSearch.value = '';
      tagSearch.focus();
      filterTags();
    });
    random.addEventListener('click', function () {
      const visible = tags.filter(({item}) => !item.hidden);
      const current = history[history.length - 1];
      const choices = visible.length > 1 ? visible.filter(tag => tag !== current) : visible;
      const selection = choices[Math.floor(Math.random() * choices.length)];
      if (!selection) return;
      if (selection !== current) history.push(selection);
      renderDiscovery();
    });
    preview.addEventListener('click', function (event) {
      const related = event.target.closest('[data-related-tag]');
      if (!related) return;
      history.push(tags[Number(related.dataset.relatedTag)]);
      renderDiscovery();
    });
    back.addEventListener('click', function () {
      history.pop();
      renderDiscovery();
    });
    filterTags();
    filter.hidden = false;
  }

  const photoViewer = document.querySelector('.photo-viewer');
  if (photoViewer && typeof photoViewer.showModal === 'function') {
    const photos = [...document.querySelectorAll('.photo-grid a')].filter(link => link.querySelector('img'));
    const preview = photoViewer.querySelector('.photo-preview');
    const position = photoViewer.querySelector('.photo-position');
    const previous = photoViewer.querySelector('.photo-prev');
    const next = photoViewer.querySelector('.photo-next');
    let current = 0;
    let opener;

    function showPhoto(index) {
      current = (index + photos.length) % photos.length;
      preview.src = photos[current].href;
      preview.alt = photos[current].querySelector('img').alt;
      position.textContent = `第 ${current + 1} / ${photos.length} 张`;
    }

    photos.forEach((link, index) => {
      link.addEventListener('click', function (event) {
        if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        opener = link;
        showPhoto(index);
        photoViewer.showModal();
      });
    });
    previous.disabled = next.disabled = photos.length < 2;
    previous.addEventListener('click', () => showPhoto(current - 1));
    next.addEventListener('click', () => showPhoto(current + 1));
    photoViewer.querySelector('.photo-close').addEventListener('click', () => photoViewer.close());
    photoViewer.addEventListener('keydown', function (event) {
      if (photos.length < 2 || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
      event.preventDefault();
      showPhoto(current + (event.key === 'ArrowLeft' ? -1 : 1));
    });
    photoViewer.addEventListener('close', function () {
      opener?.focus();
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
