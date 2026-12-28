const sb = supabase.createClient(CFG.URL, CFG.KEY),
      app = document.getElementById('app');

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
}[c]));

const ok = u => /^https?:\/\//i.test(u || ''),
      go = h => { location.hash = h; };

let user = null, isAdm = false;
let PER = 30, D0 = '', D1 = '';

const rng = () => {
  const e = D1 ? new Date(D1).getTime() + 864e5 : Date.now() + 1,
        s = D0 ? new Date(D0).getTime() : e - PER * 864e5;
  return [s, e];
};

async function evAll() {
  const [s0, e0] = rng(), out = [];
  for (let f = 0; f < 200000; f += 1000) {
    const { data } = await sb.from('events')
      .select()
      .gte('created_at', new Date(s0).toISOString())
      .lt('created_at', new Date(e0).toISOString())
      .range(f, f + 999);
    if (!data) break;
    out.push(...data.map(e => ({ ...e, created_at: new Date(e.created_at).getTime() })));
    if (data.length < 1000) break;
  }
  return { data: out };
}

const seen = (el, fn) => {
  if (!('IntersectionObserver' in window)) return fn();
  const o = new IntersectionObserver(es => {
    if (es.some(x => x.isIntersecting)) {
      o.disconnect();
      fn();
    }
  }, { threshold: 0.5 });
  o.observe(el);
};

const vid = (() => {
  try {
    let v = localStorage.getItem('ph_v');
    if (!v) {
      v = 'v' + Math.random().toString(36).slice(2);
      localStorage.setItem('ph_v', v);
    }
    return v;
  } catch (e) {
    return 'anon';
  }
})();

const track = (t, m, x = {}) => sb.rpc('track_event', {
  p_type: t,
  p_media: m || null,
  p_visitor: vid,
  p_member: !!user,
  p_slot: x.slot || null,
  p_url: x.url || null
});

async function setUser(s) {
  user = s?.user || null;
  isAdm = false;
  if (user) {
    const { data } = await sb.rpc('is_admin');
    isAdm = data === true;
  }
}

const bar = () => `<header class="bar"><a href="#explore">PromptHub</a><span>${isAdm ? '<a href="#admin">Admin</a>' : ''}${user ? '<a href="#" onclick="A.out();return false">Log out</a>' : ''}</span></header>`;

const auth = () => ({
  ads: 'login',
  html: `<main class="wrap narrow"><h2>Admin Login</h2><form onsubmit="return A.auth(event,false)"><input name="email" type="email" placeholder="Admin Gmail address" required><input name="password" type="password" placeholder="Admin Password" minlength="6" required><button>ADMIN LOGIN</button><p class="msg" id="msg"></p></form><a href="#">Home</a></main>`
});

