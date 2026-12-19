# Learn Anything Skills · 学会任何东西的两个 Skill

把「只知道几个碎片名词」变成「有全局地图、看得见结构、知道下一步学什么」。

两个原创 Agent Skill（兼容 Codex / Claude Code / Agent Skills 规范）：

| Skill | 一句话 | 输入 → 产物 |
|---|---|---|
| **knowledge-atlas** 知识地图 | 把碎片概念整理成领域全景、概念关联与最佳学习路径 | 领域 + 已有碎片 → `知识地图-<领域>.md`（四层结构 + Mermaid 图，可直接在 Markdown 预览） |
| **concept-3d** 3D 知识可视化 | 把抽象概念做成能转、能拆、能点、能读说明的交互式 3D 模型图 | 概念名称 → `概念-<名称>-3D.html`（单文件，浏览器打开即用） |

![细胞膜 3D 模型预览](skills/concept-3d/examples/cell-membrane-preview.png)

> 上图：用 `concept-3d` 生成的细胞膜流动镶嵌模型（`skills/concept-3d/examples/cell-membrane.html`）截图。点击部件看功能、拖「拆解」滑块看断面。
>
> ![细胞膜 3D 模型拆解预览](skills/concept-3d/examples/cell-membrane-exploded-preview.png)
>
> 拖「拆解」滑块到 100%：上下两层磷脂分开，膜蛋白留在中间跨膜位置。

## 为什么要做这两个 Skill

2026-12-17 抖音博主「是树小姐」在视频[《codex+2个skill=你可以学会任何想学的东西》](https://www.douyin.com/video/7720155964233501986)里展示了自己做的两个 skill：

1. **知识地图 skill**：四层信息结构，解决只有碎片化概念时如何建立领域全景、概念关联和最佳学习路径。
2. **知识可视化 skill**：利用模型的 3D 视觉能力，把抽象概念（如磷脂双分子层、离子通道、ATP 驱动泵、线粒体）做成 3D 模型图。

视频没有公开这两个 skill 的具体内容。截至 2026-12-19 在 GitHub 检索 `知识地图`、`知识可视化`、`四层信息结构`、`磷脂双分子层` 等关键词，**没有找到该作者公开的原版 skill**；只有思路不同、彼此独立的相似项目（例如 [1316151417/know_map_skills](https://github.com/1316151417/know_map_skills) 的问题驱动知识地图、[wheresryan22/anatomy](https://github.com/wheresryan22/anatomy) 的等轴测机械图解）。

因此本仓库把这两个 skill **从零整理、命名并实现**：四层信息结构、工作流、模板、示例与验证脚本均为原创设计，不与原作者或上述项目存在关联。

## 仓库结构

```text
learn-anything-skills/
├── README.md
├── LICENSE
└── skills/
    ├── knowledge-atlas/                  # Skill 1：知识地图
    │   ├── SKILL.md                      # 触发条件、四层结构、6 步工作流、硬性规则、自检表
    │   ├── references/
    │   │   ├── four-layer-spec.md        # 四层字段规范、边界情况、写作规范
    │   │   └── output-template.md        # 可直接套用的 Markdown 模板
    │   └── examples/租房.md              # 完整示例：用四层结构搞懂「租房」
    └── concept-3d/                       # Skill 2：3D 知识可视化
        ├── SKILL.md                      # 触发条件、4 步工作流、模板 API、准确性规则
        ├── references/
        │   ├── modeling-playbook.md      # 坐标/色板/几何公式/标签摆放/拆解/性能/常见错误
        │   └── quality-checklist.md      # 交付前逐项验收清单
        ├── assets/viewer-template.html   # 通用 3D 查看器模板（Three.js，自动旋转/拆解/点击/标签）
        ├── scripts/verify-3d.mjs         # 无头浏览器验证脚本（截图 + 交互自测）
        └── examples/
            ├── cell-membrane.html        # 示例：细胞膜流动镶嵌模型（单文件 3D）
            └── cell-membrane-preview.png # 示例截图
```

## 安装

把两个 skill 目录复制到你的 Agent 的 skills 目录（`SKILL.md` 与 `scripts/`、`assets/`、`references/` 要一起复制）：

```bash
# Claude Code（个人级）
cp -r skills/knowledge-atlas ~/.claude/skills/
cp -r skills/concept-3d ~/.claude/skills/

# Codex（个人级）
cp -r skills/knowledge-atlas ~/.codex/skills/
cp -r skills/concept-3d ~/.codex/skills/
```

Windows PowerShell：

```powershell
Copy-Item -Recurse skills\knowledge-atlas "$HOME\.claude\skills\"
Copy-Item -Recurse skills\concept-3d    "$HOME\.claude\skills\"
```

也可以把 `skills/` 下的两个目录复制到项目的 `.claude/skills/`、`.codex/skills/` 或 `.agents/skills/` 作为项目级 skill。

## 使用示例

在已安装的 Agent 里直接说：

- **知识地图**：「用 knowledge-atlas 帮我学跨境电商，我目前只知道亚马逊和独立站」
- **知识地图（生活事务）**：「用 knowledge-atlas 帮我整理租房要注意的所有事，我只知道押一付三和中介费」
- **3D 可视化**：「用 concept-3d 画一张细胞膜的 3D 模型图，我想看懂离子通道和 ATP 泵在哪」
- **两个联用**：「先用 knowledge-atlas 给我一张 AI 领域知识地图，再挑最难的 2 个概念用 concept-3d 做 3D 图」

产出的文件默认保存在你当前的工作目录；3D 页面是单个 HTML 文件，双击用浏览器打开即可（需联网从 jsDelivr CDN 加载 Three.js）。

## 本地验证 3D 示例

需要 Node 22+ 与 Chrome/Edge（脚本自动探测，也可用环境变量 `CHROME_PATH` 指定）：

```bash
cd skills/concept-3d
python -m http.server 8123
node scripts/verify-3d.mjs http://127.0.0.1:8123/examples/cell-membrane.html preview.png --click
```

脚本会等待 3D 场景就绪，检查 JS 报错 / 绘制调用数 / 可点击部件数，截图保存到 `preview.png`，并模拟「点击部件 → 拖动拆解滑块 → 重置视角」，全部通过时退出码为 0。

## License

[MIT](LICENSE) © 2026 ZHANGJIEXIANG1