/* ============================================
   Carousel Maker — Core Application Logic
   ============================================ */

(function () {
  'use strict';

  // ---- Configuration ----
  // Slides live in the project's root output/ folder (gitignored), NOT in this
  // skill dir. Path is relative to index.html: .claude/skills/carousel-maker/ → repo root.
  const SLIDES_DIR = '../../../output/carousel/';
  const SLIDE_FILES = ['01.md', '02.md', '03.md', '04.md'];
  const SLIDE_SIZE = 1080;

  // ---- State ----
  let slides = [];       // Array of { raw, meta, html }
  let currentIndex = 0;
  let isExporting = false;

  // ---- DOM References ----
  const slideContent = document.getElementById('slideContent');
  const slideContainer = document.getElementById('slideContainer');
  const slideDots = document.getElementById('slideDots');
  const slideCounter = document.getElementById('slideCounter');
  const thumbnailStrip = document.getElementById('thumbnailStrip');
  const prevBtn = document.getElementById('prevBtn');
  const nextBtn = document.getElementById('nextBtn');
  const exportBtn = document.getElementById('exportBtn');
  const exportOverlay = document.getElementById('exportOverlay');
  const exportText = document.getElementById('exportText');
  const printContainer = document.getElementById('printContainer');

  // ---- Markdown Setup ----
  function setupMarked() {
    const renderer = new marked.Renderer();

    renderer.code = function (code, language) {
      let text = code, lang = language;
      if (typeof code === 'object' && code !== null) {
        text = code.text;
        lang = code.lang;
      }

      if (lang === 'mermaid') {
        return '<div class="mermaid-wrapper"><pre class="mermaid">' + text + '</pre></div>';
      }

      if (lang && hljs.getLanguage(lang)) {
        const highlighted = hljs.highlight(text, { language: lang }).value;
        return '<pre><code class="hljs language-' + lang + '">' + highlighted + '</code></pre>';
      }

      const auto = hljs.highlightAuto(text).value;
      return '<pre><code class="hljs">' + auto + '</code></pre>';
    };

    marked.setOptions({
      renderer: renderer,
      gfm: true,
      breaks: true
    });
  }

  // ---- Frontmatter Parsing ----
  function parseFrontmatter(raw) {
    const match = raw.match(/^---\s*\n([\s\S]*?)\n---\s*\n([\s\S]*)$/);
    if (!match) return { meta: {}, body: raw };

    const meta = {};
    match[1].split('\n').forEach(line => {
      const idx = line.indexOf(':');
      if (idx > 0) {
        const key = line.slice(0, idx).trim();
        const val = line.slice(idx + 1).trim();
        meta[key] = val;
      }
    });
    return { meta, body: match[2] };
  }

  // ---- Load Slides ----
  async function loadSlides() {
    const loaded = [];

    for (const file of SLIDE_FILES) {
      try {
        const res = await fetch(SLIDES_DIR + file);
        if (!res.ok) throw new Error('Not found');
        const raw = await res.text();
        const { meta, body } = parseFrontmatter(raw);
        const html = marked.parse(body);
        loaded.push({ raw, meta, html, file });
      } catch (e) {
        console.warn(`Could not load ${file}:`, e.message);
      }
    }

    if (loaded.length === 0) {
      loaded.push({
        raw: '',
        meta: { layout: 'cover' },
        html: '<h1>Carousel Maker</h1><p>Place your markdown files in the project\'s <code>output/carousel/</code> directory.</p><p>Files should be named <code>01.md</code>, <code>02.md</code>, etc.</p>',
        file: 'default'
      });
    }

    slides = loaded;
  }

  // ---- Render Current Slide ----
  async function renderSlide(index) {
    const slide = slides[index];

    slideContent.innerHTML = slide.html;
    slideContent.className = 'slide-content fade-in';

    if (slide.meta.layout) {
      slideContent.classList.add('layout-' + slide.meta.layout);
    }

    if (slide.meta.accent) {
      document.documentElement.style.setProperty('--accent', slide.meta.accent);
      document.documentElement.style.setProperty('--accent-light', slide.meta.accent);
    } else {
      document.documentElement.style.setProperty('--accent', '#818cf8');
      document.documentElement.style.setProperty('--accent-light', '#a5b4fc');
    }

    await renderMermaid(slideContent);

    renderDots();
    slideCounter.textContent = `${index + 1} / ${slides.length}`;
    prevBtn.disabled = index === 0;
    nextBtn.disabled = index === slides.length - 1;
    updateThumbnails();
  }

  // ---- Mermaid Rendering ----
  async function renderMermaid(container) {
    const mermaidEls = container.querySelectorAll('.mermaid');
    if (mermaidEls.length === 0) return;

    try {
      mermaid.initialize({
        startOnLoad: false,
        theme: 'dark',
        themeVariables: {
          darkMode: true,
          background: '#0a0a0f',
          primaryColor: '#6c63ff',
          primaryTextColor: '#e8e8ed',
          primaryBorderColor: '#6c63ff',
          lineColor: '#5a5a6e',
          secondaryColor: '#1a1a2e',
          tertiaryColor: '#12121a',
          fontFamily: 'Inter, sans-serif'
        }
      });

      for (let i = 0; i < mermaidEls.length; i++) {
        const el = mermaidEls[i];
        const code = el.textContent;
        const id = 'mermaid-' + Date.now() + '-' + i;
        const { svg } = await mermaid.render(id, code);
        el.outerHTML = '<div class="mermaid-wrapper">' + svg + '</div>';
      }
    } catch (e) {
      console.warn('Mermaid rendering error:', e);
    }
  }

  // ---- Dots Indicator ----
  function renderDots() {
    slideDots.innerHTML = '';
    for (let i = 0; i < slides.length; i++) {
      const dot = document.createElement('div');
      dot.className = 'slide-dot' + (i === currentIndex ? ' active' : '');
      dot.addEventListener('click', () => goToSlide(i));
      slideDots.appendChild(dot);
    }
  }

  // Build dots HTML for a specific slide index (used in print)
  function buildDotsHTML(activeIndex) {
    let html = '';
    for (let i = 0; i < slides.length; i++) {
      html += '<div class="slide-dot' + (i === activeIndex ? ' active' : '') + '"></div>';
    }
    return html;
  }

  // ---- Thumbnails ----
  function buildThumbnails() {
    thumbnailStrip.innerHTML = '';
    for (let i = 0; i < slides.length; i++) {
      const thumb = document.createElement('div');
      thumb.className = 'thumbnail' + (i === currentIndex ? ' active' : '');
      thumb.innerHTML = '<span class="thumbnail-number">' + (i + 1) + '</span>';
      thumb.addEventListener('click', () => goToSlide(i));
      thumbnailStrip.appendChild(thumb);
    }
  }

  function updateThumbnails() {
    const thumbs = thumbnailStrip.querySelectorAll('.thumbnail');
    thumbs.forEach((t, i) => {
      t.classList.toggle('active', i === currentIndex);
    });
  }

  // ---- Navigation ----
  function goToSlide(index) {
    if (index < 0 || index >= slides.length || isExporting) return;
    currentIndex = index;
    renderSlide(currentIndex);
  }

  function nextSlide() { goToSlide(currentIndex + 1); }
  function prevSlide() { goToSlide(currentIndex - 1); }

  // ---- Keyboard Navigation ----
  function handleKeydown(e) {
    if (isExporting) return;
    switch (e.key) {
      case 'ArrowRight':
      case 'ArrowDown':
        e.preventDefault();
        nextSlide();
        break;
      case 'ArrowLeft':
      case 'ArrowUp':
        e.preventDefault();
        prevSlide();
        break;
      case 'Home':
        e.preventDefault();
        goToSlide(0);
        break;
      case 'End':
        e.preventDefault();
        goToSlide(slides.length - 1);
        break;
    }
  }

  // ---- Touch / Swipe ----
  let touchStartX = 0;
  let touchStartY = 0;

  function handleTouchStart(e) {
    touchStartX = e.touches[0].clientX;
    touchStartY = e.touches[0].clientY;
  }

  function handleTouchEnd(e) {
    const dx = e.changedTouches[0].clientX - touchStartX;
    const dy = e.changedTouches[0].clientY - touchStartY;
    if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 50) {
      if (dx < 0) nextSlide();
      else prevSlide();
    }
  }

  // ---- PDF Export via dom-to-image-more + jsPDF ----
  // dom-to-image-more uses SVG foreignObject — the browser's own renderer
  // draws the DOM, so ALL CSS works: gradients, pseudo-elements, backdrop-filter.
  // Then jsPDF packs the images into a PDF for auto-download. No print dialog.
  async function exportPDF() {
    if (isExporting) return;
    isExporting = true;
    exportOverlay.classList.add('visible');
    exportText.textContent = 'Preparing slides...';

    try {
      // Build every slide into the offscreen container so we can capture them
      printContainer.innerHTML = '';
      printContainer.style.display = 'block';

      const builtSlides = [];

      for (let i = 0; i < slides.length; i++) {
        exportText.textContent = `Building slide ${i + 1} of ${slides.length}...`;

        const slide = slides[i];

        const inner = document.createElement('div');
        inner.className = 'slide';
        inner.style.width = SLIDE_SIZE + 'px';
        inner.style.height = SLIDE_SIZE + 'px';

        const dots = document.createElement('div');
        dots.className = 'slide-dots';
        dots.innerHTML = buildDotsHTML(i);

        const content = document.createElement('div');
        content.className = 'slide-content';
        if (slide.meta.layout) {
          content.classList.add('layout-' + slide.meta.layout);
        }
        content.innerHTML = slide.html;

        const footer = document.createElement('div');
        footer.className = 'slide-footer';
        footer.innerHTML =
          '<div class="author-info">' +
            '<div class="author-details">' +
              '<a href="https://www.linkedin.com/in/md-faysal-030800147/" target="_blank" class="author-name">Md Faysal</a>' +
              '<span class="author-role">Sr. Machine Learning Engineer</span>' +
            '</div>' +
          '</div>';

        inner.appendChild(dots);
        inner.appendChild(content);
        inner.appendChild(footer);
        printContainer.appendChild(inner);

        await renderMermaid(content);
        await delay(150);

        builtSlides.push(inner);
      }

      // Let fonts + images settle
      await delay(600);

      // Capture each slide to PNG using dom-to-image-more
      const { jsPDF } = window.jspdf;
      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'px',
        format: [SLIDE_SIZE, SLIDE_SIZE],
        hotfixes: ['px_scaling']
      });

      const SCALE = 2; // 2x resolution — good quality at much smaller file size
      const JPEG_QUALITY = 0.85; // 85% JPEG quality

      for (let i = 0; i < builtSlides.length; i++) {
        exportText.textContent = `Capturing slide ${i + 1} of ${builtSlides.length}...`;

        const node = builtSlides[i];
        const dataUrl = await domtoimage.toJpeg(node, {
          quality: JPEG_QUALITY,
          width: SLIDE_SIZE * SCALE,
          height: SLIDE_SIZE * SCALE,
          style: {
            transform: 'scale(' + SCALE + ')',
            transformOrigin: 'top left',
            width: SLIDE_SIZE + 'px',
            height: SLIDE_SIZE + 'px'
          },
          bgcolor: '#0a0a0f'
        });

        if (i > 0) pdf.addPage([SLIDE_SIZE, SLIDE_SIZE]);
        pdf.addImage(dataUrl, 'JPEG', 0, 0, SLIDE_SIZE, SLIDE_SIZE, undefined, 'FAST');
      }

      exportText.textContent = 'Saving PDF...';
      pdf.save('carousel-slides.pdf');

      // Clean up offscreen container
      printContainer.innerHTML = '';
      printContainer.style.display = 'none';

    } catch (e) {
      console.error('PDF export error:', e);
      alert('Failed to export PDF. See console for details.');
      printContainer.innerHTML = '';
      printContainer.style.display = 'none';
    } finally {
      isExporting = false;
      exportOverlay.classList.remove('visible');
    }
  }

  function delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  // ---- Viewport Scaling ----
  function scaleSlide() {
    const viewport = document.querySelector('.slide-viewport');
    if (!viewport) return;

    const availableHeight = viewport.clientHeight - 40;
    const availableWidth = viewport.clientWidth - 180;
    const scale = Math.min(
      availableWidth / SLIDE_SIZE,
      availableHeight / SLIDE_SIZE,
      1
    );

    slideContainer.style.transform = `scale(${scale})`;
  }

  // ---- Init ----
  async function init() {
    setupMarked();
    await loadSlides();
    buildThumbnails();
    await renderSlide(0);
    scaleSlide();

    prevBtn.addEventListener('click', prevSlide);
    nextBtn.addEventListener('click', nextSlide);
    exportBtn.addEventListener('click', exportPDF);
    document.addEventListener('keydown', handleKeydown);
    slideContainer.addEventListener('touchstart', handleTouchStart, { passive: true });
    slideContainer.addEventListener('touchend', handleTouchEnd, { passive: true });
    window.addEventListener('resize', scaleSlide);
  }

  init().catch(err => {
    console.error('Initialization error:', err);
    slideContent.innerHTML = '<h2>Error loading slides</h2><p>' + err.message + '</p>';
  });
})();
