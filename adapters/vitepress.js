const ASSET_LIKE_RE = /\.(?:png|jpe?g|gif|webp|bmp|svg|ico|css|js|mjs|cjs|json|xml|txt|pdf|zip|gz|tar|woff2?|ttf|eot|mp4|webm|mp3|wav)$/i;

const utf8Decoder = new TextDecoder("utf-8", { ignoreBOM: true });
const utf8Encoder = new TextEncoder();
function decodeUtf8(bytes) {
  if (!bytes) return "";
  return typeof bytes === "string" ? bytes : utf8Decoder.decode(bytes);
}

function missingFile(err) {
  return Boolean(err && (err.code === "ENOENT" || err.code === "ENOTDIR" || err.status === 404));
}

function stampUrl(stamp) {
  if (!stamp) return null;
  try {
    const parsed = JSON.parse(stamp);
    return typeof parsed?.[0] === "string" ? parsed[0] : null;
  } catch {
    return null;
  }
}

function isBrowserRendered(stamp) {
  if (!stamp) return false;
  try {
    return JSON.parse(stamp)?.[1] === "browser";
  } catch {
    return false;
  }
}

async function readRoute(src, remote, key, route, previous) {
  if (remote) return src.read(route, previous);
  const files = key === "index.html" || key.endsWith(".html") ? [key] : [`${key}/index.html`, `${key}.html`];
  for (const file of files) {
    try {
      return { ...(await src.read(file, previous)), basePath: route };
    } catch (e) {
      if (!missingFile(e) || file === files[files.length - 1]) throw e;
    }
  }
  throw new Error(`找不到文档页：${key}`);
}

function readTreeSidebar(doc, selector, resolve) {
  const items = Array.from(doc.querySelectorAll(selector));
  if (!items.length) return [];
  const itemSet = new Set(items);
  const byEl = new Map();
  const roots = [];
  for (const el of items) {
    let parentEl = el.parentElement;
    while (parentEl && !itemSet.has(parentEl)) parentEl = parentEl.parentElement;
    const anchor = Array.from(el.querySelectorAll("a[href]")).find((a) => {
      let cur = a.parentElement;
      while (cur && cur !== el) {
        if (itemSet.has(cur)) return false;
        cur = cur.parentElement;
      }
      return true;
    });
    const href = anchor?.getAttribute("href")?.trim();
    const ref = href && href !== "#" ? resolve(href) : null;
    const rawTitle =
      anchor?.textContent ??
      Array.from(el.childNodes)
        .filter((n) => {
          const name = n.nodeName.toUpperCase();
          if (name === "UL" || name === "OL") return false;
          if (n.nodeType === 1 && (itemSet.has(n) || items.some((other) => other !== el && n.contains(other)))) {
            return false;
          }
          return true;
        })
        .map((n) => n.textContent)
        .join(" ");
    const title = rawTitle.replace(/\s+/g, " ").trim();
    if (!title) continue;
    const hasChildren = items.some((other) => other !== el && el.contains(other));
    if (!ref && !hasChildren) continue;
    const node = { title };
    if (ref) {
      node.path = ref.relative;
      if (ref.fragment) node.fragment = ref.fragment;
    }
    if (hasChildren) node.children = [];
    if (parentEl && byEl.has(parentEl)) {
      const pNode = byEl.get(parentEl);
      pNode.children = pNode.children || [];
      pNode.children.push(node);
    } else {
      roots.push(node);
    }
    byEl.set(el, node);
  }
  return roots;
}

function langScope(doc) {
  const lang = doc.documentElement?.getAttribute("lang")?.trim() || null;
  return lang ? JSON.stringify([lang]) : null;
}

function makePageUrl(effectiveRoot) {
  return function pageUrl(base, href) {
    try {
      const url = new URL(href, new URL(base.split("/").map(encodeURIComponent).join("/"), effectiveRoot));
      return ["http:", "https:"].includes(url.protocol) && !url.username && !url.password ? url : null;
    } catch {
      return null;
    }
  };
}

async function followLandingCta(entryDoc, entryResource, source, remote, cfg) {
  const { parseHTML, pageKey } = host;
  const hasDocBody = (doc) => Boolean(doc.querySelector(cfg.body)?.textContent?.trim());
  const hasDocTree = (doc) => !cfg.tree || Boolean(doc.querySelector(cfg.tree));
  if (!cfg.landingLinkSelector || (hasDocBody(entryDoc) && hasDocTree(entryDoc))) {
    return { entryDoc, entryResource };
  }
  const landingBase = entryResource.basePath || "index.html";
  const seen = new Set([pageKey(landingBase)]);
  let fallback = null;
  let tried = 0;
  for (const a of Array.from(entryDoc.querySelectorAll(cfg.landingLinkSelector))) {
    if (tried >= 8) break;
    const href = a.getAttribute("href")?.trim();
    if (!href || href.startsWith("#")) continue;
    const target = source.resolve(landingBase, href);
    if (!target) continue;
    const key = pageKey(target.relative);
    if (seen.has(key) || ASSET_LIKE_RE.test(key)) continue;
    seen.add(key);
    tried++;
    try {
      const nextRes = await readRoute(source, remote, key, target.relative);
      if (nextRes.bytes) {
        const nextDoc = parseHTML(decodeUtf8(nextRes.bytes)).document;
        if (hasDocBody(nextDoc)) {
          if (hasDocTree(nextDoc)) return { entryDoc: nextDoc, entryResource: nextRes };
          if (!fallback && !hasDocBody(entryDoc)) fallback = { entryDoc: nextDoc, entryResource: nextRes };
        }
      }
    } catch {
      // ignore unreachable CTA target
    }
  }
  return fallback || { entryDoc, entryResource };
}

