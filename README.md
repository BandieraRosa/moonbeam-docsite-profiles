# moonbeam-docsite-profiles

MoonBeam 的实验性文档站框架插件仓库，通过纯声明式 `siteProfiles` JSON 挂载 **MkDocs（含 Material for MkDocs）** 与 **VitePress** 站点画像，用于离线导入、目录导航与跨页 AI 伴读。

## 目录结构

```text
moonbeam-docsite-profiles/
├── manifest.json             # 声明 sites:profile 权限与 siteProfiles 列表
├── main.js                   # 满足插件包规范的最小生命周期入口（解析阶段不执行）
├── profiles/
│   ├── mkdocs.json           # MkDocs / Material for MkDocs 画像（search/search_index.json 枚举）
│   └── vitepress.json        # VitePress 画像（nav-links 枚举 + structure 折叠侧栏兜底）
└── README.md
```

## 本地安装测试

1. 将 `manifest.json`、`main.js`、`profiles/` 打包为 `.zip`（或直接使用导出的 `moonbeam-docsite-profiles.zip`）。
2. 在 MoonBeam 中打开 **设置 → 插件 → 本地安装（.zip）** 安装并启用。
3. 回到书架点击 **「＋ → 选择文件夹 / 粘贴链接」**，导入 MkDocs 或 VitePress 文档站即可。

## 当前接口能力与实测观察

在现有 MoonBeam `SiteProfile` 契约下：

- **MkDocs / Material for MkDocs**：
  - 可用 `search/search_index.json`（`docs[].location`）稳定枚举所有页面并离线归档正文、跨页链接与分块。
  - **局限**：开启 `navigation.tabs` 多分区标签页时，由于宿主目前仅在入口页提取一次导航树（不跨页合并插件侧栏），非当前标签页下的子目录层级无法自动展开合并；`.admonition` 提示块会被清洗为普通 `<div>`。
- **VitePress**：
  - 从任意文档页（带 `#VPSidebarNav` 和 `.vp-doc`）进入时，可通过 `nav-links` 枚举当前侧栏内的全部文档页，并配合 `browser.mode = "structure"` 展开折叠分组。
  - **局限**：如果用户粘贴的是 VitePress 营销落地页（首页只有 Hero 按钮、没有 `#VPSidebarNav` 和 `.vp-doc`），当前契约缺少落地页自动跳入 `/guide/` 或 `/docs/` 的声明项；且多侧栏分组站（如 `/guide/` 与 `/api/` 各自独立侧栏）无法跨页合并多个侧栏，也无法在 `sitemap` 与 `nav-links` 之间配置回退链。
