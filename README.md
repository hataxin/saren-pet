# 咲恋桌宠 1.0

Windows x64 最终版。保留四套装扮、四张场景、72 张贴纸和 192 段透明 WebM。详细操作见 [使用说明](pure/使用说明.md)，性能、属性测试、已证明的约束与反例见 [验证报告](pure/验证报告.md)。

## 构建

在解压后的源码根目录使用 PowerShell。需要 Node.js 22.12 或更高版本、npm、.NET Framework 4 的 C# 编译器。验证环境使用 Node.js 24.19 和 Electron 45.5.0 Windows x64。默认复用随包视频。

```powershell
.\Build.ps1
.\Package.ps1
```

构建脚本按锁文件安装依赖、验证 Electron 压缩包、生成目录及图标、运行属性测试、编译联动助手，输出 release\Saren-1.0。打包脚本输出 dist 下的便携版、源码版与 SHA-256 清单，解包逐文件比对。再次打包请传入新的 -Destination 路径。

本机有 Electron 45.5.0 的原始 Windows x64 压缩包时，可用 -ElectronZip 指定。依赖已安装时可追加 -SkipInstall。需要重绘时才使用 -Render，这一步要求 PATH 中有支持 libvpx-vp9 的 FFmpeg 与 FFprobe，并会重建视频及缩略图。

## 复测

```powershell
node --test pure/build/properties.test.cjs pure/build/rig.test.mjs
node pure/build/verify.mjs
node pure/build/verify.mjs --quick
node pure/build/test-agent.cjs
Start-Process .\pkg\electron.exe -ArgumentList 'pure/build/smoke.cjs' -Wait -PassThru
Start-Process .\pkg\electron.exe -ArgumentList 'pure/build/perf.cjs' -Wait -PassThru
Start-Process .\release\Saren-1.0\咲恋桌宠.exe -ArgumentList '--check' -Wait -PassThru
```

后三个窗口测试会短暂显示桌宠与设置，使用隔离配置，以退出码 0 表示成功。联动、窗口和性能测试依次运行，避免与另一个开启联动的实例争用同一管道。属性测试可通过环境变量 SAREN_SEED 指定随机种子。FFmpeg 完整核验会逐帧解码，--quick 适合同一工具环境下对比未改动的输入。它复用上次完整核验记录，变更会触发全量核验。

## 目录与许可

- pure/app 存放 Electron 主进程、桌面窗口、设置页、资源和本机联动。helper/shared-core.js 保留 dsh-pet 的运动、碰撞与得分逻辑，源自项目备份的 e80878a，保留原 MIT 许可。
- pure/build 存放素材处理、打包、属性测试、窗口与性能脚本。pure/qa 保存本次抽样和媒体明细。启动测试时会在此处写入新的临时目录与日志。
- pure/spine 保留原始图集、骨骼和时间轴。src/SarenLink.cs 只处理本机事件元数据。

素材供原项目个人使用。代码许可见 [LICENSE-dsh-pet.txt](pure/app/LICENSE-dsh-pet.txt)。