const PAGES = {
  home: () => ({
    ads: 'home',
    html: `<main class="stage"><img src="home.jpg" alt="A serious panda glaring out of the dark" width="736" height="1308"><h1 class="welcome"><span class="welcome-lead">Welcome to</span><span class="welcome-name">PromptHub</span></h1><nav class="actions" aria-label="Explore"><a class="hbtn btn-login" href="#explore">Explore Site</a></nav></main>`
  }),
  login: () => auth(),

  async explore() {
    const { data } = await sb.from('categories').select().order('name');
    return {
      ads: 'explore',
      html: `${bar()}<main class="wrap"><h1>Explore Categories</h1><div class="grid">${isAdm ? '<a class="cat" href="#admin"><h3>⚙ Admin Dashboard</h3><p>Control categories, prompts, edits and ads</p></a>' : ''}<a class="cat" href="#media"><h3>Photo &amp; Video Edits</h3><p>Free to download and use</p></a>${(data || []).map(x => `<a class="cat" href="#prompts-${x.id}"><h3>${esc(x.name)}</h3><p>${esc(x.description)}</p></a>`).join('') || '<p>No categories yet.</p>'}</div></main>`
    };
  },

  async prompts(id) {
    const [c, p] = await Promise.all([
      sb.from('categories').select().eq('id', id).maybeSingle(),
      sb.from('prompts').select().eq('category_id', id).order('created_at', { ascending: false })
    ]);
    return {
      ads: 'prompts',
      html: `${bar()}<main class="wrap"><a href="#explore">← Explore Categories</a><h1>${esc(c.data?.name)}</h1>${(p.data || []).map(x => `<article class="pr" data-pid="${x.id}"><h3>${esc(x.title)}</h3><pre>${esc(x.body)}</pre><button class="sm" data-id="${x.id}" data-t="${esc(x.body)}" onclick="A.copy(this)">Copy</button></article>`).join('') || '<p>No prompts yet.</p>'}</main>`
    };
  },

  async media() {
    const [m, c, l] = await Promise.all([
      sb.from('media').select().order('created_at', { ascending: false }),
      sb.from('comments').select().order('created_at'),
      sb.from('media_likes').select('media_id')
    ]);
    const LK = new Set((l.data || []).map(r => r.media_id));
    return {
      ads: 'media',
      html: `${bar()}<main class="wrap"><a href="#explore">← Explore Categories</a><h1>Photo &amp; Video Edits</h1><p>Free to download and use on YouTube, Instagram and Facebook. No attribution needed.</p>${(m.data || []).map(x => `<article class="pr">${x.kind === 'video' ? `<video src="${esc(x.url)}" onplay="A.viewOnce(this,'${x.id}')" controls playsinline style="width:100%;border-radius:10px"></video>` : `<img src="${esc(x.url)}" alt="${esc(x.title)}" style="width:100%;border-radius:10px">`}<h3>${esc(x.title)}</h3><div class="act"><a class="btn" href="${esc(x.url)}?download=${encodeURIComponent(x.name || x.title)}" download="${esc(x.name || x.title)}" onclick="A.track('download','${x.id}')">Download</a><button class="sm" onclick="A.like('${x.id}')">${LK.has(x.id) ? '♥' : '♡'} ${x.likes}</button></div>${(c.data || []).filter(k => k.media_id === x.id).map(k => `<p class="cmt"><b>${esc(k.author)}</b> ${esc(k.body)}</p>`).join('')}<form class="row2" onsubmit="return A.comment(event,'${x.id}')"><input name="body" placeholder="Write a comment…" required><button>Post</button></form></article>`).join('') || '<p>No edits yet.</p>'}</main>`
    };
  },

  async admin(sec) {
    sec = sec || 'overview';
    const [cats, pr, ad, md, EV, cms] = (await Promise.all(
      ['categories', 'prompts', 'ads', 'media', 'events', 'comments'].map(t => t === 'events' ? evAll() : sb.from(t).select())
    )).map(r => r.data || []);

    const [s0, e0] = rng(),
          E = EV.filter(e => e.created_at >= s0 && e.created_at < e0),
          cnt = t => E.filter(e => e.type === t).length,
          by = (t, k) => {
            const o = {};
            E.filter(e => e.type === t).forEach(e => {
              const v = e[k] || '';
              o[v] = (o[v] || 0) + 1;
            });
            return o;
          },
          top = o => Object.entries(o).sort((a, b) => b[1] - a[1]),
          vis = new Set(E.map(e => e.visitor)),
          mem = new Set(E.filter(e => e.member).map(e => e.visitor)),
          nm = (l, id, k) => esc((l.find(x => x.id === id) || {})[k] || id);

    const nav = (k, i, l) => `<a class="nav${sec === k ? ' active' : ''}" href="#admin-${k}"><span class="ico">${i}</span>${l}</a>`;
    const shell = (t, s, body, tool) => `<div class="layout adm"><aside class="sidebar"><div class="brand">PROMPT<span>HUB</span></div><div class="nav-label">ANALYTICS</div>${nav('overview', '▦', 'Overview')}${nav('visitors', '◉', 'Visitors &amp; Countries')}${nav('prompts', '▤', 'Prompt Analytics')}${nav('links', '↗', 'Link Clicks')}${nav('ads', '▣', 'Advertisement Analytics')}${nav('downloads', '⇩', 'Downloads')}<div class="nav-label">MANAGE</div>${nav('mcat', '▥', 'Categories')}${nav('mprompts', '✎', 'Prompts')}${nav('medits', '▶', 'Photo &amp; Video Edits')}${nav('mads', '$', 'Advertisements')}${nav('mcomments', '✉', 'Comments')}<div class="nav-label">ACCOUNT</div>${nav('security', '⌑', 'Admin Access')}<a class="nav" href="#explore"><span class="ico">⌂</span>View site</a><a class="nav" href="#" onclick="A.out();return false"><span class="ico">⎋</span>Log out</a></aside><main class="main"><header class="top"><div><div class="eyebrow">PROMPTHUB / ADMIN</div><h1 class="title">${t}</h1><div class="sub">${s}</div></div><div class="profile"><div class="avatar">A</div><div class="who"><b>Administrator</b><div class="sub" style="font-size:11px">Private dashboard</div></div></div></header>${tool}${body}</main></div>`;

    const tool = `<div class="toolbar"><div class="filters"><select onchange="A.per(this.value)">${[[7, 'Last 7 days'], [30, 'Last 30 days'], [90, 'Last 90 days'], [365, 'Last 12 months']].map(([v, l]) => `<option value="${v}"${!D0 && PER == v ? ' selected' : ''}>${l}</option>`).join('')}</select><input class="date" type="date" value="${D0}" onchange="A.dt(0,this.value)"><input class="date" type="date" value="${D1}" onchange="A.dt(1,this.value)"></div><div class="notice">Demo data: sample figures</div></div>`;

    const card = (l, v, s, i) => `<article class="metric"><div class="metric-top">${l}<span class="metric-icon">${i}</span></div><strong>${v}</strong><small>${s}</small></article>`;
    const cards = `<section class="grid">${card('Total Visitors', vis.size, 'Guest and registered', '◉')}${card('Guest Visitors', vis.size - mem.size, 'Without an account', '◎')}${card('Registered Visitors', mem.size, 'Signed in', '♙')}${card('Page Views', cnt('pv'), 'All page views', '▧')}${card('Prompt Views', cnt('pview'), 'Prompts seen on screen', '▤')}${card('Prompt Copies', cnt('pcopy'), 'Copy button presses', '▢')}${card('Downloads', cnt('download'), 'Edit downloads', '⇩')}${card('Link Clicks', cnt('adclick') + cnt('link'), 'Tracked outbound clicks', '↗')}${card('Ad Impressions', cnt('imp'), 'Ads actually viewed', '▣')}${card('Ad Clicks', cnt('adclick'), 'Clicks on ads', '⌁')}</section>`;

    const n = Math.min(60, Math.max(2, Math.round((e0 - s0) / 864e5))),
          bs = (e0 - s0) / n,
          V = Array.from({ length: n }, () => new Set()),
          P = Array(n).fill(0);
    E.forEach(e => {
      const i = Math.min(n - 1, Math.floor((e.created_at - s0) / bs));
      V[i].add(e.visitor);
      if (e.type === 'pv') P[i]++;
    });

    const mx = Math.max(1, ...P, ...V.map(s => s.size)),
          pts = a => a.map((v, i) => (i / (n - 1) * 700).toFixed(0) + ',' + (200 - v / mx * 185).toFixed(0)).join(' ');

    const tb = (h, r) => `<div class="table-wrap"><table class="table"><thead><tr>${h.map(x => `<th>${x}</th>`).join('')}</tr></thead><tbody>${r.length ? r.map(x => `<tr>${x.map(c => `<td>${c}</td>`).join('')}</tr>`).join('') : `<tr><td colspan="${h.length}" class="sub">No data in this period</td></tr>`}</tbody></table></div>`;
    const pn = (t, s, b) => `<section class="panel"><h2>${t}</h2><p>${s}</p>${b}</section>`;

    const trend = pn('Visitor Trend', 'Visitors and page views over the period', `<div class="chart"><svg viewBox="0 0 700 210" preserveAspectRatio="none"><polyline points="${pts(V.map(s => s.size))}" fill="none" stroke="#e32636" stroke-width="3"/><polyline points="${pts(P)}" fill="none" stroke="#888" stroke-width="2" stroke-dasharray="5 5"/></svg></div><div class="legend"><span><i class="dot"></i>Visitors</span><span>- - Page views</span></div>`);

    const pc = (l, v) => `<div class="barline"><span>${l}</span><b>${v} (${vis.size ? Math.round(v / vis.size * 100) : 0}%)</b></div><span class="bar"><i style="width:${vis.size ? v / vis.size * 100 : 0}%"></i></span>`;
    const typ = pn('Visitor Type', 'Guest and registered split', pc('Guest visitors', vis.size - mem.size) + pc('Registered visitors', mem.size));

    const cset = {};
    E.forEach(e => {
      const c = e.country || 'Unknown';
      (cset[c] = cset[c] || new Set()).add(e.visitor);
    });
    const ctry = pn('Top Countries', 'Visitors by country (approximate)', tb(['Country', 'Visitors', 'Share'], Object.entries(cset).sort((a, b) => b[1].size - a[1].size).map(([c, s]) => [esc(c), s.size, Math.round(s.size / Math.max(1, vis.size) * 100) + '%'])));

    const lk = pn('Top Link Clicks', 'Most clicked external links', tb(['Link', 'Clicks'], top(by('adclick', 'url')).map(([u, c]) => [esc(u), c])));
    const imp = by('imp', 'slot'), clk = by('adclick', 'slot');
    const adp = pn('Advertisement Performance', 'Impressions and clicks for each ad slot', tb(['Advertisement', 'Impressions', 'Clicks', 'CTR', 'Status'], ad.map(x => [esc(x.title || x.slot) + ' <span class="sub">(' + x.slot + ')</span>', imp[x.slot] || 0, clk[x.slot] || 0, ((imp[x.slot] || 0) ? ((clk[x.slot] || 0) / imp[x.slot] * 100).toFixed(1) : '0.0') + '%', `<span class="tag">${x.enabled ? 'Active' : 'Off'}</span>`])));

    const pv = by('pview', 'media_id'), pcp = by('pcopy', 'media_id');
    const pa = pn('Top Prompts', 'Views and copies for each prompt', tb(['Prompt', 'Category', 'Views', 'Copies'], pr.map(x => [esc(x.title), nm(cats, x.category_id, 'name'), pv[x.id] || 0, pcp[x.id] || 0]).sort((a, b) => b[2] - a[2])));

    const dl = by('download', 'media_id'), vw = by('view', 'media_id');
    const ed = pn('Photo &amp; Video Edits', 'Downloads, video views and likes', tb(['Title', 'Type', 'Video views', 'Downloads', 'Likes'], md.map(x => [esc(x.title), x.kind, x.kind === 'video' ? (vw[x.id] || 0) : '-', dl[x.id] || 0, x.likes || 0])));

    const MG = {
      mcat: `<form class="arow" onsubmit="return A.addCat(event)"><input name="name" placeholder="New category name" required><input name="description" placeholder="Description"><button>Add</button></form>${cats.map(x => `<div class="arow"><input id="cn${x.id}" value="${esc(x.name)}"><input id="cd${x.id}" value="${esc(x.description)}"><button onclick="A.saveCat('${x.id}')">Save</button><button onclick="A.del('categories','${x.id}')">Delete</button></div>`).join('')}`,
      mprompts: `<form class="card" onsubmit="return A.addPrompt(event)"><select name="category_id" required>${cats.map(x => `<option value="${x.id}">${esc(x.name)}</option>`).join('')}</select><input name="title" placeholder="Title" required style="margin-top:8px"><textarea name="body" rows="4" placeholder="Prompt text" required style="margin:8px 0"></textarea><button>Add prompt</button></form>${pr.map(x => `<div class="card"><select id="pc${x.id}">${cats.map(c => `<option value="${c.id}"${c.id === x.category_id ? ' selected' : ''}>${esc(c.name)}</option>`).join('')}</select><input id="pt${x.id}" value="${esc(x.title)}" style="margin-top:8px"><textarea id="pb${x.id}" rows="3" style="margin:8px 0">${esc(x.body)}</textarea><button onclick="A.savePrompt('${x.id}')">Save</button> <button onclick="A.del('prompts','${x.id}')">Delete</button></div>`).join('')}`,
      medits: `<form class="card" onsubmit="return A.addMedia(event)"><input name="title" placeholder="Title" required><input name="file" type="file" accept="image/*,video/*" required style="margin:8px 0"><button>Upload</button></form>${md.map(x => `<div class="card"><b>${esc(x.title)}</b> <span class="sub">${x.kind} · ${dl[x.id] || 0} downloads · ${x.likes || 0} likes</span> <button onclick="A.del('media','${x.id}')" style="float:right">Delete</button></div>`).join('')}`,
      mads: ad.filter(x => !['register_top', 'register_bottom'].includes(x.slot)).map(x => `<div class="card">
  <b>${x.slot}</b>
  <span class="sub">${imp[x.slot] || 0} impressions · ${x.clicks} clicks</span>
  <input id="t${x.id}" value="${esc(x.title)}" placeholder="Ad title" style="margin:8px 0">
  <input id="u${x.id}" value="${esc(x.target_url)}" placeholder="Advertisement link">
  <input id="i${x.id}" type="hidden" value="${esc(x.image_url)}">
  <input id="f${x.id}" type="file" accept="image/*" style="margin:8px 0">
  <textarea id="c${x.id}" rows="5" placeholder="Paste third-party ad code here" style="width:100%;margin:8px 0">${esc(x.ad_code || '')}</textarea>
  <label><input id="e${x.id}" type="checkbox" style="width:auto" ${x.enabled ? 'checked' : ''}> Enabled</label>
  <button onclick="A.saveAd('${x.id}','${x.slot}')">Save</button>
  <button onclick="A.removeAd('${x.id}')">Remove</button>
</div>`).join(''),
      mcomments: cms.map(x => `<div class="card"><b>${esc(x.author)}</b> on <span class="sub">${nm(md, x.media_id, 'title')}</span><p style="margin:6px 0">${esc(x.body)}</p><button onclick="A.del('comments','${x.id}')">Delete</button></div>`).join('') || '<p class="sub">No comments yet.</p>',
      security: pn('Admin Access', 'Who can open this dashboard', '<p>Only the one admin Gmail saved in the database can open this dashboard. Supabase checks every read and write on the server (row-level security), so hiding the page is not the only protection.</p><span class="tag">Turn on 2-step verification for this Gmail and your Supabase account</span>')
    };

    const TT = {
      overview: ['Analytics Overview', 'Website traffic and engagement summary'],
      visitors: ['Visitors &amp; Countries', 'Who visits and from where'],
      prompts: ['Prompt Analytics', 'Views and copies'],
      links: ['Link Clicks', 'Tracked outbound links'],
      ads: ['Advertisement Analytics', 'Impressions and clicks'],
      downloads: ['Downloads', 'Photo and video edits'],
      mcat: ['Categories', 'Add, rename or remove'],
      mprompts: ['Prompts', 'Add, edit or remove'],
      medits: ['Photo &amp; Video Edits', 'Upload and manage'],
      mads: ['Advertisements', 'Edit the 12 ad slots'],
      mcomments: ['Comments', 'Moderate visitor comments'],
      security: ['Admin Access', 'Security']
    };

    const AN = {
      overview: cards + `<div class="two">${trend}${typ}</div>`,
      visitors: `<div class="two">${trend}${typ}</div>` + ctry,
      prompts: pa,
      links: lk,
      ads: adp,
      downloads: ed
    },
    isAn = sec in AN,
    [t, s] = TT[sec] || TT.overview;

    return { html: shell(t, s, isAn ? AN[sec] : (MG[sec] || MG.security), isAn ? tool : '') };
  }
};

