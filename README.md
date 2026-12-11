# moonbeam-docsite-profiles

MoonBeam 的独立文档站框架插件仓库，通过极简 `siteProfiles` 声明与 CommonJS `adapter` 适配器脚本挂载 **Docusaurus**、**MkDocs（含 Material for MkDocs）** 与 **VitePress**，支持离线导入、目录导航、提示框样式保留与跨页 AI 伴读。

## 目录结构

```text
moonbeam-docsite-profiles/
├── manifest.json                 # 声明 sites:profile 权限、homepage 与 siteProfiles 列表
├── main.js                       # 满足插件包规范的最小生命周期入口
├── profiles/
│   ├── docusaurus.json           # Docusaurus v2 / v3 画像（挂载 adapters/docusaurus.js）
│   ├── mkdocs.json               # MkDocs / Material for MkDocs 画像（挂载 adapters/mkdocs.js）
│   └── vitepress.json            # VitePress 画像（挂载 adapters/vitepress.js）
├── adapters/
│   ├── docusaurus.js             # Docusaurus CommonJS 适配器（挂载根回溯、多版本隔离、折叠侧栏合并、主题图/卡片/提示框归一与防误删校验）
│   ├── mkdocs.js                 # MkDocs CommonJS 适配器（落地页跳转、search_index/sitemap/nav 回退链、版本/语言隔离、跨页侧栏合并与提示框归一）
│   └── vitepress.js              # VitePress CommonJS 适配器（落地页跳转、sitemap/nav/render 回退链、多语言与 blog 隔离、跨页侧栏合并与提示框归一）
├── .github/workflows/release.yml # 推送 v* 标签时自动打包 .zip 并发布 GitHub Release
└── README.md
```

## 已支持的文档站框架

- **Docusaurus（`profiles/docusaurus.json` + `adapters/docusaurus.js`）**：
  - 落地页跳转、深层子页自动回溯站点挂载根、多版本/多语言 Switcher 精确隔离、折叠侧栏合并、WAF/错误页防误删、本地 `canonical` 映射、双主题图片/卡片与提示框归一。
- **MkDocs / Material for MkDocs（`profiles/mkdocs.json` + `adapters/mkdocs.js`）**：
  - 落地页自动跳入、枚举回退链（`search/search_index.json` → `sitemap.xml` → `nav-links`）、多版本/多语言切换器隔离、跨页侧栏合并与提示框归一。
- **VitePress（`profiles/vitepress.json` + `adapters/vitepress.js`）**：
  - 落地页自动跳入、枚举回退链（`sitemap` → `nav-links` → `render-links`）、多语言与 `/blog`/`/changelog` 隔离、跨页侧栏合并与提示框归一。

## 在线安装与升级

1. 在 MoonBeam 中打开 **设置 → 插件 → 从 GitHub 链接安装**，粘贴仓库地址：
   `https://github.com/BandieraRosa/moonbeam-docsite-profiles`
2. MoonBeam 会自动拉取最新 GitHub Release 中的 `.zip` 资产包完成安装；后续发布新版本后，在插件管理页点击 **检查更新** 即可一键在线升级。

## 发布新版本

1. 更新 `profiles/` 或 `adapters/` 中的配置与脚本，并在 `manifest.json` 中递增 `version`（如 `0.3.0`）。
2. 提交并打同名标签推送：
   ```bash
   git tag v0.3.0
   git push origin main --tags
   ```
3. GitHub Actions 会自动校验版本号、打包包含 `profiles/` 与 `adapters/` 的 `.zip` 并发布对应 Release。
