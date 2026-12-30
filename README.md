# 咲恋桌宠（Saren Desktop Pet） v1.0

Windows x64 独立桌面伴侣，基于 [PC2005-cloud/dsh-pet](https://github.com/PC2005-cloud/dsh-pet) 改编制作。收录《公主连结 Re:Dive》**咲恋**四套官方装扮，提供旋身粒子换装、专属水彩场景背景、72 张分装扮透明表情包，以及可选的本地 AI Agent 联动（支持 **Codex**、**Antigravity**、**Claude Code**）。

> 下载开箱即用的便携版：前往 [Releases · v1.0](https://github.com/hataxin/saren-pet/releases/tag/v1.0) 下载 `Saren-1.0-Windows-x64.zip`，完整解压到固定目录后双击 **`咲恋桌宠.exe`** 即可运行。

---

## 核心特性

### 1. 四套官方装扮 & 旋身粒子换装
在设置页顶部或桌面右键菜单「切换装扮」中可一键换装，换装时播放 60fps 旋身光带与主题粒子特效，并同步淡入切换对应水彩场景背景与飘落氛围粒子：

| 咲恋（新年） | 咲恋（夏日） | 咲恋（圣诞节） | 咲恋（萨拉萨利亚） |
| :---: | :---: | :---: | :---: |
| <img src="pure/app/portraits/newyear/idle.png" width="110" alt="咲恋（新年）"> | <img src="pure/app/portraits/summer/idle.png" width="110" alt="咲恋（夏日）"> | <img src="pure/app/portraits/xmas/idle.png" width="110" alt="咲恋（圣诞节）"> | <img src="pure/app/portraits/flame/idle.png" width="110" alt="咲恋（萨拉萨利亚）"> |
| 模型 ID：`133531` | 模型 ID：`110331` | 模型 ID：`114531` | 模型 ID：`127531` |
| 场景：**雪梅初晴** | 场景：**海风正好** | 场景：**雪窗暖灯** | 场景：**金庭余晖** |
| 专属：摇扇子 / 胜利结算 | 专属：胜利结算 / 拿喇叭加油 | 专属：胜利结算 / 递姜饼人 | 专属：转圈跳舞 / 胜利结算 |

### 2. 纯日常无剑动作库（192 段透明 WebM）
- 每套装扮内置 **14 个图鉴动作 + 2 个自动过渡动作**（`被拎起来`、`东张西望`），分为 **日常 / 跑动 / 工作 / 专属** 四类，全部去除了战斗拔剑与拖拽浮空脚影。
- 提供 **节能（360p 30fps）/ 均衡（540p 60fps）/ 高清（720p 60fps）** 三档透明 VP9 WebM，默认「自动」按角色尺寸、屏幕缩放与电源状态自适应切换，丢帧时自动回落均衡档。
- 所有动画直接由官方 Spine 3.6 骨骼烘焙，脚底基准线锁定、透明边缘直通 Alpha 洁净无黑边。

### 3. 72 张分装扮透明表情包
- 4 套皮肤 × 18 种日常与任务情绪 = **72 张 256×256 透明 PNG 贴纸**，随当前装扮在桌面图文气泡与设置页「表情包」中自动切换，包含季节专属道具与台词（如新年摇扇、夏日冰茶与海风、圣诞热可可与姜饼人、萨拉萨利亚旋舞与小焰花）。

### 4. 可选的本地 AI Agent 联动
- 默认关闭，可在设置页「Agent 联动」一键接入或移除 **Codex**、**Antigravity**、**Claude Code**（修改前自动生成 `.bak` 备份），也可通过同目录 `SarenLink.exe` 从其他脚本触发。
- **三档 Token 速率映射**：`< 30 tok/s` 轻快小跑、`30–79 tok/s` 加速快跑、`≥ 80 tok/s` 全力冲刺；思考、整理归档、等待确认、异常坐下叹气均有对应动作与气泡；任务完成时在「开心欢呼」与「开心击掌」间不重复轮换。
- **隐私边界**：`SarenLink.exe` 仅通过本机 Windows 命名管道传递来源与状态元数据，不读取对话正文、不发起任何网络请求，也不替用户做任何审批决定。

---

## 快速上手

1. 从 [Releases · v1.0](https://github.com/hataxin/saren-pet/releases/tag/v1.0) 下载 `Saren-1.0-Windows-x64.zip` 并**完整解压**到固定文件夹。
2. 双击运行 **`咲恋桌宠.exe`**。
3. 常用桌面操作：
   - **左键轻戳**：触发互动反应与对话气泡；**按住拖动**可任意摆放，开启「拖拽抛掷」后可甩出弹射，关闭后松手即停。
   - **右键点击 / 单击托盘图标 / `Ctrl + 左键`**：打开菜单或设置窗口（开启「鼠标穿透」后可从托盘找回）。
   - 完整操作说明见 [pure/使用说明.md](pure/使用说明.md)，性能优化、属性测试与约束验证见 [pure/验证报告.md](pure/验证报告.md)。

---

## 从源码构建与复测

环境要求：Windows PowerShell、Node.js `>= 22.12`（验证环境 Node.js 24.19）、npm、.NET Framework 4 的 C# 编译器（系统自带 `csc.exe`）。默认直接复用仓库内已烘焙的视频与贴纸资源。

```powershell
.\Build.ps1
.\Package.ps1
```

- `Build.ps1` 会按锁文件安装构建依赖、校验 Electron 45.5.0 Windows x64 压缩包、生成目录与图标、运行属性测试并编译 `SarenLink.exe`，产物位于 `release\Saren-1.0`。
  - 本机已有原始 Electron 压缩包时可传 `-ElectronZip <路径>`；依赖已装好可追加 `-SkipInstall`。
  - 仅在需要重新从骨骼烘焙视频与缩略图时才使用 `-Render`（需 PATH 中有支持 `libvpx-vp9` 的 `ffmpeg` 与 `ffprobe`）。
- `Package.ps1` 会打包便携版、源码版 ZIP 与 SHA-256 清单到 `dist\` 并逐文件比对校验（再次打包请用 `-Destination <新目录>`）。

### 本地复测命令

```powershell
node --test pure/build/properties.test.cjs pure/build/rig.test.mjs
node pure/build/verify.mjs            # 全量逐帧解码核验（192 段视频 / 72 张贴纸 / 4 张背景）
node pure/build/verify.mjs --quick    # 快速复用核验记录对比未改动输入
node pure/build/test-agent.cjs
Start-Process .\pkg\electron.exe -ArgumentList 'pure/build/smoke.cjs' -Wait -PassThru
Start-Process .\pkg\electron.exe -ArgumentList 'pure/build/perf.cjs' -Wait -PassThru
Start-Process .\release\Saren-1.0\咲恋桌宠.exe -ArgumentList '--check' -Wait -PassThru
```

> 窗口与性能测试会使用隔离临时配置并短暂显示窗口，退出码 `0` 表示通过；建议依次运行，避免与正在开启联动的桌宠实例争用同一命名管道。

---

## 目录结构

- `pure/app`：Electron 主进程、透明桌宠窗口、设置界面、本地联动逻辑及打包资源（`pure/app/helper/shared-core.js` 保留 `dsh-pet` 的运动、碰撞与得分核心，源自上游 `e80878a`）。
- `pure/build`：Spine 骨骼采样与烘焙、图集 PMA 解码、目录生成、打包、属性测试与性能回归脚本。
- `pure/spine`：四套装扮的原始 Spine 3.6 图集、骨骼与时间轴数据。
- `pure/qa`：媒体核验明细与性能基准采样记录。
- `src/SarenLink.cs`：轻量本机 Hook 转发助手源码。

---

## 素材来源、致谢与许可

- **角色骨骼与图像素材**：来源于 [干炸里脊资源站（redive.estertion.win）](https://redive.estertion.win/) 提供的《公主连结 Re:Dive》（*Princess Connect! Re:Dive*）角色 Spine 资源（`133531`、`110331`、`114531`、`127531`）。角色及相关美术素材版权归原权利方（Cygames 等）所有。
- **上游框架**：基于 [PC2005-cloud/dsh-pet](https://github.com/PC2005-cloud/dsh-pet) 改编，保留原 MIT 许可，详见 [pure/app/LICENSE-dsh-pet.txt](pure/app/LICENSE-dsh-pet.txt)。
- **免责声明**：本项目为非商业性质的私人同人二次创作，仅供个人学习、交流与桌面陪伴使用，请勿用于商业用途。
