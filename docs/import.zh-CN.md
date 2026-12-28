# 导入曲谱

[English](import.md) · **简体中文** · [首页](../README.zh-CN.md)

## 安装可选工具

浏览器播放器可独立运行。导入脚本需要 Python 3.11 或更高版本。转换 MusicXML 和建立 MIDI 索引只需要 Python 标准库。

如需从图片识谱，请单独安装 [Audiveris](https://github.com/Audiveris/audiveris/releases)，然后在项目根目录安装 Pillow。

```sh
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
```

脚本依次检查环境变量 `AUDIVERIS`、`tools/Audiveris.app`、macOS 的应用程序目录和系统搜索路径。设置 `AUDIVERIS` 时请指向可执行文件。

## 转换乐谱

从项目根目录运行以下命令。加上 `--confirm` 可以交互确认页序和标题。

```sh
python3 scripts/score_import.py --title "钢琴练习曲" 1.png 2.png 10.png
python3 scripts/score_import.py --keep-order first.jpg last.jpg
python3 scripts/score_import.py --separate a.pdf b.pdf
python3 scripts/score_import.py --bpm 80 corrected.mxl
python3 scripts/score_import.py --help
```

默认按文件名中的数字排序，把多个文件合为一首曲子。`--keep-order` 保留传入顺序，`--separate` 分别处理。在 macOS 上可用 `--open` 打开播放器。

任何一页失败时，脚本都不会把残缺的曲目加入曲库。成功后会生成 MIDI 和报告，内容重复的 MIDI 只保留一份。无法生成合适的 ASCII 文件名时，脚本使用固定的 `score-` 标识，播放器仍显示原始标题。

## 本地目录

| 路径 | 内容 |
| --- | --- |
| `library/` | MIDI、原始曲名和生成的浏览器索引 |
| `results/` | 按时间保存的 order.txt、review.txt、score.mid、notes.json 和识别数据 |
| `corrections/` | 与输入文件对应的手工修正记录 |
| `tools/` | 可选的本地 Audiveris 程序 |
| `archive/` | 迁移时保留的旧导出文件 |

请勿将扫描件、工作文件或私人曲谱放进公开目录。**生成的 `library/index.js` 包含完整的 MIDI 数据**，也会作为 JavaScript 执行。只添加可信的 MIDI，然后运行 `python3 scripts/score_import.py --reindex`。更新 GitHub Pages 时，按原路径发布重建的索引，部署完成后刷新页面。

使用 `--migrate` 从 `results/` 的历史结果中收集 MIDI。如需跳过某份已归档的 `score.mid`，在同一目录创建空文件 `.no-library`。

## 核对结果

若双谱表钢琴伴奏之外还有独奏谱表，脚本会选取钢琴的两个谱表并报告被排除的声部。多乐器曲谱请仔细核对。

重点检查拍号、谱号变化、临时升降号、八度标记和跨页衔接。脚本使用单一速度，不会自动展开反复记号或处理跨图片的延音线。复杂曲谱可在 Audiveris 中修正后导出 MusicXML，再重新导入。使用 `--raw` 可跳过已有修正。

可编辑音符文件中，谱表 1 表示右手，谱表 2 表示左手。中央 C 对应 MIDI 60。起始时间和时长均以每四分音符 480 个 tick 计。修改完成后，把文件路径传给导入脚本即可。