function buildExcludedPrefixes(entryDoc, source, entryBasePath, entryPath, switcherSelector, baseExcludes) {
  const { pageKey } = host;
  const set = new Set((baseExcludes || []).map((p) => p.replace(/^\/+/, "").replace(/\/?$/, "/")));
  if (switcherSelector) {
    const entryDir = entryPath.includes("/") ? entryPath.slice(0, entryPath.lastIndexOf("/") + 1) : "";
    for (const a of Array.from(entryDoc.querySelectorAll(switcherSelector))) {
      const href = a.getAttribute("href")?.trim();
      if (!href || href.startsWith("#")) continue;
      const target = source.resolve(entryBasePath, href);
      if (!target) continue;
      const altKey = pageKey(target.relative);
      if (altKey === entryPath || altKey === "index.html") continue;
      const altPrefix = altKey.includes("/") ? `${altKey.split("/", 1)[0]}/` : `${altKey}/`;
      if (altPrefix && (!entryDir || !entryDir.startsWith(altPrefix))) set.add(altPrefix);
    }
  }
  const list = [...set];
  return (key) => list.some((prefix) => key === prefix.slice(0, -1) || key.startsWith(prefix));
}

const VP_CFG = {
  landingLinkSelector: ".VPHero a.VPButton[href], a.VPButton[href], .VPNavBarMenu a.VPLink[href], header a.VPLink[href], a.vt-menu-link[href], a.is-menu-link[href], header a[href*=\"/docs\"], header a[href*=\"/guide\"]",
  body: ".vp-doc, .vt-doc, .doc-content, main .VPDoc .content-container, main article",
  tree: "#VPSidebarNav .VPSidebarItem, aside.VPSidebar .VPSidebarItem, #VPSidebarNav .group > section.VPSidebarGroup, #VPSidebarNav section.VPSidebarGroup a.link, .sidebar-group, .sidebar-group a.link",
  sidebar: "#VPSidebarNav, aside.VPSidebar, .sidebar-groups, .VPNavBarMenu, aside nav",
  switcherSelector: ".VPNavBarTranslations a[href]",
  next: "a.pager-link.next, a[rel=\"next\"]",
  excludePrefixes: ["/blog", "/changelog"],
  readySelector: ".vp-doc, .vt-doc, .doc-content",
  expandSelector: "#VPSidebarNav .caret",
  settleMs: 400,
};

function transformVitePressBody(body) {
  for (const el of Array.from(body.querySelectorAll(".custom-block"))) {
    const tokens = new Set((el.getAttribute("class") || "").toLowerCase().split(/\s+/).filter(Boolean));
    const has = (...names) => names.some((n) => tokens.has(n));
    el.classList.add("mb-callout");
    if (has("danger", "error")) el.classList.add("mb-callout-danger");
    else if (has("warning", "caution")) el.classList.add("mb-callout-warning");
    else if (has("tip", "success")) el.classList.add("mb-callout-tip");
    else if (has("info", "note", "details")) el.classList.add("mb-callout-info");
    const titleEl = el.querySelector(".custom-block-title");
    if (titleEl) titleEl.classList.add("mb-callout-title");
  }
}