const A = {
  async auth(e, reg) {
    e.preventDefault();
    const f = new FormData(e.target), m = document.getElementById('msg');
    m.textContent = 'Please wait…';
    const c = { email: f.get('email').trim(), password: f.get('password') };
    const { data, error } = await sb.auth.signInWithPassword(c);
    if (error) { m.textContent = error.message; return false; }
    if (!data.session) { m.textContent = 'Check your email to confirm your account, then log in.'; return false; }
    await setUser(data.session);
    go('#explore');
    return false;
  },
  async out() {
    await sb.auth.signOut();
    await setUser(null);
    go('#');
  },
  click(s, u) {
    sb.rpc('track_click', { p_slot: s });
    A.track('adclick', null, { slot: s, url: u });
  },
  copy(b) {
    A.track('pcopy', b.dataset.id);
    Promise.resolve(navigator.clipboard?.writeText(b.dataset.t)).catch(() => {}).then(() => {
      b.textContent = 'Copied!';
      setTimeout(() => b.textContent = 'Copy', 1500);
    });
  },
  async addCat(e) {
    e.preventDefault();
    const f = new FormData(e.target);
    return A.done((await sb.from('categories').insert({ name: f.get('name'), description: f.get('description') })).error);
  },
  async addPrompt(e) {
    e.preventDefault();
    const f = new FormData(e.target);
    return A.done((await sb.from('prompts').insert({ category_id: f.get('category_id'), title: f.get('title'), body: f.get('body') })).error);
  },
  async del(t, id) {
    if (confirm('Delete?')) A.done((await sb.from(t).delete().eq('id', id)).error);
  },
  async saveAd(id, slot) {
    const g = x => document.getElementById(x + id),
          file = g('f').files[0],
          url = g('u').value.trim(),
          code = g('c').value.trim();

    let img = g('i').value || null;

    if (url && !ok(url))
      return alert('URL must start with http:// or https://');

    if (file) {
      const path = `${slot}-${Date.now()}-${file.name.replace(/[^\w.]/g, '_')}`,
            up = await sb.storage.from('ad-images').upload(path, file);

      if (up.error) return alert(up.error.message);

      img = sb.storage.from('ad-images').getPublicUrl(path).data.publicUrl;
    }

    return A.done((await sb.from('ads').update({
      title: g('t').value,
      target_url: url || null,
      image_url: img,
      ad_code: code || null,
      enabled: g('e').checked
    }).eq('id', id)).error);
  },
  async removeAd(id) {
    if (!confirm('Remove this advertisement?')) return;

    return A.done((await sb.from('ads').update({
      title: null,
      target_url: null,
      image_url: null,
      ad_code: null,
      enabled: false
    }).eq('id', id)).error);
  },
  async addMedia(e) {
    e.preventDefault();
    const f = new FormData(e.target),
          file = f.get('file'),
          path = `media/${Date.now()}-${file.name.replace(/[^\w.]/g, '_')}`,
          up = await sb.storage.from('media').upload(path, file);
    if (up.error) return alert(up.error.message);
    return A.done((await sb.from('media').insert({
      title: f.get('title'),
      kind: file.type.startsWith('video') ? 'video' : 'photo',
      url: sb.storage.from('media').getPublicUrl(path).data.publicUrl,
      name: file.name,
      likes: 0
    })).error);
  },
  track(t, m, x) { if (!isAdm) track(t, m, x); },
  viewOnce(el, id) { if (el.dataset.v) return; el.dataset.v = 1; A.track('view', id); },
  async saveCat(id) {
    const g = x => document.getElementById(x + id).value;
    A.done((await sb.from('categories').update({ name: g('cn'), description: g('cd') }).eq('id', id)).error);
  },
  async savePrompt(id) {
    const g = x => document.getElementById(x + id).value;
    A.done((await sb.from('prompts').update({ category_id: g('pc'), title: g('pt'), body: g('pb') }).eq('id', id)).error);
  },
  per(v) { PER = +v; D0 = D1 = ''; route(); },
  dt(i, v) { if (i) D1 = v; else D0 = v; route(); },
  async like(id) { await sb.rpc('toggle_like', { p_id: id }); route(); },
  async comment(e, id) {
    e.preventDefault();
    const b = new FormData(e.target).get('body').trim();
    if (b) await sb.from('comments').insert({ media_id: id, body: b });
    route();
    return false;
  },
  done(err) { if (err) alert(err.message); else route(); return false; }
};

