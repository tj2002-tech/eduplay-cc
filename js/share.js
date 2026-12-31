/* EduPlay share component
 * Web Share API (mobile primary) + X/Facebook/WhatsApp/Telegram share-intent
 * links + WeChat share-card image (canvas + QR, generated client-side) +
 * copy-link. No SDK, no login, no tracking beyond an optional GA4 event.
 * QR library (/js/qrcode.js, MIT, Kazuhiko Arase) is lazy-loaded only when
 * the WeChat card is requested.
 */
(function () {
  'use strict';
  if (window.__eduShare) return;
  window.__eduShare = true;

  function lang() {
    if (window.EDU && window.EDU.getLang) return window.EDU.getLang();
    return location.pathname.indexOf('/zh/') === 0 ? 'zh' : 'en';
  }
  var L = lang();
  var T = L === 'zh' ? {
    heading: '分享给朋友', share: '分享', wechat: '微信', copy: '复制链接',
    copied: '链接已复制 ✓', cardTitle: '微信分享卡',
    cardHint: '长按图片保存，再发送到微信好友或朋友圈',
    download: '保存图片', close: '关闭', scan: '扫码打开',
    tagline: '免费在线教育游戏，让学习更有趣', cardFail: '分享卡生成失败，请复制链接分享'
  } : {
    heading: 'Share with friends', share: 'Share', wechat: 'WeChat', copy: 'Copy link',
    copied: 'Link copied ✓', cardTitle: 'WeChat share card',
    cardHint: 'Save the image, then send it in WeChat',
    download: 'Save image', close: 'Close', scan: 'Scan to open',
    tagline: 'Free educational games that make learning fun', cardFail: 'Could not make the card — copy the link instead'
  };

  var url = '', title = '', text = '';
  function refresh() {
    // Capture at interaction time: i18n translates document.title on
    // DOMContentLoaded, after this deferred script first runs.
    title = (document.title || 'EduPlay').trim();
    text = title;
    var canonical = document.querySelector('link[rel="canonical"]');
    url = canonical ? canonical.href : location.href.split('#')[0];
    // Share the version matching the displayed language.
    try {
      var u = new URL(url), l = lang();
      if (l === 'zh' && u.pathname.indexOf('/zh/') !== 0) u.pathname = '/zh' + (u.pathname === '/' ? '/' : u.pathname);
      if (l === 'en' && u.pathname.indexOf('/zh/') === 0) u.pathname = u.pathname.slice(3) || '/';
      url = u.href;
    } catch (e) {}
    return url;
  }
  refresh();

  function track(method) {
    try { if (window.gtag) window.gtag('event', 'share', { method: method, content_type: 'page', item_id: url }); } catch (e) {}
  }

  var css = ''
    + '.edu-share{max-width:860px;margin:8px 16px 36px;padding:22px 20px;background:#fff;border:1px solid #F0EAF8;border-radius:20px;text-align:center;font-family:Nunito,system-ui,sans-serif}'
    + '.edu-share h2{font-family:Fredoka,Nunito,sans-serif;font-size:20px;color:#3D3D4E;margin:0 0 14px}'
    + '.edu-share-row{display:flex;flex-wrap:wrap;gap:10px;justify-content:center}'
    + '.edu-share-btn{display:inline-flex;align-items:center;gap:7px;border:none;cursor:pointer;text-decoration:none;color:#fff;font-weight:800;font-size:14px;font-family:inherit;padding:10px 16px;min-height:44px;border-radius:999px;transition:opacity .15s,transform .15s;line-height:1}'
    + '.edu-share-btn:hover{opacity:.9;transform:translateY(-1px)}'
    + '.edu-share-btn .dot{display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;border-radius:50%;background:rgba(255,255,255,.25);font-size:12px;font-weight:900}'
    + '.edu-share-native{background:linear-gradient(135deg,#E85D8C,#8B5CF6)}'
    + '.edu-share-wechat{background:#057A3E}.edu-share-x{background:#000}.edu-share-fb{background:#1463CC}'
    + '.edu-share-wa{background:#0E7A3E}.edu-share-tg{background:#0F6E9E}.edu-share-copy{background:#8B5CF6}'
    + '.edu-share-toast{position:fixed;left:50%;bottom:28px;transform:translateX(-50%) translateY(20px);background:#3D3D4E;color:#fff;font-weight:800;font-size:14px;padding:11px 20px;border-radius:999px;opacity:0;pointer-events:none;transition:.25s;z-index:10001;font-family:Nunito,system-ui,sans-serif}'
    + '.edu-share-toast.show{opacity:1;transform:translateX(-50%) translateY(0)}'
    + '.edu-share-modal{position:fixed;inset:0;background:rgba(30,25,45,.62);display:none;align-items:center;justify-content:center;z-index:10000;padding:16px}'
    + '.edu-share-modal.open{display:flex}'
    + '.edu-share-card{background:#fff;border-radius:22px;padding:20px;max-width:380px;width:100%;text-align:center;font-family:Nunito,system-ui,sans-serif;max-height:94vh;overflow:auto}'
    + '.edu-share-card h3{margin:0 0 6px;color:#3D3D4E;font-size:18px}'
    + '.edu-share-card p{margin:0 0 14px;color:#5F5F78;font-size:13px;font-weight:700}'
    + '.edu-share-card img{width:100%;max-width:320px;border-radius:14px;border:1px solid #F0EAF8}'
    + '.edu-share-card .row{display:flex;gap:10px;justify-content:center;margin-top:16px;flex-wrap:wrap}'
    + '@media(min-width:892px){.edu-share{margin-left:auto;margin-right:auto}}@media(max-width:480px){.edu-share-btn{padding:10px 13px;font-size:13px}}';

  function el(tag, cls, txt) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (txt != null) e.textContent = txt;
    return e;
  }
  function btn(cls, dot, label) {
    var b = el('button', 'edu-share-btn ' + cls);
    b.type = 'button';
    if (dot) { var d = el('span', 'dot', dot); d.setAttribute('aria-hidden','true'); b.appendChild(d); }
    b.appendChild(el('span', null, label));
    return b;
  }
  function linkBtn(cls, dot, label, href) {
    var a = el('a', 'edu-share-btn ' + cls);
    a.href = href; a.target = '_blank'; a.rel = 'noopener';
    var d2 = el('span', 'dot', dot); d2.setAttribute('aria-hidden','true'); a.appendChild(d2);
    a.appendChild(el('span', null, label));
    return a;
  }

  var toast;
  function showToast(msg) {
    if (!toast) { toast = el('div', 'edu-share-toast'); toast.setAttribute('aria-live','polite'); document.body.appendChild(toast); }
    toast.textContent = msg;
    toast.classList.add('show');
    setTimeout(function () { toast.classList.remove('show'); }, 2200);
  }

  function copyLink(override) {
    if (typeof override !== 'string') override = null;
    refresh();
    var copyText = override || url;
    if (!override) track('copy_link');
    function done() { showToast(T.copied); }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(copyText).then(done, function () { fallback(); });
    } else fallback();
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = copyText; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      var ok=false; try { ok = document.execCommand('copy'); } catch (e) {} if (ok) done(); else window.prompt(T.copy, copyText);
      ta.remove();
    }
  }

  /* ---------- WeChat share card ---------- */
  var modal, cardImg, qrLoaded = false;
  function loadQr(cb) {
    if (window.qrcode) return cb();
    if (qrLoaded) { var t = setInterval(function () { if (window.qrcode) { clearInterval(t); cb(); } }, 60); return; }
    qrLoaded = true;
    var s = document.createElement('script');
    s.src = '/js/qrcode.js';
    s.onload = cb;
    s.onerror = function () { qrLoaded = false; s.remove(); showToast(T.cardFail); };
    document.head.appendChild(s);
  }

  function wrapText(ctx, str, maxWidth, maxLines) {
    var tokens = str.match(/[A-Za-z0-9][A-Za-z0-9'&+.-]*|\s+|./g) || [];
    var lines = [], line = '';
    for (var i = 0; i < tokens.length; i++) {
      var ch = tokens[i];
      if (ctx.measureText(line + ch).width > maxWidth && line.trim()) {
        lines.push(line.trim()); line = /^\s+$/.test(ch) ? '' : ch;
        if (lines.length === maxLines) break;
      } else line += ch;
    }
    if (lines.length < maxLines && line.trim()) lines.push(line.trim());
    if (lines.length === maxLines && ctx.measureText(lines[maxLines - 1]).width > maxWidth - 30) {
      lines[maxLines - 1] = lines[maxLines - 1].slice(0, -2) + '…';
    }
    return lines;
  }

  function drawCard(cb, score) {
    var W = 750, H = 1000;
    var cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    var ctx = cv.getContext('2d');
    var grad = ctx.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, '#FFF3E4'); grad.addColorStop(1, '#F3EFFF');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);

    function finish() {
      ctx.textAlign = 'center';
      ctx.fillStyle = '#3D3D4E';
      if (score) {
        var st = scoreText(score);
        ctx.font = '800 42px Nunito, "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.fillText(st.gameName, W / 2, 410);
        ctx.fillStyle = '#E85D8C';
        ctx.font = '900 110px Nunito, "PingFang SC", sans-serif';
        ctx.fillText(String(score.score), W / 2, 525);
        ctx.fillStyle = '#3D3D4E';
        ctx.font = '800 30px Nunito, "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.fillText(st.unitLine, W / 2, 575);
        ctx.fillStyle = '#8B5CF6';
        ctx.font = '700 28px Nunito, "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.fillText(st.challenge, W / 2, 625);
      } else {
        ctx.font = '800 40px Nunito, "PingFang SC", "Microsoft YaHei", sans-serif';
        var lines = wrapText(ctx, title, W - 110, 3);
        lines.forEach(function (ln, i) { ctx.fillText(ln, W / 2, 420 + i * 54); });
        var y = 420 + lines.length * 54 + 6;
        ctx.fillStyle = '#8B5CF6';
        ctx.font = '700 27px Nunito, "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.fillText(T.tagline, W / 2, y);
      }

      // QR
      var qr = window.qrcode(0, 'M');
      qr.addData(url); qr.make();
      var n = qr.getModuleCount(), size = 230, cell = size / n;
      var qx = (W - size) / 2, qy = H - 330;
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(qx - 18, qy - 18, size + 36, size + 36, 18); else ctx.rect(qx - 18, qy - 18, size + 36, size + 36);
      ctx.fill();
      ctx.fillStyle = '#22223a';
      for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) {
        if (qr.isDark(r, c)) ctx.fillRect(qx + c * cell, qy + r * cell, Math.ceil(cell), Math.ceil(cell));
      }
      ctx.fillStyle = '#3D3D4E';
      ctx.font = '800 26px Nunito, "PingFang SC", sans-serif';
      ctx.fillText(T.scan + ' · eduplay.cc', W / 2, H - 48);
      cb(cv.toDataURL('image/png'));
    }

    var img = new Image();
    img.onload = function () {
      // cover-crop og image into 750x300 band
      var bandH = 300, scale = Math.max(W / img.width, bandH / img.height);
      var dw = img.width * scale, dh = img.height * scale;
      ctx.save();
      ctx.beginPath(); ctx.rect(0, 36, W, bandH); ctx.clip();
      ctx.drawImage(img, (W - dw) / 2, 36 + (bandH - dh) / 2, dw, dh);
      ctx.restore();
      finish();
    };
    img.onerror = finish;
    img.src = '/og-cover.jpg';
  }

  var lastFocus = null;
  function closeModal() { if (modal) modal.classList.remove('open'); if (lastFocus && lastFocus.focus) lastFocus.focus(); }
  function openWeChat(score) {
    if (score && score.score == null) score = null;
    refresh();
    if (score) trackScore('wechat_card', score); else track('wechat_card');
    lastFocus = document.activeElement;
    if (!modal) {
      modal = el('div', 'edu-share-modal');
      modal.setAttribute('role', 'dialog'); modal.setAttribute('aria-modal','true');
      modal.setAttribute('aria-label', T.cardTitle);
      var card = el('div', 'edu-share-card');
      card.appendChild(el('h3', null, T.cardTitle));
      card.appendChild(el('p', null, T.cardHint));
      cardImg = el('img'); cardImg.alt = T.cardTitle;
      card.appendChild(cardImg);
      var row = el('div', 'row');
      var dl = el('a', 'edu-share-btn edu-share-wechat', T.download);
      dl.download = 'eduplay-share.png';
      dl.addEventListener('click', function () { track('wechat_download'); });
      var cp = btn('edu-share-copy', null, T.copy);
      cp.addEventListener('click', function () { copyLink(); });
      var cl = btn('edu-share-x', null, T.close);
      cl.addEventListener('click', closeModal);
      row.appendChild(dl); row.appendChild(cp); row.appendChild(cl);
      card.appendChild(row);
      modal.appendChild(card);
      modal.addEventListener('click', function (e) { if (e.target === modal) closeModal(); });
      modal.addEventListener('keydown', function (e) {
        if (e.key !== 'Tab') return;
        var f = modal.querySelectorAll('a[href],button');
        if (!f.length) return;
        var first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      });
      document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && modal.classList.contains('open')) closeModal(); });
      modal._dl = dl;
      document.body.appendChild(modal);
    }
    var st2 = score ? scoreText(score) : null;
    modal.querySelector('h3').textContent = st2 ? st2.cardTitle : T.cardTitle;
    modal.querySelector('p').textContent = T.cardHint;
    loadQr(function () {
      drawCard(function (dataUrl) {
        cardImg.src = dataUrl;
        modal._dl.href = dataUrl;
        modal.classList.add('open');
        var f = modal.querySelector('.edu-share-card a[href]'); if (f) f.focus();
      }, score);
    });
  }


  /* ---------- Score share (eduShareScore) ---------- */
  var GAME_NAMES = {
    'math-blitz': ['Math Blitz', '数学口算抢答'],
    'memory-flip': ['Memory Flip', '记忆翻牌'],
    'word-match': ['Word Match', '单词消消乐'],
    'word-pop': ['Word Pop', '词力消消乐'],
    'idiom-chain': ['Idiom Chain', '成语接龙'],
    'spelling-bee': ['Spelling Bee', '拼写小蜜蜂'],
    'word-scramble': ['Word Scramble', '单词拼拼乐'],
    'sentence-builder': ['Sentence Builder', '句子小建筑'],
    'odd-one-out': ['Odd One Out', '找不同'],
    'times-table-race': ['Times Table Race', '乘法小赛车']
  };
  function scoreText(o) {
    var zh = lang() === 'zh';
    var names = GAME_NAMES[o.game];
    var gameName = o.gameName || (names ? names[zh ? 1 : 0] : (document.title || 'EduPlay').split(/[—|]/)[0].replace('EduPlay', '').trim());
    var unit = o.unit || (zh ? '分' : 'pts');
    var detail = o.detail ? (zh ? '（' + o.detail + '）' : ' (' + o.detail + ')') : '';
    return {
      gameName: gameName,
      unitLine: unit.charAt(0) === '/' ? (zh ? '我的成绩（满分 ' + unit.slice(1) + '）' : 'My score (out of ' + unit.slice(1) + ')') : (zh ? '我的成绩 · ' + unit : 'My score · ' + unit),
      challenge: zh ? '你能超过我吗？' : 'Can you beat me?',
      cardTitle: zh ? '成绩分享卡' : 'Score share card',
      heading: zh ? '分享我的成绩' : 'Share my score',
      text: zh
        ? '我在 EduPlay「' + gameName + '」得了 ' + o.score + ' ' + unit + detail + '，你能超过我吗？'
        : 'I scored ' + o.score + ' ' + unit + ' in ' + gameName + ' on EduPlay' + detail + ' — can you beat me?'
    };
  }
  function trackScore(method, o) {
    try { if (window.gtag) window.gtag('event', 'score_share', { method: method, game: o.game || '', score: Number(o.score) || 0 }); } catch (e) {}
  }
  var scoreModal;
  function eduShareScore(o) {
    if (!o || o.score == null) return;
    refresh();
    var st = scoreText(o);
    var zh = lang() === 'zh';
    if (!document.querySelector('style[data-edu-share]')) {
      var style = el('style'); style.setAttribute('data-edu-share', '1'); style.textContent = css;
      document.head.appendChild(style);
    }
    if (scoreModal) scoreModal.remove();
    scoreModal = el('div', 'edu-share-modal open');
    scoreModal.setAttribute('role', 'dialog'); scoreModal.setAttribute('aria-modal', 'true');
    scoreModal.setAttribute('aria-label', st.heading);
    var card = el('div', 'edu-share-card');
    card.appendChild(el('h3', null, '🏆 ' + st.gameName));
    var big = el('div', null, String(o.score));
    big.style.cssText = 'font-size:56px;font-weight:900;color:#E85D8C;line-height:1.1';
    card.appendChild(big);
    card.appendChild(el('p', null, st.text));
    var row = el('div', 'edu-share-row');
    function closeScore() { scoreModal.remove(); scoreModal = null; }
    if (navigator.share) {
      var native = btn('edu-share-native', '↗', zh ? '分享' : 'Share');
      native.addEventListener('click', function () {
        trackScore('web_share', o);
        navigator.share({ title: st.heading, text: st.text, url: url }).catch(function () {});
      });
      row.appendChild(native);
    }
    var wx = btn('edu-share-wechat', '微', zh ? '微信卡片' : 'WeChat card');
    wx.addEventListener('click', function () { closeScore(); openWeChat(o); });
    row.appendChild(wx);
    var u = encodeURIComponent(url), t = encodeURIComponent(st.text);
    [['edu-share-x', '𝕏', 'X', 'https://twitter.com/intent/tweet?text=' + t + '&url=' + u],
     ['edu-share-fb', 'f', 'Facebook', 'https://www.facebook.com/sharer/sharer.php?u=' + u],
     ['edu-share-wa', '✆', 'WhatsApp', 'https://wa.me/?text=' + encodeURIComponent(st.text + ' ' + url)],
     ['edu-share-tg', '✈', 'Telegram', 'https://t.me/share/url?url=' + u + '&text=' + t]
    ].forEach(function (l) {
      var a = linkBtn(l[0], l[1], l[2], l[3]);
      a.addEventListener('click', function () { trackScore(l[2].toLowerCase(), o); });
      row.appendChild(a);
    });
    var cp = btn('edu-share-copy', '🔗', zh ? '复制文案' : 'Copy text');
    cp.addEventListener('click', function () { trackScore('copy_link', o); copyLink(st.text + ' ' + url); });
    row.appendChild(cp);
    var cl = btn('edu-share-x', null, zh ? '关闭' : 'Close');
    cl.addEventListener('click', closeScore);
    row.appendChild(cl);
    card.appendChild(row);
    scoreModal.appendChild(card);
    scoreModal.addEventListener('click', function (e) { if (e.target === scoreModal) closeScore(); });
    scoreModal.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeScore();
      if (e.key !== 'Tab') return;
      var f = scoreModal.querySelectorAll('a[href],button');
      if (!f.length) return;
      var first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    });
    document.body.appendChild(scoreModal);
    var fb2 = scoreModal.querySelector('button'); if (fb2) fb2.focus();
  }
  window.eduShareScore = eduShareScore;
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-edu-score]');
    if (!b) return;
    var score = b.getAttribute('data-score');
    if (score == null && b.getAttribute('data-score-from')) {
      var src = document.querySelector(b.getAttribute('data-score-from'));
      score = src ? src.textContent.trim() : null;
    }
    var detail = b.getAttribute('data-detail') || '';
    if (!detail && b.getAttribute('data-detail-from')) {
      var d = document.querySelector(b.getAttribute('data-detail-from'));
      if (d) detail = d.textContent.trim();
    }
    eduShareScore({ game: b.getAttribute('data-edu-score'), score: score, detail: detail, unit: b.getAttribute('data-unit') || undefined });
  });

  function build() {
    refresh();
    var style = el('style'); style.setAttribute('data-edu-share', '1'); style.textContent = css;
    document.head.appendChild(style);

    var sec = el('section', 'edu-share');
    sec.setAttribute('aria-label', T.heading);
    sec.appendChild(el('h2', null, T.heading));
    var row = el('div', 'edu-share-row');

    if (navigator.share) {
      var native = btn('edu-share-native', '↗', T.share);
      native.addEventListener('click', function () {
        refresh(); track('web_share');
        navigator.share({ title: title, text: text, url: url }).catch(function () {});
      });
      row.appendChild(native);
    }
    var wx = btn('edu-share-wechat', '微', T.wechat);
    wx.addEventListener('click', function () { openWeChat(); });
    row.appendChild(wx);

    var u = encodeURIComponent(url), t = encodeURIComponent(text);
    var links = [
      ['edu-share-x', '𝕏', 'X', 'https://twitter.com/intent/tweet?text=' + t + '&url=' + u],
      ['edu-share-fb', 'f', 'Facebook', 'https://www.facebook.com/sharer/sharer.php?u=' + u],
      ['edu-share-wa', '✆', 'WhatsApp', 'https://wa.me/?text=' + encodeURIComponent(text + ' ' + url)],
      ['edu-share-tg', '✈', 'Telegram', 'https://t.me/share/url?url=' + u + '&text=' + t]
    ];
    links.forEach(function (l) {
      var a = linkBtn(l[0], l[1], l[2], l[3]);
      a.addEventListener('click', function () {
        refresh();
        var uu = encodeURIComponent(url), tt = encodeURIComponent(text);
        a.href = l[2] === 'X' ? 'https://twitter.com/intent/tweet?text=' + tt + '&url=' + uu
          : l[2] === 'Facebook' ? 'https://www.facebook.com/sharer/sharer.php?u=' + uu
          : l[2] === 'WhatsApp' ? 'https://wa.me/?text=' + encodeURIComponent(text + ' ' + url)
          : 'https://t.me/share/url?url=' + uu + '&text=' + tt;
        track(l[2].toLowerCase());
      });
      row.appendChild(a);
    });
    var cp = btn('edu-share-copy', '🔗', T.copy);
    cp.addEventListener('click', function () { copyLink(); });
    row.appendChild(cp);

    sec.appendChild(row);
    var footer = document.querySelector('footer');
    if (footer && footer.parentNode) footer.parentNode.insertBefore(sec, footer);
    else document.body.appendChild(sec);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build);
  else build();
})();
