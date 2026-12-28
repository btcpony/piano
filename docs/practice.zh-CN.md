# 练习与键盘布局

[English](practice.md) · **简体中文** · [首页](../README.zh-CN.md)

| 键盘行 | 左手 | 右手 |
| --- | --- | --- |
| 数字行 | 1 2 3 4 5 | 6 7 8 9 0 |
| 上排 | Q W E R T | Y U I O P |
| 基准行 | A S D F G | H J K L ; |
| 下排 | Z X C V B | N M , . / |

**等我弹**分别记录两只手的进度。提前弹对的音立即计入，整体进度停在最早尚未弹完的一组音符上。按住 Shift 可弹奏另一层音高。**自由弹**使用固定键位。

播放器优先使用导入脚本写入的左右手标记。对没有标记的多轨 MIDI，平均音高最低的音轨分给左手，其余分给右手。单轨 MIDI 以中央 C 为界。练习前请检查分配结果。

## 内置练习曲

播放器在本机合成声音。`src/exercises.js` 中的练习片段取自以下公版乐谱。

- 贝多芬[《第九交响曲》](https://imslp.org/wiki/Symphony_No.9,_Op.125_(Beethoven,_Ludwig_van))，Schott，1826 年。终乐章《欢乐颂》主题，C 调简编。
- 贝多芬[《致爱丽丝》](https://imslp.org/wiki/Fur_elise)，Nohl，1867 年。开头简编。
- 巴赫[《平均律钢琴曲集》第一卷](https://imslp.org/wiki/Bach_gesellschaft)，Kroll，1866 年。C 大调前奏曲 BWV 846 的前四小节。
