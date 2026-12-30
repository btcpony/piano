# 轻键钢琴

[English](README.md) · **简体中文**

用电脑键盘练习钢琴。练习时琴键会从默认的 61 键按曲谱音域扩展，绿色表示左手，紫色表示右手。首次打开默认显示英文，点击右上角的 **中文** 即可切换，点击 **English** 切回英文。浏览器允许本地存储时会记住选择。

![练习界面中的下落音符和左右手键位](docs/preview.png)

## 开始练习

用桌面浏览器打开 **index.html**，保持 `src/` 文件夹与它同级。三首内置练习曲无需服务器、构建或登录即可使用。

1. 打开**曲库**选曲。点**看全谱**可以跳到任意一组音符。
2. 两手食指分别放在 **F** 和 **J** 上，按亮起的键。用加号连接的键要一起按。
3. **等我弹**按左右手分别记录进度。**跟节奏**按节拍前进，跳过错过的音符。**自动示范**会为你演奏。

按空格暂停或继续，点**自由弹**即可即兴演奏。默认使用**固定音级**，也可切换为**固定唱名**。换曲或切换声部时，两手的按键排列保持不变。

## 添加曲目

点击**导入曲谱**选择本地 MIDI 文件，浏览器会尝试在当前设备保存。要把曲目加入项目曲库，将 MIDI 放入 `library/`，然后从项目根目录运行以下命令。

```sh
python3 scripts/score_import.py --reindex
```

直接打开本地文件时，页面每四秒检查一次更新。使用 GitHub Pages 时，保留目录结构，将更新后的 `library/index.js` 与 `index.html`、`src/` 一起发布，部署完成后刷新页面。页面会从当前项目路径（例如 `/piano/`）读取曲库。

从图片识别印刷乐谱需要安装[可选识别工具](docs/import.zh-CN.md)。同一首曲子的所有页面应一次传入。

```sh
python3 scripts/score_import.py --title "我的练习曲" page-1.png page-2.png
```

## 项目结构

| 路径 | 用途 |
| --- | --- |
| `index.html` | 练习页面 |
| `src/` | 浏览器逻辑、音频、样式、MIDI 解析、键位映射和练习曲 |
| `scripts/score_import.py` | 乐谱识别、转换和曲库索引 |
| `tests/` | Python 和 Node.js 离线测试 |
| `docs/` | 导入指南、键盘布局和乐谱来源 |

## 开发测试

使用 Python 3.11 及以上版本和 Node.js 22 及以上版本，在项目根目录运行以下命令。测试使用标准库和合成音符，无需 Audiveris。

```sh
python3 -m unittest discover -s tests
node --test tests/score.test.js
```

## 发布前检查

**公开的曲库索引包含完整 MIDI 数据。** 即使 Git 忽略了 `.mid` 文件，访客仍可从 `library/index.js` 获取曲谱。请只发布可以分享的曲目。推送前检查 `git ls-files library` 和 `git status --short`。如只分享三首内置练习曲，可单独将 `index.html` 和 `src/` 复制到独立站点。

参阅[键盘布局和练习曲来源](docs/practice.zh-CN.md)。
