// MoonBeam DocSite Adapter: Docusaurus (v2 / v3)
const { parseHTML, resolveSiteRef, readSitemapUrls, selectProfileBody, createHash } = host;

const utf8Decoder = new TextDecoder("utf-8", { ignoreBOM: true });
const utf8Encoder = new TextEncoder();
function decodeUtf8(bytes) {
    if (!bytes) return "";
    return typeof bytes === "string" ? bytes : utf8Decoder.decode(bytes);
}

const SWITCHER_SELECTOR = "nav .dropdown__link[href]";
const SIDEBAR_SELECTOR = ".theme-doc-sidebar-menu, aside nav.menu > ul.menu__list";
let profile = null;

function docusaurusScope(doc) {
    const meta = (name) => doc
        .querySelector(`meta[name="docusaurus_${name}"]`)
        ?.getAttribute("content")
        ?.trim();
    const locale = meta("locale") || doc.documentElement?.getAttribute("lang");
    const tag = meta("tag") ||
        doc
            .querySelector('meta[name="docsearch:docusaurus_tag"]')
            ?.getAttribute("content")
            ?.trim();
    return doc.querySelector(profile.marker) && locale && tag?.startsWith("docs-")
        ? JSON.stringify([locale, tag, meta("version") ?? null])
        : null;
}
function docLocale(doc) {
    return (doc
        .querySelector('meta[name="docusaurus_locale"]')
        ?.getAttribute("content")
        ?.trim() ||
        doc.documentElement?.getAttribute("lang")?.trim() ||
        null);
}
// Page identity is independent of the static host's clean-URL / index.html convention.
const pageKey = (p) => p.replace(/\/index\.html$/, "").replace(/\/$/, "") || "index.html";
const missingFile = (e) => ["ENOENT", "ENOTDIR", "EISDIR"].includes(e.code ?? "");
const nonDocPath = /(?:^|\/)(?:blog|search|tags|showcase|community|technical-story|versions|changelog)(?:\/|$)/i;
const assetLikePath = /\.(?:png|jpe?g|gif|webp|bmp|svg|ico|pdf|zip|tar|gz|css|js|json|xml|txt)$/i;
function stampUrl(stamp) {
    if (!stamp)
        return null;
    try {
        const parsed = JSON.parse(stamp);
        return typeof parsed?.[0] === "string" ? parsed[0] : null;
    }
    catch {
        return null;
    }
}
function parseSameSiteUrl(href, base, origin, canonicalOrigin) {
    // Some sites publish canonical/sitemap URLs on the bare domain and serve the
    // same path on www. Only translate the metadata into a path; never fetch that host.
    try {
        const url = new URL(href, base);
        if (!["http:", "https:"].includes(url.protocol) ||
            url.username ||
            url.password)
            return null;
        if (url.origin !== origin.origin &&
            canonicalOrigin &&
            url.origin === canonicalOrigin &&
            url.protocol === origin.protocol &&
            url.host.replace(/^www\./, "") === origin.host.replace(/^www\./, ""))
            url.host = origin.host;
        return url;
    }
    catch {
        return null;
    }
}
function folderOfPath(pathname, allPathnames) {
    let clean = pathname;
    if (/\/index\.html?$/i.test(clean))
        clean = clean.replace(/\/index\.html?$/i, "/");
    else if (/[^/]+\.html?$/i.test(clean))
        clean = clean.replace(/[^/]+\.html?$/i, "");
    if (clean.endsWith("/"))
        return clean;
    if ([...allPathnames].some((other) => other !== clean && other.startsWith(`${clean}/`)))
        return `${clean}/`;
    return clean.slice(0, clean.lastIndexOf("/") + 1) || "/";
}
function commonDir(dirs) {
    const split = (d) => d.split("/").filter(Boolean);
    const common = split(dirs[0]);
    for (const dir of dirs.slice(1)) {
        const parts = split(dir);
        let i = 0;
        while (i < common.length && i < parts.length && common[i] === parts[i])
            i++;
        common.length = i;
    }
    return "/" + (common.length ? `${common.join("/")}/` : "");
}
function switcherAlternatives(doc, entryUrl, canonicalOrigin) {
    const locale = docLocale(doc);
    const entryNoSlash = entryUrl.pathname
        .replace(/\/index\.html$/i, "")
        .replace(/\/$/, "");
    const excludedEls = new Set();
    const linkInfo = new Map();
    for (const el of doc.querySelectorAll(profile.switcher)) {
        const href = el.getAttribute("href");
        if (!href || href === "#")
            continue;
        const url = parseSameSiteUrl(href, entryUrl, entryUrl, canonicalOrigin);
        if (!url || url.origin !== entryUrl.origin)
            continue;
        const key = url.pathname.replace(/\/index\.html$/i, "").replace(/\/$/, "");
        linkInfo.set(el, {
            url,
            key,
            lang: el.getAttribute("lang")?.trim() || null,
        });
    }
    const entrySlug = entryNoSlash.split("/").filter(Boolean).pop() ?? "";
    for (const [el, info] of linkInfo) {
        if (info.key === entryNoSlash)
            continue;
        if (info.lang &&
            (!locale || info.lang.toLowerCase() !== locale.toLowerCase())) {
            excludedEls.add(el);
            continue;
        }
        if (entrySlug && info.key.endsWith(`/${entrySlug}`)) {
            excludedEls.add(el);
        }
    }
    return { excludedEls, linkInfo, locale };
}
function excludedVersionPrefixes(doc, rebasedRoot, entryUrl, canonicalOrigin) {
    const ref = (href) => {
        const url = parseSameSiteUrl(href, rebasedRoot, rebasedRoot, canonicalOrigin);
        if (!url)
            return null;
        if (url.pathname + "/" === rebasedRoot.pathname)
            url.pathname = rebasedRoot.pathname;
        return resolveSiteRef(rebasedRoot, "index.html", url.href);
    };
    const entryTarget = ref(entryUrl.href);
    const entryKey = entryTarget ? pageKey(entryTarget.relative) : "index.html";
    const locale = docLocale(doc);
    const prefixes = new Set();
    const addPrefix = (prefix) => {
        const clean = prefix.replace(/^\/+/, "");
        if (clean && clean !== "/")
            prefixes.add(clean.endsWith("/") ? clean : `${clean}/`);
    };
    const inScopeLinks = new Map();
    for (const el of doc.querySelectorAll(profile.switcher)) {
        const href = el.getAttribute("href");
        if (!href || href === "#")
            continue;
        const target = ref(href);
        if (!target)
            continue;
        inScopeLinks.set(el, {
            key: pageKey(target.relative),
            lang: el.getAttribute("lang")?.trim() || null,
        });
    }
    for (const [el, info] of inScopeLinks) {
        if (info.key === entryKey)
            continue;
        if (info.lang &&
            (!locale || info.lang.toLowerCase() !== locale.toLowerCase())) {
            const prefix = entryKey !== "index.html" && info.key.endsWith(`/${entryKey}`)
                ? info.key.slice(0, info.key.length - entryKey.length)
                : `${info.key.split("/")[0]}/`;
            addPrefix(prefix);
            continue;
        }
        if (entryKey !== "index.html" && info.key.endsWith(`/${entryKey}`)) {
            addPrefix(info.key.slice(0, info.key.length - entryKey.length));
            continue;
        }
        if (entryKey === "index.html" &&
            info.key !== "index.html" &&
            !info.key.includes("/")) {
            const menu = el.closest("ul.dropdown__menu");
            if (!menu)
                continue;
            const siblings = [...menu.querySelectorAll("a[href]")]
                .map((node) => inScopeLinks.get(node))
                .filter((item) => Boolean(item));
            const hasCurrent = siblings.some((item) => item.key === "index.html");
            const allVersionOrLocale = siblings
                .filter((item) => item.key !== "index.html")
                .every((item) => !item.key.includes("/") &&
                (Boolean(item.lang) ||
                    /^(?:next|latest|canary|v?\d+(?:\.\d+)*|[a-z]{2}(?:-[a-z]{2,4})?)$/i.test(item.key)));
            if (hasCurrent && allVersionOrLocale)
                addPrefix(info.key);
        }
    }
    return prefixes;
}
const outOfScope = (e) => e?.code === "ERR_OUT_OF_SCOPE";
async function readRoute(src, remote, key, route, previous) {
    if (remote) {
        try {
            return await src.read(route, previous);
        }
        catch (e) {
            if ((!missingFile(e) && !(outOfScope(e) && !route.endsWith("/"))) ||
                route === "" ||
                route === "index.html" ||
                route.endsWith(".html"))
                throw e;
            const alt = route.endsWith("/") ? route.slice(0, -1) : `${route}/`;
            if (!alt)
                throw e;
            return src.read(alt, previous);
        }
    }
    const files = key === "index.html" || key.endsWith(".html")
        ? [key]
        : [`${key}/index.html`, `${key}.html`];
    for (const file of files) {
        try {
            return { ...(await src.read(file, previous)), basePath: route };
        }
        catch (e) {
            if (!missingFile(e) || file === files.at(-1))
                throw e;
        }
    }
    throw new Error(`找不到文档页：${key}`);
}
async function readDocusaurus(source, home, homeResource, checkCancel, renderPage) {
    const remote = /^https?:\/\//i.test(source.root);
    const initialCanonical = home
        .querySelector('link[rel="canonical"]')
        ?.getAttribute("href");
    if (!remote && !initialCanonical)
        throw new Error("本地 Docusaurus 首页缺少 canonical，无法确定 sitemap 范围");
    const initialRoot = new URL(remote ? source.root : initialCanonical);
    if (!["http:", "https:"].includes(initialRoot.protocol) ||
        initialRoot.username ||
        initialRoot.password)
        throw new Error("Docusaurus 文档地址无效");
    const initialCanonOrigin = initialCanonical
        ? new URL(initialCanonical, initialRoot).origin
        : null;
    const entryFromDom = async (doc, baseRes) => {
        const baseEntryUrl = new URL(stampUrl(baseRes?.stamp) ?? initialRoot.href);
        const { excludedEls } = switcherAlternatives(doc, baseEntryUrl, initialCanonOrigin);
        const seen = new Set();
        const candidates = [];
        for (const anchor of doc.querySelectorAll("main a[href], article a[href], .navbar a[href], nav a[href]")) {
            if (excludedEls.has(anchor))
                continue;
            const href = anchor.getAttribute("href");
            if (!href || href.startsWith("#"))
                continue;
            const targetUrl = parseSameSiteUrl(href, baseEntryUrl, initialRoot, initialCanonOrigin);
            const resolved = targetUrl
                ? resolveSiteRef(initialRoot, "index.html", targetUrl.href)
                : source.resolve("index.html", href);
            if (!resolved)
                continue;
            const key = pageKey(resolved.relative);
            if (!key ||
                key === "index.html" ||
                nonDocPath.test(key) ||
                assetLikePath.test(key) ||
                seen.has(key))
                continue;
            seen.add(key);
            const inMain = Boolean(anchor.closest("main, article"));
            const hasDocs = /(?:^|\/)docs(?:\/|$)/i.test(key);
            candidates.push({
                route: resolved.relative,
                score: (inMain ? 10 : 0) + (hasDocs ? 5 : 0),
            });
        }
        candidates.sort((a, b) => b.score - a.score);
        let lastError = null;
        const matches = await Promise.all(candidates.slice(0, 6).map(async (cand) => {
            checkCancel?.();
            let res;
            try {
                res = await readRoute(source, remote, pageKey(cand.route), cand.route);
            }
            catch (error) {
                if (missingFile(error) ||
                    error?.code === "ERR_OUT_OF_SCOPE" ||
                    (error instanceof Error &&
                        /超出文档站来源或路径范围/.test(error.message)))
                    return null;
                lastError = error;
                return null;
            }
            if (!res.bytes)
                return null;
            const candidateDoc = parseHTML(decodeUtf8(res.bytes)).document;
            return docusaurusScope(candidateDoc) &&
                selectProfileBody(candidateDoc, profile.body)
                ? { doc: candidateDoc, res, landing: doc }
                : null;
        }));
        const match = matches.find(Boolean) ?? null;
        if (match)
            return match;
        checkCancel?.();
        if (lastError)
            throw lastError;
        return null;
    };
    let entryDoc = home;
    let entryResource = homeResource;
    let landingDoc = null;
    if (!docusaurusScope(entryDoc) ||
        !selectProfileBody(entryDoc, profile.body)) {
        let hit = await entryFromDom(home, homeResource);
        if (!hit && remote && renderPage) {
            checkCancel?.();
            const targetHref = stampUrl(homeResource?.stamp) ?? initialRoot.href;
            const rendered = await renderPage({
                url: targetHref,
                scopeOrigin: initialRoot.origin,
                readySelector: `${profile.body}, ${profile.sidebar}, main a[href]`,
                expandSelector: ".menu__link--sublist",
            });
            const renderedDoc = parseHTML(rendered.html).document;
            const buf = utf8Encoder.encode(rendered.html);
            const renderedRes = {
                bytes: buf,
                stamp: JSON.stringify([
                    rendered.finalUrl,
                    "browser",
                    createHash("sha256").update(buf).digest("hex"),
                ]),
            };
            if (docusaurusScope(renderedDoc) &&
                selectProfileBody(renderedDoc, profile.body)) {
                entryDoc = renderedDoc;
                entryResource = renderedRes;
            }
            else {
                hit = await entryFromDom(renderedDoc, renderedRes);
                if (hit) {
                    landingDoc = hit.landing;
                    entryDoc = hit.doc;
                    entryResource = hit.res;
                }
            }
        }
        else if (hit) {
            landingDoc = hit.landing;
            entryDoc = hit.doc;
            entryResource = hit.res;
        }
        if (!docusaurusScope(entryDoc) ||
            !selectProfileBody(entryDoc, profile.body))
            throw new Error("请选择包含正文和语言、版本标记的 Docusaurus 文档首页");
    }
    const scope = docusaurusScope(entryDoc);
    const canonical = entryDoc.querySelector('link[rel="canonical"]')?.getAttribute("href") ??
        initialCanonical;
    if (!remote && !canonical)
        throw new Error("本地 Docusaurus 首页缺少 canonical，无法确定 sitemap 范围");
    const canonicalOrigin = canonical
        ? new URL(canonical, initialRoot).origin
        : initialCanonOrigin;
    const entryUrl = new URL(remote ? (stampUrl(entryResource?.stamp) ?? source.root) : canonical);
    const sidebarUrls = [];
    for (const anchor of entryDoc.querySelectorAll(`${profile.sidebar} a[href]`)) {
        const href = anchor.getAttribute("href");
        if (!href || href === "#" || anchor.getAttribute("role") === "button")
            continue;
        const url = parseSameSiteUrl(href, entryUrl, entryUrl, canonicalOrigin);
        if (url && url.origin === entryUrl.origin)
            sidebarUrls.push(url);
    }
    const allSidebarPaths = new Set([
        entryUrl.pathname,
        ...sidebarUrls.map((u) => u.pathname),
    ]);
    const entryDir = folderOfPath(entryUrl.pathname, allSidebarPaths);
    const preFetched = new Map();
    let sidebarRoot = entryDir;
    const offBranchSidebarUrls = sidebarUrls.filter((u) => !folderOfPath(u.pathname, allSidebarPaths).startsWith(entryDir));
    if (offBranchSidebarUrls.length > 0 && (!remote || !source.rebase)) {
        sidebarRoot = commonDir([...allSidebarPaths].map((p) => folderOfPath(p, allSidebarPaths)));
    }
    else if (offBranchSidebarUrls.length > 0 && remote && source.rebase) {
        // Only widen beyond the entry directory when off-branch sidebar links point to pages in the same docs scope.
        const verifiedPaths = [entryDir];
        const byBranch = new Map();
        for (const url of offBranchSidebarUrls) {
            const folder = folderOfPath(url.pathname, allSidebarPaths);
            if (!byBranch.has(folder))
                byBranch.set(folder, url);
        }
        await Promise.all([...byBranch.entries()].slice(0, 8).map(async ([folder, url]) => {
            checkCancel?.();
            const candRoot = commonDir([entryDir, folder]);
            const probeSource = source.rebase(candRoot);
            const rel = resolveSiteRef(new URL(probeSource.root), "index.html", url.href);
            if (!rel)
                return;
            try {
                const res = await probeSource.read(rel.relative);
                if (!res.bytes)
                    return;
                const doc = parseHTML(decodeUtf8(res.bytes)).document;
                if (docusaurusScope(doc) === scope &&
                    selectProfileBody(doc, profile.body)) {
                    const finalHref = stampUrl(res.stamp) ?? url.href;
                    preFetched.set(new URL(finalHref).pathname, res);
                    verifiedPaths.push(folder);
                }
            }
            catch {
                checkCancel?.();
            }
        }));
        sidebarRoot = commonDir(verifiedPaths);
    }
    const { excludedEls } = switcherAlternatives(entryDoc, entryUrl, canonicalOrigin);
    let docsRootPath = sidebarRoot;
    if (remote && source.rebase) {
        const ancestorCandidates = new Map();
        const navSelector = (container) => container === landingDoc
            ? container.querySelectorAll("nav a[href], main a[href]")
            : container.querySelectorAll("nav a[href]");
        const candDocs = landingDoc ? [entryDoc, landingDoc] : [entryDoc];
        for (const container of candDocs) {
            for (const anchor of navSelector(container)) {
                if (excludedEls.has(anchor) || anchor.closest(profile.sidebar))
                    continue;
                const href = anchor.getAttribute("href");
                if (!href || href.startsWith("#"))
                    continue;
                const url = parseSameSiteUrl(href, entryUrl, entryUrl, canonicalOrigin);
                if (!url || url.origin !== entryUrl.origin)
                    continue;
                url.hash = "";
                url.search = "";
                if (url.pathname === "/" ||
                    url.pathname.startsWith(sidebarRoot) ||
                    nonDocPath.test(url.pathname) ||
                    assetLikePath.test(url.pathname))
                    continue;
                const candFolder = folderOfPath(url.pathname, new Set([url.pathname, sidebarRoot]));
                const anc = commonDir([sidebarRoot, candFolder]);
                if (anc !== sidebarRoot &&
                    sidebarRoot.startsWith(anc) &&
                    !ancestorCandidates.has(anc)) {
                    ancestorCandidates.set(anc, url);
                }
            }
        }
        const probeAncestor = async (anc, url) => {
            checkCancel?.();
            const probeSource = source.rebase(anc);
            const rel = resolveSiteRef(new URL(probeSource.root), "index.html", url.href);
            if (!rel)
                return null;
            try {
                const res = await probeSource.read(rel.relative);
                if (!res.bytes)
                    return null;
                const doc = parseHTML(decodeUtf8(res.bytes)).document;
                if (docusaurusScope(doc) === scope &&
                    selectProfileBody(doc, profile.body)) {
                    const finalHref = stampUrl(res.stamp) ?? url.href;
                    return { anc, pathname: new URL(finalHref).pathname, res };
                }
            }
            catch {
                checkCancel?.();
            }
            return null;
        };
        const nonRootAncestors = [...ancestorCandidates.keys()]
            .filter((anc) => anc !== "/")
            .sort((a, b) => a.length - b.length);
        const matches = await Promise.all(nonRootAncestors.map((anc) => probeAncestor(anc, ancestorCandidates.get(anc))));
        const firstMatch = matches.find(Boolean);
        if (firstMatch) {
            docsRootPath = firstMatch.anc;
            preFetched.set(firstMatch.pathname, firstMatch.res);
        }
        else {
            const rootCand = ancestorCandidates.get("/");
            if (docsRootPath !== "/" &&
                rootCand &&
                !rootCand.pathname.startsWith(docsRootPath)) {
                const rootMatch = await probeAncestor("/", rootCand);
                if (rootMatch) {
                    docsRootPath = rootMatch.anc;
                    preFetched.set(rootMatch.pathname, rootMatch.res);
                }
            }
        }
    }
    const effectiveSource = remote && source.rebase && docsRootPath !== initialRoot.pathname
        ? source.rebase(docsRootPath)
        : source;
    const root = new URL(remote ? effectiveSource.root : initialCanonical);
    root.pathname = root.pathname
        .replace(/\/index\.html$/, "/")
        .replace(/\/?$/, "/");
    function pageUrl(base, href) {
        try {
            const url = new URL(href, new URL(base.split("/").map(encodeURIComponent).join("/"), root));
            return ["http:", "https:"].includes(url.protocol) &&
                !url.username &&
                !url.password
                ? url
                : null;
        }
        catch {
            return null;
        }
    }
    function ref(base, href) {
        try {
            const url = parseSameSiteUrl(href, new URL(base.split("/").map(encodeURIComponent).join("/"), root), root, canonicalOrigin);
            if (!url)
                return null;
            if (url.pathname + "/" === root.pathname)
                url.pathname = root.pathname;
            return resolveSiteRef(root, base, url.href);
        }
        catch {
            return null;
        }
    }
    const entryRef = ref("index.html", entryUrl.href);
    const entryBasePath = entryRef?.relative || "index.html";
    const entryPath = pageKey(entryBasePath);
    if (entryResource)
        entryResource = { ...entryResource, basePath: entryBasePath };
    const cachedByKey = new Map();
    for (const [pathname, res] of preFetched) {
        const resolved = ref("index.html", new URL(pathname, root).href);
        if (!resolved)
            continue;
        const key = pageKey(resolved.relative);
        if (key !== entryPath) {
            cachedByKey.set(key, { ...res, basePath: resolved.relative });
        }
    }
    const excludedPrefixes = excludedVersionPrefixes(entryDoc, root, entryUrl, canonicalOrigin);
    const isExcluded = (key) => [...excludedPrefixes].some((prefix) => key === prefix.slice(0, -1) || key.startsWith(prefix));
    const routes = new Map();
    const addSitemapLoc = (raw) => {
        const target = ref("index.html", raw);
        if (!target)
            return;
        const key = pageKey(target.relative);
        if (isExcluded(key) || assetLikePath.test(key))
            return;
        routes.set(key, new URL(raw).pathname.endsWith("/")
            ? target.relative.replace(/index\.html$/, "")
            : target.relative);
    };
    try {
        for (const raw of await readSitemapUrls(effectiveSource, checkCancel)) {
            addSitemapLoc(raw);
        }
        if (!routes.has(entryPath))
            throw new Error("Docusaurus sitemap 未列出所选文档首页，无法确认范围");
    }
    catch (error) {
        const missingSitemap = error?.code === "ENOENT" ||
            (error instanceof Error &&
                /找不到 Docusaurus sitemap\.xml/.test(error.message));
        if (!missingSitemap || !remote || !renderPage)
            throw error;
        checkCancel?.();
        const rendered = await renderPage({
            url: entryUrl.href,
            scopeOrigin: root.origin,
            scopePrefix: root.pathname,
            readySelector: `${profile.sidebar}, ${profile.body}`,
            expandSelector: ".menu__link--sublist",
        });
        const renderedDoc = parseHTML(rendered.html).document;
        routes.set(entryPath, entryBasePath);
        for (const anchor of renderedDoc.querySelectorAll(`${profile.sidebar} a[href], ${profile.next}, nav a[href]`)) {
            if (anchor.closest("ul.dropdown__menu") && excludedEls.has(anchor))
                continue;
            const href = anchor.getAttribute("href");
            if (!href || href.startsWith("#"))
                continue;
            const targetUrl = pageUrl(entryBasePath, href);
            if (targetUrl)
                addSitemapLoc(targetUrl.href);
        }
    }
    const paths = new Set([entryPath, ...routes.keys()]);
    async function readPage(key, previous) {
        const cached = cachedByKey.get(key);
        if (cached && (!previous || previous !== cached.stamp)) {
            cachedByKey.delete(key);
            return cached;
        }
        if (cached && previous === cached.stamp) {
            cachedByKey.delete(key);
            return { stamp: previous };
        }
        const route = routes.get(key) ?? key;
        return readRoute(effectiveSource, remote, key, route, previous);
    }
    return {
        profile,
        scope,
        source: effectiveSource,
        entry: entryResource,
        entryPath,
        paths,
        isExcluded,
        readPage,
        resolve: ref,
        pageUrl,
        resolvePage(base, href) {
            const target = ref(base, href);
            return target && { ...target, relative: pageKey(target.relative) };
        },
        async pageExists(key) {
            if (remote) {
                const route = routes.get(key) ?? key;
                try {
                    if (await effectiveSource.exists(route))
                        return true;
                }
                catch (e) {
                    if (!outOfScope(e) || route.endsWith("/"))
                        throw e;
                }
                if (route && route !== "index.html" && !route.endsWith(".html")) {
                    const alt = route.endsWith("/") ? route.slice(0, -1) : `${route}/`;
                    if (alt) {
                        try {
                            return await effectiveSource.exists(alt);
                        }
                        catch (e) {
                            if (outOfScope(e))
                                return false;
                            throw e;
                        }
                    }
                }
                return false;
            }
            try {
                await readPage(key);
                return true;
            }
            catch (e) {
                if (missingFile(e))
                    return false;
                throw e;
            }
        },
    };
}