async function ads(pg) {
  const { data, error } = await sb.from('ads')
    .select('slot,title,image_url,target_url,ad_code')
    .in('slot', [pg + '_top', pg + '_bottom'])
    .eq('enabled', true);

  if (error) {
    console.error('Ad loading error:', error.message);
    return;
  }

  (data || []).forEach(a => {
    const el = document.getElementById(
      a.slot.endsWith('top') ? 'adT' : 'adB'
    );

    if (!el) return;

    el.replaceChildren();

    if (a.ad_code && a.ad_code.trim()) {
      const frame = document.createElement('iframe');

      frame.title = a.title || 'Advertisement';
      frame.setAttribute(
        'sandbox',
        'allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox'
      );
      frame.setAttribute('referrerpolicy', 'no-referrer');
      frame.style.width = '100%';
      frame.style.minHeight = '250px';
      frame.style.border = '0';
      frame.style.display = 'block';

      frame.srcdoc = a.ad_code;
      el.appendChild(frame);

    } else if (ok(a.target_url)) {
      const link = document.createElement('a');

      link.href = a.target_url;
      link.target = '_blank';
      link.rel = 'noopener sponsored nofollow';
      link.addEventListener('click', () => {
        A.click(a.slot, a.target_url);
      });

      if (ok(a.image_url)) {
        const img = document.createElement('img');
        img.src = a.image_url;
        img.alt = a.title || 'Advertisement';
        link.appendChild(img);
      } else {
        link.textContent = a.title || a.target_url;
      }

      el.appendChild(link);
    } else {
      return;
    }

    const label = document.createElement('small');
    label.textContent = 'Ad';
    el.appendChild(label);

    seen(el, () => A.track('imp', null, { slot: a.slot }));
  });
}

