# moonbeam-docsite-profiles

MoonBeam 的独立实验性文档站框架插件仓库，通过纯声明式 `siteProfiles` JSON 挂载 **MkDocs（含 Material for MkDocs）** 与 **VitePress** 站点画像，支持离线导入、目录导航、提示框样式保留与跨页 AI 伴读。

## 目录结构

```text
moonbeam-docsite-profiles/
├── manifest.json             # 声明 sites:profile 权限与 siteProfiles 列表（v0.2.0）
├── main.js                   # 满足插件包规范的最小生命周期入口（解析阶段不执行）
├── profiles/
│   ├── mkdocs.json           # MkDocs / Material for MkDocs 画像
│   └── vitepress.json        # VitePress 画像
└── README.md
```

## 已启用的 v2 声明式能力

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

## 本地安装测试

1. 将 `manifest.json`、`main.js`、`profiles/` 打包为 `.zip`（或直接使用导出的 `moonbeam-docsite-profiles.zip`）。
2. 在 MoonBeam 中打开 **设置 → 插件 → 本地安装（.zip）** 安装并启用。
3. 回到书架点击 **「＋ → 选择文件夹 / 粘贴链接」**，导入 MkDocs 或 VitePress 文档站即可。