function readDocusaurusSidebar(doc, resolve) {
  const menu = doc.querySelector(SIDEBAR_SELECTOR);
  function readList(list) {
    const items = [];
    for (const li of list.children) {
      if (li.localName !== "li") continue;
      const label = li.querySelector(".menu__link");
      if (!label || label.closest("li") !== li) continue;
      const title = label.textContent?.replace(/\s+/g, " ").trim();
      if (!title) continue;
      const children = Array.from(li.children).find((el) => el.localName === "ul");
      const category =
        !!children ||
        label.classList.contains("menu__link--sublist") ||
        li.classList.contains("theme-doc-sidebar-item-category");
      const href = label.getAttribute("href");
      const target =
        href && href !== "#" && label.getAttribute("role") !== "button"
          ? resolve(href)
          : null;
      if (!category && !target) continue;
      const item = { title };
      if (target) {
        item.path = target.relative;
        if (target.fragment) item.fragment = target.fragment;
      }
      if (category) item.children = children ? readList(children) : [];
      items.push(item);
    }
    return items;
  }
  return menu ? readList(menu) : [];
}

function metaRefreshHref(doc) {
  const meta = doc.querySelector('meta[http-equiv="refresh" i][content]');
  const match = meta?.getAttribute("content")?.match(/(?:^|;)\s*url\s*=\s*(['"]?)([^'";\s]+)\1/i);
  return match?.[2] || null;
}

module.exports = {
  async readSite(ctx) {
    profile = {
      ...ctx.profile,
      switcher: SWITCHER_SELECTOR,
      sidebar: ctx.profile.sidebar || SIDEBAR_SELECTOR,
    };
    const site = await readDocusaurus(
      ctx.source,
      ctx.home,
      ctx.homeResource,
      ctx.checkCancel,
      ctx.renderPage,
    );
    const expectedScope = site.scope;
    return {
      ...site,
      mergeSidebar: true,
      sidebarSelector: profile.sidebar,
      scopeOf: docusaurusScope,
      browserMode: "auto",
      browserOpts: { readySelector: profile.body, settleMs: undefined },
      readSidebar: readDocusaurusSidebar,
      transformBody(body, doc) {
        for (const img of Array.from(body.querySelectorAll("img"))) {
          const cls = img.getAttribute("class") || "";
          if (/themedComponent--light/i.test(cls)) img.classList.add("mb-only-light");
          else if (/themedComponent--dark/i.test(cls)) img.classList.add("mb-only-dark");
        }
        for (const el of Array.from(body.querySelectorAll(".theme-admonition, .admonition"))) {
          const tokens = new Set((el.getAttribute("class") || "").toLowerCase().split(/\s+/).filter(Boolean));
          const has = (...names) => names.some((n) => tokens.has(n));
          el.classList.add("mb-callout");
          if (has("danger", "error", "alert--danger", "theme-admonition-danger")) el.classList.add("mb-callout-danger");
          else if (has("warning", "caution", "attention", "alert--warning", "theme-admonition-warning", "theme-admonition-caution")) el.classList.add("mb-callout-warning");
          else if (has("tip", "hint", "success", "alert--success", "theme-admonition-tip")) el.classList.add("mb-callout-tip");
          else if (has("info", "seealso", "alert--info", "theme-admonition-info")) el.classList.add("mb-callout-info");
          const heading = el.querySelector("[class*='admonitionHeading'], .admonition-title");
          if (heading) heading.classList.add("mb-callout-title");
        }
        for (const a of Array.from(body.querySelectorAll("a.card, a[class*='docCard']"))) {
          a.classList.add("mb-card");
        }
      },
      fallbackBody(doc) {
        if (
          Boolean(doc.querySelector(profile.marker)) &&
          !doc.querySelector(profile.body) &&
          (doc.querySelector("main")?.textContent?.replace(/\s+/g, " ").trim().length ?? 0) >= 200
        ) {
          return doc.querySelector("main");
        }
        return null;
      },
      checkPageScope(doc, pagePath, hasPrior) {
        if (!expectedScope || docusaurusScope(doc) === expectedScope) return true;
        if (
          !doc.querySelector(profile.marker) ||
          (!doc.querySelector('meta[name="docusaurus_tag"][content]') &&
            !doc.querySelector('meta[name="docsearch:docusaurus_tag"][content]'))
        ) {
          const titleText = doc.querySelector("title")?.textContent?.trim() ?? "";
          const bodyTextLen = (doc.body?.textContent ?? "").replace(/\s+/g, " ").trim().length;
          const looksLikeRealNonDocApp =
            !hasPrior &&
            !metaRefreshHref(doc) &&
            Boolean(doc.querySelector("nav, main, article, #__docusaurus, #__next")) &&
            bodyTextLen >= 200 &&
            !/^(?:just a moment|attention required|access denied|403\b|404\b|502\b|503\b|service unavailable|bad gateway)/i.test(titleText);
          if (looksLikeRealNonDocApp) return false;
          throw new Error(`无法确认 Docusaurus 页面范围：${pagePath}`);
        }
        return false;
      },
    };
  },
};
