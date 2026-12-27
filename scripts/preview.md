# Windows 本地预览

安装 Node.js 和项目依赖（`pnpm install`）后，在项目根目录用 PowerShell 运行。

```powershell
.\scripts\preview.ps1 start
.\scripts\preview.ps1 status
.\scripts\preview.ps1 stop
```

打开[测试导航](http://127.0.0.1:5173/dev-links.html)或[游戏](http://127.0.0.1:5173/)。所有入口共用 5173。部分素材对照页依赖本地生成的 public 文件。主线文档创建后刷新导航即可进入。

脚本通过 Windows WMI 隐藏启动 Vite，关闭启动终端后继续运行。重复启动复用同一进程。脚本核对回环监听地址、Node 路径、本项目 Vite 绝对路径和完整启动参数，遇到其他监听者会报错退出。请在切换 Node 版本、移动项目或注销前停止预览。重启电脑后需手动启动。
