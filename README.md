# moonbeam-docsite-profiles

MoonBeam 的独立文档站框架插件仓库，通过纯声明式 `siteProfiles` JSON 挂载 **Docusaurus**、**MkDocs（含 Material for MkDocs）** 与 **VitePress** 站点画像，支持离线导入、目录导航、提示框样式保留与跨页 AI 伴读。

## 目录结构

```text
moonbeam-docsite-profiles/
├── manifest.json                 # 声明 sites:profile 权限、homepage 与 siteProfiles 列表
├── main.js                       # 满足插件包规范的最小生命周期入口（解析阶段不执行）
├── profiles/
│   ├── docusaurus.json           # Docusaurus v2 / v3 画像
│   ├── mkdocs.json               # MkDocs / Material for MkDocs 画像
│   └── vitepress.json            # VitePress 画像
├── .github/workflows/release.yml # 推送 v* 标签时自动打包 .zip 并发布 GitHub Release
└── README.md
```

## 已启用的声明式能力

- **Docusaurus（`profiles/docusaurus.json`）**：
  - 落地页自动跳入（`landingLinkSelector`）与挂载根自动回溯（`widenRoot: true`）：粘贴营销首页或深层子页链接时，自动定位文档入口并向上探查真实文档根。
  - 强作用域与版本/语言隔离（`scope.meta` 回退链、`metaPrefix`、`required: true`、`switcherSelector`）：兼容 v2/v3 的 `docusaurus_tag` 与 `docsearch:docusaurus_tag`，同步遇到 WAF/错误页时自动中止防误删。
  - 枚举回退链（`sitemap` → `render-links`）、跨页折叠侧栏合并（`mergeSidebar: true`）、静态落地页正文回退（`bodyFallback: "main"`）与提示框保留（`callouts`）。
- **MkDocs / Material for MkDocs（`profiles/mkdocs.json`）**：
  - 枚举回退链：优先读取 `search/search_index.json`，缺失时自动回退到 `sitemap.xml` 或侧栏 `nav-links`。
  - 跨页侧栏合并（`mergeSidebar: true`）：开启 `navigation.tabs` 多分区标签页时，自动合并各分区页面的侧栏目录树。
  - 提示框保留（`callouts`）：将 `.admonition` 及折叠提示块安全映射为宿主统一的 `.mb-callout` 样式。
  - 版本与语言隔离（`scope.switcherSelector`）：自动排除切换器指向的其他版本或语言路径前缀。
- **VitePress（`profiles/vitepress.json`）**：
  - 落地页自动跳入（`landingLinkSelector`）：用户直接粘贴营销首页时，自动顺着 Hero CTA 或顶部导航链接进入真实文档入口。
  - 枚举回退链：按 `sitemap` → `nav-links` → `render-links` 顺序发现全站文档页。
  - 跨页侧栏合并（`mergeSidebar: true`）：自动合并 `/guide/`、`/api/` 等多侧栏分组。
  - 提示框保留（`callouts: ".custom-block"`）与多语言切换器隔离（`scope.switcherSelector`）。

## 在线安装与升级

1. 在 MoonBeam 中打开 **设置 → 插件 → 从 GitHub 链接安装**，粘贴仓库地址：
   `https://github.com/BandieraRosa/moonbeam-docsite-profiles`
2. MoonBeam 会自动拉取最新 GitHub Release 中的 `.zip` 资产包完成安装；后续发布新版本后，在插件管理页点击 **检查更新** 即可一键在线升级（本地 `.zip` 安装的版本同样会依据 `manifest.json` 中的 `homepage` 自动检测更新）。

## 发布新版本

1. 更新 `profiles/` 中的画像配置，并在 `manifest.json` 中递增 `version`（如 `0.3.0`）。
2. 提交并打同名标签推送：
   ```bash
   git tag v0.3.0
   git push origin main --tags
   ```
3. GitHub Actions 会自动校验版本号、打包包含 `profiles/` 的 `.zip` 并发布对应 Release。
