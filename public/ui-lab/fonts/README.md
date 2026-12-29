# UI 选样页离线字体

三份静态 Regular 字体均采用 SIL Open Font License 1.1。各自的原始版权声明和完整许可保存在同目录，分发时请一并保留。选样页只通过 ../fonts.css 加载本地 WOFF2。

| CSS 字族 | 文件 | 上游原件 | 许可 |
|---|---|---|---|
| FL Sans | sans.woff2 | [Noto Sans SC 2.004-H2](https://raw.githubusercontent.com/google/fonts/main/ofl/notosanssc/NotoSansSC%5Bwght%5D.ttf) | [sans-OFL.txt](sans-OFL.txt) |
| FL Serif | serif.woff2 | [Noto Serif SC 2.003-H1](https://raw.githubusercontent.com/google/fonts/main/ofl/notoserifsc/NotoSerifSC%5Bwght%5D.ttf) | [serif-OFL.txt](serif-OFL.txt) |
| FL Kai | kai.woff2 | [霞鹜文楷 1.531](https://raw.githubusercontent.com/lxgw/LxgwWenKai/main/fonts/TTF/LXGWWenKai-Regular.ttf) | [kai-OFL.txt](kai-OFL.txt) |

## 离线重建

在仓库外的输入目录按表格顺序将原件命名为 NotoSansSC.ttf、NotoSerifSC.ttf、LXGWWenKai.ttf，分别将上游 [黑体许可](https://raw.githubusercontent.com/google/fonts/main/ofl/notosanssc/OFL.txt)、[宋体许可](https://raw.githubusercontent.com/google/fonts/main/ofl/notoserifsc/OFL.txt)、[楷体许可](https://raw.githubusercontent.com/lxgw/LxgwWenKai/main/OFL.txt) 保存为同名 .txt。上游 main 可能更新，脚本按 SHA-256 检查原件版本。

使用 Python 3.10、fonttools 4.65.0 和 brotli 1.2.1，在仓库根目录运行 `python -B scripts/ui_lab_fonts.py 输入目录`。脚本保留 GB 2312 一级 3755 字、项目 TypeScript 和选样 HTML 中的汉字、可打印 ASCII 以及上游支持的常用标点。src/uiLab 下全部 TS、CSS 和 ui-lab.html 中直接出现的非 ASCII 字符均为必需字符，缺字会中止生成。另固定保留翻页、刻度与分隔线符号（‹›′º─）及事件面板样例用字。去除 hinting，固定字重 400，重命名字族并压缩为 WOFF2。增加文案后可重新生成并检查字符覆盖。其他字重没有单独的字形文件。
