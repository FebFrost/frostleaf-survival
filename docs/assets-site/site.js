(() => {
  const NAV_ITEMS = [
    { id: 'index', href: './index.html', title: '更新日志', en: 'CHANGELOG', icon: '<path d="M4 6h16M4 12h16M4 18h10" stroke="currentColor" stroke-width="2" fill="none"/>' },
    { id: 'iterations', href: './iterations.html', title: '从反馈到改动', en: '74 ROUNDS', icon: '<path d="M3 5h7v14H3zM14 5h7v14h-7zM5 9h3m-3 4h3m8-4h3m-3 4h3" stroke="currentColor" stroke-width="1.6" fill="none"/>' },
    { id: 'first-night', href: './first-night.html', title: '第一夜', en: 'NEW STORY', icon: '<path d="M19 16A9 9 0 0 1 8 4a9 9 0 1 0 11 12Z" fill="none" stroke="currentColor" stroke-width="2"/>' },
    { id: 'main-story', href: './main-story.html', title: '原型主线总图', en: 'STORY', icon: '<path d="M3 6h12a3 3 0 0 1 0 6H8a3 3 0 0 0 0 6h13m-4-4 4 4-4 4" fill="none" stroke="currentColor" stroke-width="2"/>' },
    { id: 'lineage', href: './lineage.html', title: '游戏设计谱系', en: 'LINEAGE', icon: '<path d="M5 6v12h5M5 12h12V6m0 6v6" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M2 3h6v5H2zm12 0h6v5h-6zm0 13h6v5h-6zM7 16h5v5H7z" fill="currentColor"/>' },
    { id: 'model-comparison', href: './model-comparison.html', title: '模型对比', en: 'MODELS', icon: '<path d="M12 3 3 8v9l9 5 9-5V8zM3 8l9 5 9-5m-9 5v9" fill="none" stroke="currentColor" stroke-width="1.8"/>' },
    { id: 'animation', href: './animation.html', title: '动画系统', en: 'ANIMATION', icon: '<rect x="3" y="5" width="18" height="14" stroke="currentColor" stroke-width="1.8" fill="none"/><polygon points="10,9 16,12 10,15" fill="currentColor"/>' },
    { id: 'ui', href: './ui.html', title: 'UI 与视觉', en: 'UI / HUD', icon: '<rect x="3" y="4" width="18" height="16" stroke="currentColor" stroke-width="1.8" fill="none"/><line x1="3" y1="9" x2="21" y2="9" stroke="currentColor" stroke-width="1.5"/><line x1="9" y1="9" x2="9" y2="20" stroke="currentColor" stroke-width="1.5"/>' },
    { id: 'character', href: './character.html', title: '人物与双皮肤', en: 'CHARACTER', icon: '<circle cx="12" cy="8" r="4" stroke="currentColor" stroke-width="1.8" fill="none"/><path d="M5 20c0-4 3-6 7-6s7 2 7 6" stroke="currentColor" stroke-width="1.8" fill="none"/>' },
    { id: 'assets', href: './assets.html', title: '场景与素材', en: 'ASSETS', icon: '<polygon points="3,19 9,10 14,15 17,11 21,19" stroke="currentColor" stroke-width="1.8" fill="none"/>' },
    { id: 'gameplay', href: './gameplay.html', title: '交互与机制', en: 'GAMEPLAY', icon: '<circle cx="12" cy="12" r="3" stroke="currentColor" stroke-width="1.8" fill="none"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M5 17l2 2" stroke="currentColor" stroke-width="1.6"/>' },
    { id: 'audio', href: './audio.html', title: '音效与音乐', en: 'AUDIO', icon: '<path d="M9 18V6l10-2v12" stroke="currentColor" stroke-width="1.8" fill="none"/><circle cx="6.5" cy="18" r="2.5" stroke="currentColor" stroke-width="1.8" fill="none"/><circle cx="16.5" cy="16" r="2.5" stroke="currentColor" stroke-width="1.8" fill="none"/>' },
  ];

  // Auto-resolve shared game assets path:
  // On GitHub Pages (_site/assets/...) => ./assets/
  // If opened directly from repo root dev server (/docs/...) => ../public/assets/
  window.GAME_ASSETS = location.pathname.includes('/docs/') ? '../public/assets' : './assets';

  function mountShell() {
    const pageId = document.body.dataset.page || 'index';
    const nightLink = document.querySelector('[data-play-night]');
    if (nightLink && location.pathname.startsWith('/docs/')) nightLink.href = '../first-night.html';
    const navHtml = NAV_ITEMS.map((item) => `
      <li class="nav-item">
        <a href="${item.href}" class="${item.id === pageId ? 'active' : ''}">
          <svg viewBox="0 0 24 24">${item.icon}</svg>
          <span>${item.title}</span>
          <span class="nav-en">${item.en}</span>
        </a>
      </li>
    `).join('');

    const sidebar = document.createElement('aside');
    sidebar.className = 'sidebar';
    sidebar.id = 'sidebar';
    sidebar.innerHTML = `
      <div class="brand">
        <div class="brand-kicker">RHODES NORTH SECTOR 04</div>
        <div class="brand-title">FROSTLEAF SURVIVAL</div>
        <div class="brand-sub">
          <span>HD-2D 重制开发志</span>
          <span class="ver-pill">3.1 · 第一夜</span>
        </div>
      </div>
      <div class="nav-section-label">Documentation</div>
      <ul class="nav-list">${navHtml}</ul>
      <div class="sidebar-foot">
        <a class="side-btn primary" href="${location.pathname.startsWith('/docs/') ? '../' : './play/'}" target="_blank" rel="noopener">
          <svg viewBox="0 0 24 24"><polygon points="6,4 20,12 6,20" fill="currentColor"/></svg>
          <span>在线试玩 Demo</span>
        </a>
        <a class="side-btn" href="https://github.com/FebFrost/frostleaf-survival" target="_blank" rel="noopener">
          <svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 2a10 10 0 0 0-3.16 19.49c.5.09.68-.22.68-.48v-1.7c-2.78.6-3.37-1.34-3.37-1.34-.45-1.16-1.11-1.47-1.11-1.47-.91-.62.07-.61.07-.61 1 .07 1.53 1.03 1.53 1.03.9 1.53 2.36 1.09 2.93.83.09-.65.35-1.09.64-1.34-2.22-.25-4.56-1.11-4.56-4.95 0-1.09.39-1.98 1.03-2.68-.1-.25-.45-1.27.1-2.65 0 0 .84-.27 2.75 1.02a9.56 9.56 0 0 1 5 0c1.91-1.29 2.75-1.02 2.75-1.02.55 1.38.2 2.4.1 2.65.64.7 1.03 1.59 1.03 2.68 0 3.85-2.34 4.7-4.57 4.95.36.31.68.92.68 1.85v2.74c0 .27.18.58.69.48A10 10 0 0 0 12 2Z"/></svg>
          <span>GitHub 仓库</span>
        </a>
      </div>
    `;

    const mobileBar = document.createElement('div');
    mobileBar.className = 'mobile-bar';
    mobileBar.innerHTML = `
      <span style="font-weight:900;letter-spacing:0.8px;">FROSTLEAF <span style="color:var(--red);">DEVLOG</span></span>
      <button class="menu-toggle" id="menu-toggle">目录 ☰</button>
    `;

    const backdrop = document.createElement('div');
    backdrop.className = 'drawer-backdrop';
    backdrop.id = 'drawer-backdrop';

    const shell = document.querySelector('.shell');
    if (shell) {
      document.body.insertBefore(mobileBar, shell);
      shell.insertBefore(sidebar, shell.firstChild);
      document.body.appendChild(backdrop);

      const toggle = () => {
        sidebar.classList.toggle('open');
        backdrop.classList.toggle('open');
      };
      mobileBar.querySelector('#menu-toggle').addEventListener('click', toggle);
      backdrop.addEventListener('click', toggle);
    }

    // Bind data-game-src images dynamically to window.GAME_ASSETS
    document.querySelectorAll('img[data-game-src]').forEach((img) => {
      img.src = `${window.GAME_ASSETS}/${img.dataset.gameSrc}`;
    });

    // Global image lightbox
    const lb = document.createElement('div');
    lb.className = 'lightbox';
    lb.innerHTML = '<img alt="preview" />';
    document.body.appendChild(lb);
    const lbImg = lb.querySelector('img');
    document.addEventListener('click', (e) => {
      const target = e.target;
      if (target && target.matches('.figure img, img.zoomable')) {
        lbImg.src = target.src;
        lb.classList.add('open');
      }
    });
    lb.addEventListener('click', () => lb.classList.remove('open'));
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') lb.classList.remove('open');
    });
  }

  // ===== Interactive 14-Action Dual-Skin Sprite Lab (animation.html) =====
  const ACTIONS_META = [
    { key: 'idle', label: 'IDLE · 待机呼吸', frames: 4, fps: 5, group: '基础' },
    { key: 'walk', label: 'WALK · 行走步态', frames: 8, fps: 10, group: '移动' },
    { key: 'run', label: 'RUN · 冲刺奔跑', frames: 8, fps: 12, group: '移动' },
    { key: 'jump', label: 'JUMP · 起跳/滞空/下落', frames: 4, fps: 6, group: '移动' },
    { key: 'axe', label: 'AXE · 霜刃战术手斧', frames: 6, fps: 11, group: '近战' },
    { key: 'crowbar', label: 'CROWBAR · 重型撬棍挥击', frames: 6, fps: 12, group: '近战', isNew: true },
    { key: 'aim_pistol', label: 'AIM PISTOL · 手枪瞄准射击', frames: 4, fps: 7, group: '枪械' },
    { key: 'aim_walk_pistol', label: 'AIM WALK PISTOL · 持手枪移动', frames: 8, fps: 9, group: '枪械' },
    { key: 'reload_pistol', label: 'RELOAD PISTOL · P45 手枪换弹', frames: 6, fps: 6, group: '换弹', isNew: true },
    { key: 'aim_mp5', label: 'AIM MP5 · MP5 瞄准射击', frames: 4, fps: 7, group: '枪械' },
    { key: 'aim_walk_mp5', label: 'AIM WALK MP5 · 持 MP5 移动', frames: 8, fps: 9, group: '枪械' },
    { key: 'reload_mp5', label: 'RELOAD MP5 · MP5 换弹 + HK 拍栓', frames: 6, fps: 6, group: '换弹', isNew: true },
    { key: 'hurt', label: 'HURT · 受击硬直', frames: 4, fps: 10, group: '状态', isNew: true },
    { key: 'death', label: 'DEATH · 倒地伏雪', frames: 6, fps: 7, group: '状态', isNew: true },
  ];

  function initAnimationLab() {
    const grid = document.getElementById('anim-lab-grid');
    if (!grid) return;

    let skinMode = 'both';
    let bgMode = 'bg-snow';
    let speedMul = 1;
    let playing = true;
    const states = ACTIONS_META.map((a) => ({ ...a, idx: 0, acc: 0 }));

    function renderGrid() {
      grid.innerHTML = states.map((a, idx) => {
        const num = String(idx + 1).padStart(2, '0');
        const skins = skinMode === 'both' ? ['base', 'coat'] : [skinMode];
        const dots = Array.from({ length: a.frames }, (_, i) =>
          `<div class="strip-dot ${i === a.idx ? 'cur' : ''}" data-act="${a.key}" data-frame="${i}" title="Frame ${i + 1}"></div>`
        ).join('');

        return `
          <div class="anim-card" data-card="${a.key}">
            <div class="anim-hdr">
              <div>
                <span class="anim-idx">#${num}</span>
                <strong style="font-size:14px;">${a.label}</strong>
              </div>
              <div style="display:flex;gap:6px;align-items:center;">
                ${a.isNew ? '<span class="badge red">NEW</span>' : ''}
                <span class="badge green">${a.frames}F · ${a.fps} FPS</span>
              </div>
            </div>
            <div class="anim-stages ${skins.length === 1 ? 'single' : ''}">
              ${skins.map((sk) => `
                <div class="stage-box">
                  <div class="stage-label">
                    <span class="${sk}">${sk === 'base' ? '原始无袖 #04' : '红黑外套 #02'}</span>
                    <span class="f-counter" data-counter="${a.key}-${sk}">F${a.idx + 1}/${a.frames}</span>
                  </div>
                  <div class="stage-canvas ${bgMode}">
                    <img data-sprite="${a.key}-${sk}" src="${window.GAME_ASSETS}/characters/frostleaf_v2/${sk}/${a.key}/${a.key}_${a.idx}.png" alt="${a.key} ${sk}" />
                    <div class="stage-footline"></div>
                  </div>
                </div>
              `).join('')}
            </div>
            <div class="strip-dots">${dots}</div>
          </div>
        `;
      }).join('');
    }

    function syncFrames() {
      const skins = skinMode === 'both' ? ['base', 'coat'] : [skinMode];
      for (const a of states) {
        for (const sk of skins) {
          const img = grid.querySelector(`img[data-sprite="${a.key}-${sk}"]`);
          if (img) img.src = `${window.GAME_ASSETS}/characters/frostleaf_v2/${sk}/${a.key}/${a.key}_${a.idx}.png`;
          const cnt = grid.querySelector(`[data-counter="${a.key}-${sk}"]`);
          if (cnt) cnt.textContent = `F${a.idx + 1}/${a.frames}`;
        }
        const card = grid.querySelector(`[data-card="${a.key}"]`);
        if (card) {
          card.querySelectorAll('.strip-dot').forEach((d, i) => d.classList.toggle('cur', i === a.idx));
        }
      }
    }

    grid.addEventListener('click', (e) => {
      const dot = e.target.closest('.strip-dot');
      if (!dot) return;
      const st = states.find((x) => x.key === dot.dataset.act);
      if (st) {
        st.idx = Number(dot.dataset.frame);
        playing = false;
        const pBtn = document.getElementById('lab-play');
        if (pBtn) pBtn.textContent = '继续播放';
        syncFrames();
      }
    });

    document.querySelectorAll('[data-skin]').forEach((btn) => {
      btn.addEventListener('click', () => {
        skinMode = btn.dataset.skin;
        document.querySelectorAll('[data-skin]').forEach((b) => b.classList.toggle('active', b === btn));
        renderGrid();
      });
    });
    document.querySelectorAll('[data-bg]').forEach((btn) => {
      btn.addEventListener('click', () => {
        bgMode = btn.dataset.bg;
        document.querySelectorAll('[data-bg]').forEach((b) => b.classList.toggle('active', b === btn));
        grid.querySelectorAll('.stage-canvas').forEach((el) => {
          el.className = `stage-canvas ${bgMode}`;
        });
      });
    });
    document.querySelectorAll('[data-speed]').forEach((btn) => {
      btn.addEventListener('click', () => {
        speedMul = Number(btn.dataset.speed);
        document.querySelectorAll('[data-speed]').forEach((b) => b.classList.toggle('active', b === btn));
      });
    });

    const playBtn = document.getElementById('lab-play');
    if (playBtn) {
      playBtn.addEventListener('click', () => {
        playing = !playing;
        playBtn.textContent = playing ? '暂停' : '继续播放';
        playBtn.classList.toggle('active', !playing);
      });
    }
    const stepBtn = document.getElementById('lab-step');
    if (stepBtn) {
      stepBtn.addEventListener('click', () => {
        playing = false;
        if (playBtn) { playBtn.textContent = '继续播放'; playBtn.classList.add('active'); }
        states.forEach((s) => { s.idx = (s.idx + 1) % s.frames; });
        syncFrames();
      });
    }

    renderGrid();

    let last = performance.now();
    function tick(now) {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (playing) {
        let changed = false;
        for (const a of states) {
          a.acc += dt * a.fps * speedMul;
          if (a.acc >= 1) {
            a.idx = (a.idx + Math.floor(a.acc)) % a.frames;
            a.acc %= 1;
            changed = true;
          }
        }
        if (changed) syncFrames();
      }
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }

  // ===== Interactive Audio & Music Audition Deck (audio.html) =====
  function initAudioDeck() {
    const trackCards = document.querySelectorAll('.track-card[data-audio]');
    if (!trackCards.length) return;

    let currentAudio = null;
    let currentCard = null;

    function stopCurrent() {
      if (currentAudio) {
        currentAudio.pause();
        currentAudio.currentTime = 0;
      }
      if (currentCard) {
        currentCard.classList.remove('playing');
        const btn = currentCard.querySelector('.play-btn');
        if (btn) btn.textContent = '▶ 试听';
        const fill = currentCard.querySelector('.track-progress-fill');
        if (fill) fill.style.width = '0%';
      }
      currentAudio = null;
      currentCard = null;
    }

    trackCards.forEach((card) => {
      const btn = card.querySelector('.play-btn');
      const bar = card.querySelector('.track-progress');
      const fill = card.querySelector('.track-progress-fill');
      const src = `${window.GAME_ASSETS}/${card.dataset.audio}`;

      btn.addEventListener('click', () => {
        if (currentCard === card && currentAudio && !currentAudio.paused) {
          stopCurrent();
          return;
        }
        stopCurrent();
        const audio = new Audio(src);
        audio.loop = true;
        audio.volume = 0.72;
        currentAudio = audio;
        currentCard = card;
        card.classList.add('playing');
        btn.textContent = '■ 停止';
        audio.addEventListener('timeupdate', () => {
          if (audio.duration && fill) {
            fill.style.width = `${(audio.currentTime / audio.duration) * 100}%`;
          }
        });
        audio.play().catch(() => {
          btn.textContent = '加载失败';
          card.classList.remove('playing');
        });
      });

      if (bar) {
        bar.addEventListener('click', (e) => {
          if (currentCard !== card || !currentAudio || !currentAudio.duration) return;
          const rect = bar.getBoundingClientRect();
          const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
          currentAudio.currentTime = ratio * currentAudio.duration;
        });
      }
    });

    // Foley SFX quick pads
    document.querySelectorAll('.sfx-pad[data-sfx]').forEach((pad) => {
      pad.addEventListener('click', () => {
        const audio = new Audio(`${window.GAME_ASSETS}/${pad.dataset.sfx}`);
        audio.volume = 0.78;
        pad.classList.add('firing');
        setTimeout(() => pad.classList.remove('firing'), 260);
        audio.play().catch(() => {});
      });
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    mountShell();
    initAnimationLab();
    initAudioDeck();
  });
})();