module.exports = {
  async readSite(ctx) {
    const { source, home, homeResource, checkCancel, renderPage } = ctx;
    const { parseHTML, resolveSiteRef, readSitemapUrls, SidebarMerge, indexNavigation, pageKey, createHash } = host;
    const remote = /^https?:\/\//i.test(source.root);
    let { entryDoc, entryResource } = await followLandingCta(home, homeResource, source, remote, VP_CFG);

    const canonical = entryDoc.querySelector('link[rel="canonical"]')?.getAttribute("href");
    const effectiveRoot = new URL(remote ? source.root : (canonical || "https://local.invalid/"));
    effectiveRoot.pathname = effectiveRoot.pathname.replace(/\/index\.html$/, "/").replace(/\/?$/, "/");
    const pageUrl = makePageUrl(effectiveRoot);

    const alreadyRendered = isBrowserRendered(entryResource.stamp);
    if (remote && renderPage && !alreadyRendered && !entryDoc.querySelector(VP_CFG.body)?.textContent?.trim()) {
      checkCancel?.();
      const rendered = await renderPage({
        url: stampUrl(entryResource.stamp) || source.root,
        scopeOrigin: effectiveRoot.origin,
        readySelector: VP_CFG.readySelector,
        expandSelector: VP_CFG.expandSelector,
        settleMs: VP_CFG.settleMs,
      });
      const buf = utf8Encoder.encode(rendered.html);
      entryDoc = parseHTML(rendered.html).document;
      entryResource = {
        bytes: buf,
        stamp: JSON.stringify([rendered.finalUrl, "browser", createHash("sha256").update(buf).digest("hex")]),
      };
    }

    const entryTargetRef = remote ? resolveSiteRef(effectiveRoot, "index.html", stampUrl(entryResource.stamp) || source.root) : null;
    const entryBasePath = entryTargetRef?.relative || entryResource.basePath || "index.html";
    const entryPath = pageKey(entryBasePath);
    entryResource = { ...entryResource, basePath: entryBasePath };

    const isExcluded = buildExcludedPrefixes(entryDoc, source, entryBasePath, entryPath, VP_CFG.switcherSelector, VP_CFG.excludePrefixes);
    const resolvePage = (base, href) => {
      const target = source.resolve(base, href);
      return target && { ...target, relative: pageKey(target.relative) };
    };

    const routes = new Map();
    const addRoute = (base, rawHref) => {
      const target = source.resolve(base, rawHref);
      if (!target) return;
      const key = pageKey(target.relative);
      if (isExcluded(key) || ASSET_LIKE_RE.test(key)) return;
      const abs = pageUrl(base, rawHref);
      routes.set(key, abs?.pathname.endsWith("/") ? target.relative.replace(/index\.html$/, "") : target.relative);
    };
    const collectNav = (doc) => {
      const navSel = [...VP_CFG.tree.split(","), ...VP_CFG.sidebar.split(",")].map((s) => `${s.trim()} a[href]`).concat(VP_CFG.next).join(", ");
      for (const a of doc.querySelectorAll(navSel)) {
        const href = a.getAttribute("href");
        if (href && !href.startsWith("#")) addRoute(entryBasePath, href);
      }
    };

    // Fallback chain: sitemap -> nav-links -> render-links
    try {
      for (const raw of await readSitemapUrls(source, checkCancel)) addRoute(entryBasePath, raw);
    } catch (err) {
      if (err instanceof Error && /超出文档站/.test(err.message)) throw err;
    }
    if (routes.size === 0) collectNav(entryDoc);
    if (routes.size === 0 && remote && renderPage && !isBrowserRendered(entryResource.stamp)) {
      checkCancel?.();
      const rendered = await renderPage({
        url: stampUrl(entryResource.stamp) || source.root,
        scopeOrigin: effectiveRoot.origin,
        scopePrefix: effectiveRoot.pathname,
        readySelector: VP_CFG.readySelector,
        expandSelector: VP_CFG.expandSelector,
        settleMs: VP_CFG.settleMs,
      });
      entryDoc = parseHTML(rendered.html).document;
      collectNav(entryDoc);
    }

    routes.set(entryPath, entryBasePath);
    const paths = new Set([entryPath, ...routes.keys()]);
    const readSidebar = (doc, resolve) => readTreeSidebar(doc, VP_CFG.tree, resolve);
    let tree = indexNavigation(entryDoc, source, entryBasePath, paths, VP_CFG.tree, entryPath, resolvePage);
    const initialSidebar = readSidebar(entryDoc, (href) => resolvePage(entryBasePath, href));
    if (initialSidebar.length) {
      const nav = new SidebarMerge();
      const entryTitle = entryDoc.querySelector("h1")?.textContent?.trim() || entryPath;
      for (const p of paths) nav.add(p, p === entryPath ? entryTitle : p, p === entryPath ? initialSidebar : []);
      tree = nav.entries();
    }

    const readPage = (key, previous) => readRoute(source, remote, key, routes.get(key) ?? key, previous);
    return {
      source,
      entry: entryResource,
      entryPath,
      mergeSidebar: true,
      scope: langScope(entryDoc),
      scopeOf: langScope,
      isExcluded,
      renderPage: remote ? renderPage : undefined,
      browserMode: "structure",
      browserOpts: { readySelector: VP_CFG.readySelector, settleMs: VP_CFG.settleMs },
      pageUrl: remote ? pageUrl : null,
      readPage,
      resolve: source.resolve,
      resolvePage,
      paths,
      tree,
      readSidebar,
      transformBody: transformVitePressBody,
      async pageExists(key) {
        if (remote) return source.exists(routes.get(key) ?? key);
        try { await readPage(key); return true; } catch (e) { if (missingFile(e)) return false; throw e; }
      },
    };
  },
};