async function route() {
  const hs = location.hash.replace(/^#\/?/, ''),
        k = hs.indexOf('-'),
        p0 = k < 0 ? hs : hs.slice(0, k),
        id = k < 0 ? undefined : hs.slice(k + 1),
        p = p0 || 'home';

  if (!PAGES[p]) return go('#');
  if ((p === 'login' || p === 'register') && user) return go('#explore');
  if (p === 'admin' && !isAdm) return go(user ? '#explore' : '#login');

  document.body.className =
    p === 'home' ? 'home' :
    p === 'admin' ? 'admin-page' :
    'public-page';
  document.documentElement.style.setProperty('--ad-h', '0px');

  const r = await PAGES[p](id);
  app.innerHTML = (r.ads ? '<div class="ad" id="adT"></div>' : '') + r.html + (r.ads ? '<div class="ad" id="adB"></div>' : '');

  if (p !== 'admin') {
    A.track('pv');
    document.querySelectorAll('[data-pid]').forEach(el => seen(el, () => A.track('pview', el.dataset.pid)));
  }

  if (r.ads) {
    await ads(r.ads);
    if (p === 'home') {
      const h = ['adT', 'adB'].reduce((s, i) => s + (document.getElementById(i)?.offsetHeight || 0), 0);
      document.documentElement.style.setProperty('--ad-h', h + 'px');
    }
  }
}

addEventListener('hashchange', route);

(async () => {
  const { data } = await sb.auth.getSession();
  await setUser(data.session);
  if (!isAdm) track('visit');
  route();
})();
