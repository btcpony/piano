#!/usr/bin/env python3
"""Printed piano score → MusicXML → two-track MIDI + local piano library."""

import argparse
import base64
import datetime
import hashlib
import json
import os
import re
import shutil
import struct
import subprocess
import sys
import zipfile
from fractions import Fraction
from pathlib import Path
from xml.etree import ElementTree as ET

HERE = Path(__file__).resolve().parents[1]
PPQ = 480


def read_score(path, initial_meter=(4, 4)):
    if zipfile.is_zipfile(path):
        with zipfile.ZipFile(path) as z:
            container = ET.fromstring(z.read("META-INF/container.xml"))
            name = container.find(".//{*}rootfile").attrib["full-path"]
            if z.getinfo(name).file_size > 50_000_000:
                raise ValueError("谱面数据过大")
            root = ET.fromstring(z.read(name))
    else:
        root = ET.parse(path).getroot()
    for el in root.iter():
        el.tag = el.tag.split("}")[-1]
    parts = root.findall("part")
    if not parts:
        raise ValueError("没有识别出可读取的声部")
    notes = []
    issues = []
    meters = {}
    bars = []
    tempo = None
    if len(parts) > 1:
        # A solo line above a piano grand staff is an instrument, not a hand.
        names = {
            item.get("id"): item.findtext("part-name", "").strip().casefold()
            for item in root.findall("part-list/score-part")
        }
        paired = [
            part
            for part in parts
            if part.find(".//staves[.='2']") is not None
            or part.find(".//note/staff[.='2']") is not None
        ]
        piano = [
            part
            for part in paired
            if re.search(
                r"\bpiano\b|\bpno\b|钢琴|鋼琴|klavier", names.get(part.get("id"), "")
            )
        ]
        if len(piano) == 1 or len(paired) == 1:
            chosen = (piano or paired)[0]
            issues.append("检测到额外声部，已按双谱表分配左右手，未合入其他乐器。")
            parts = [chosen]
    if len(parts) > 2:
        issues.append("有多个乐器声部，仅处理前两个声部，请核对。")
    for pi, part in enumerate(parts[:2]):
        div = 1
        meter = initial_meter
        start = 0
        ties = {}
        for ix, m in enumerate(part.findall("measure")):
            number = ix + 1
            pos = 0
            last = 0
            extent = 0
            if pi and ix < len(bars):
                start = bars[ix]
            if not pi:
                bars.append(start)
            for a in m:
                if a.tag == "attributes":
                    div = int(a.findtext("divisions", str(div)))
                    time = a.find("time")
                    if time is not None and time.findtext("beats"):
                        meter = (
                            sum(map(int, time.findtext("beats").split("+"))),
                            int(time.findtext("beat-type")),
                        )
                if a.tag == "direction":
                    sound = a.find("sound")
                    if sound is not None and sound.get("tempo") and tempo is None:
                        tempo = float(sound.get("tempo"))
                if a.tag not in ("backup", "forward", "note"):
                    continue
                duration = round(Fraction(a.findtext("duration", "0")) * PPQ / div)
                if a.tag == "backup":
                    pos = max(0, pos - duration)
                    continue
                if a.tag == "forward":
                    pos += duration
                    extent = max(extent, pos)
                    continue
                if a.find("grace") is not None:
                    continue
                if a.find("chord") is None:
                    last = pos
                    pos += duration
                extent = max(extent, last + duration)
                pitch = a.find("pitch")
                if pitch is None or duration < 1:
                    continue
                hand = int(a.findtext("staff", "1")) if len(parts) == 1 else pi + 1
                if hand not in (1, 2):
                    continue
                p = (
                    12 * (int(pitch.findtext("octave")) + 1)
                    + dict(C=0, D=2, E=4, F=5, G=7, A=9, B=11)[pitch.findtext("step")]
                    + round(float(pitch.findtext("alter", "0")))
                )
                key = hand, p, a.findtext("voice", "1")
                tieset = {
                    t.get("type")
                    for t in a.findall("tie") + a.findall("notations/tied")
                }
                if "stop" in tieset and key in ties:
                    n = ties.pop(key)
                    n["duration"] = start + last + duration - n["tick"]
                else:
                    n = dict(
                        bar=number,
                        hand=hand,
                        tick=start + last,
                        duration=duration,
                        pitch=p,
                    )
                    notes.append(n)
                if "start" in tieset:
                    ties[key] = n
            if not pi and meters.get(start) != meter:
                meters[start] = meter
            nominal = round(meter[0] * 4 * PPQ / meter[1])
            if abs(extent - nominal) > 2:
                issues.append(
                    f"第 {number} 小节时值 {extent}/{nominal}，请检查漏音、休止或弱起。"
                )
            start += (
                extent
                if m.get("implicit") == "yes" and extent
                else max(nominal, extent)
            )
    if not notes:
        raise ValueError("没有识别出音符，请用清晰、正向的印刷五线谱")
    if len({n["hand"] for n in notes}) < 2:
        issues.append("仅检测到一个谱表，请检查左右手分配。")
    return dict(
        notes=sorted(notes, key=lambda n: n["tick"]),
        bars=bars,
        meters=meters,
        length=start,
        tempo=tempo,
        issues=issues,
    )


def vl(n):
    b = [n & 127]
    n >>= 7
    while n:
        b.insert(0, 128 | (n & 127))
        n >>= 7
    return bytes(b)


def midi(score, bpm, markers=True):
    def track(seq):
        out = bytearray()
        last = 0
        for t, b in sorted(seq):
            out += vl(t - last) + b
            last = t
        out += vl(max(0, score["length"] - last)) + b"\xff\x2f\x00"
        return b"MTrk" + struct.pack(">I", len(out)) + out

    meta = [(0, b"\xff\x51\x03" + round(60000000 / bpm).to_bytes(3, "big"))]
    prev = None
    for t, (beats, unit) in sorted((int(k), v) for k, v in score["meters"].items()):
        if prev != (beats, unit):
            meta.append(
                (t, b"\xff\x58\x04" + bytes([beats, unit.bit_length() - 1, 24, 8]))
            )
        prev = beats, unit
    meta.append((0, b"\xff\x03\x0bPianoHands1"))
    if markers:
        for tick in score["bars"]:
            meta.append((tick, b"\xff\x06\x08PianoBar"))
    hands = [[], []]
    for n in score["notes"]:
        h = n["hand"] - 1
        p = n["pitch"]
        t = n["tick"]
        hands[h].extend(
            [
                (t, bytes([144 + h, p, 88 if not h else 62])),
                (t + n["duration"], bytes([128 + h, p, 0])),
            ]
        )
    return (
        b"MThd"
        + struct.pack(">IHHH", 6, 1, 3, PPQ)
        + track(meta)
        + track(hands[0])
        + track(hands[1])
    )


def engine():
    names = [
        os.getenv("AUDIVERIS"),
        HERE / "tools/Audiveris.app/Contents/MacOS/Audiveris",
        Path("/Applications/Audiveris.app/Contents/MacOS/Audiveris"),
        shutil.which("audiveris"),
    ]
    for name in names:
        if name and os.access(name, os.X_OK):
            return str(name)
    raise ValueError(
        "缺少 Audiveris。请安装官方应用，或设置 AUDIVERIS 为命令行程序的路径。"
    )


def prepare(src, dst, scale):
    from PIL import Image, ImageOps

    with Image.open(src) as im:
        im = ImageOps.exif_transpose(im)
        if im.width * im.height > 45000000:
            raise ValueError("图片尺寸过大，请缩小后重试")
        alpha = im.convert("RGBA")
        page = Image.new("RGB", im.size, "white")
        page.paste(alpha, mask=alpha.getchannel("A"))
        page = ImageOps.autocontrast(page.convert("L"))
        factor = scale or max(1, min(4, round(2500 / page.width)))
        if page.width * page.height * factor**2 > 50000000:
            raise ValueError("放大后图片过大，请调低 --scale")
        if factor != 1:
            page = page.resize(
                (round(page.width * factor), round(page.height * factor)),
                Image.Resampling.LANCZOS,
            )
        page.save(dst, dpi=(300, 300))


def recognize(src, out, scale):
    if src.suffix.lower() in [".mxl", ".musicxml", ".xml"]:
        return src
    exe = engine()
    if src.suffix.lower() != ".pdf":
        prepare(src, out / "scan.png", scale)
        src = out / "scan.png"
    with (out / "recognition.log").open("wb") as log:
        job = subprocess.run(
            [exe, "-batch", "-export", "-output", str(out), "--", str(src)],
            stdout=log,
            stderr=subprocess.STDOUT,
            timeout=480,
        )
    files = list(out.rglob("*.mxl")) + list(out.rglob("*.musicxml"))
    if job.returncode or len(files) != 1:
        raise ValueError(
            "识别未得到单份乐谱，请检查 recognition.log，或先裁掉无关内容再试。"
        )
    return files[0]


def apply_edits(score, edits):
    for change in edits.get("changes", []):
        first, last = change["bars"]
        selection = [
            n
            for n in score["notes"]
            if first <= n["bar"] <= last and n["hand"] == change["hand"]
        ]
        old = [n["pitch"] for n in selection]
        if old != change["before"]:
            score["issues"].append(
                f"第 {first}–{last} 小节与校对记录不一致，已跳过该修正。"
            )
            continue
        new = change.get("after") or [x + change["transpose"] for x in old]
        if len(new) != len(old):
            raise ValueError("修正音符个数不一致")
        for n, p in zip(selection, new):
            n["pitch"] = p
        score["issues"].append(
            f"已应用人工校对：第 {first}–{last} 小节，{change['reason']}。"
        )
    for bar, meter in edits.get("meters", {}).items():
        idx = int(bar) - 1
        if idx + 1 < len(score["bars"]) and score["bars"][idx + 1] - score["bars"][
            idx
        ] == round(PPQ * 4 * meter[0] / meter[1]):
            score["meters"][score["bars"][idx]] = meter
            score["issues"] = [
                x
                for x in score["issues"]
                if not x.startswith("第 " + bar + " 小节时值")
            ]
            score["issues"].append(f"已校对第 {bar} 小节为 {meter[0]}/{meter[1]} 拍。")


def save(score, out, title, bpm):
    data = midi(score, bpm)
    write_bars = False
    if LIB.is_dir():
        legacy = midi(score, bpm, False)
        if any(
            p.stat().st_size == len(legacy) and p.read_bytes() == legacy
            for p in matches()
        ):
            data = legacy
            write_bars = True
    (out / "score.mid").write_bytes(data)
    (out / "notes.json").write_text(json.dumps(score, ensure_ascii=False, indent=2))
    if write_bars:
        remember_bars(data, out)
    count = [sum(n["hand"] == h for n in score["notes"]) for h in (1, 2)]
    msg = f"{title}　{len(score['bars'])} 小节，右手 {count[0]} 音，左手 {count[1]} 音。速度 {bpm:g} BPM。"
    report = [msg, "请试听并核对谱号、升降号、连音和八度。"] + score["issues"]
    outside = sorted({n["bar"] for n in score["notes"] if not 36 <= n["pitch"] <= 96})
    if outside:
        report.append("超出 61 键的小节 " + str(outside))
    (out / "review.txt").write_text("\n".join(report))
    print(msg, flush=True)


LIB = HERE / "library"


def write_atomic(path, data):
    tmp = path.with_name("." + path.name + "." + str(os.getpid()) + ".tmp")
    tmp.write_bytes(data)
    os.replace(tmp, path)


def slugify(title):
    """Keep display titles independent from portable, ASCII-only file names."""
    slug = re.sub(r"[^a-z0-9]+", "-", title.lower()).strip("-")[:60].rstrip("-")
    if not slug or not slug[0].isalpha():
        slug = "score-" + hashlib.sha256(title.encode()).hexdigest()[:10]
    if re.fullmatch(r"con|prn|aux|nul|com[0-9]|lpt[0-9]", slug):
        slug = "score-" + slug
    return slug


def add_midi(title, data):
    LIB.mkdir(exist_ok=True)
    if not data.startswith(b"MThd") or len(data) > 8000000:
        raise ValueError("无效 MIDI 或文件超过 8 MB")
    name = slugify(title)
    dest = LIB / (name + ".mid")
    for prior in matches():
        if prior.stat().st_size == len(data) and prior.read_bytes() == data:
            return prior
    number = 1
    while dest.exists():
        if dest.read_bytes() == data:
            return dest
        number += 1
        dest = LIB / f"{name}-{number}.mid"
    titles = LIB / "titles.json"
    display = json.loads(titles.read_text(encoding="utf-8")) if titles.exists() else {}
    display[dest.name] = title
    write_atomic(titles, json.dumps(display, ensure_ascii=False, indent=2).encode())
    write_atomic(dest, data)
    return dest


def matches():
    return sorted(
        (
            p
            for p in LIB.iterdir()
            if p.is_file()
            and p.suffix.lower() in (".mid", ".midi")
            and not p.name.startswith(".")
        ),
        key=lambda p: (-p.stat().st_mtime_ns, p.name),
    )


def remember_bars(data, folder):
    path = folder / "notes.json"
    if not path.is_file():
        return
    try:
        bars = json.loads(path.read_text())["bars"]
        if not bars or not all(type(t) == int and t >= 0 for t in bars):
            return
    except (ValueError, KeyError, TypeError):
        return
    cache = LIB / "bars.json"
    known = json.loads(cache.read_text()) if cache.exists() else {}
    known[hashlib.sha256(data).hexdigest()] = bars
    write_atomic(cache, json.dumps(known).encode())


def make_index():
    LIB.mkdir(exist_ok=True)
    cache = LIB / "bars.json"
    known = json.loads(cache.read_text()) if cache.exists() else {}
    titles = LIB / "titles.json"
    display = json.loads(titles.read_text(encoding="utf-8")) if titles.exists() else {}
    entries = []
    seen = set()
    for p in matches():
        if p.stat().st_size > 8000000:
            continue
        data = p.read_bytes()
        if not data.startswith(b"MThd"):
            continue
        ident = hashlib.sha256(data).hexdigest()
        if ident in seen:
            continue
        seen.add(ident)
        entries.append(
            dict(
                id=ident,
                title=display.get(p.name, p.stem),
                file=p.name,
                bars=known.get(ident),
                midi=base64.b64encode(data).decode("ascii"),
            )
        )
    payload = json.dumps(entries, ensure_ascii=True, separators=(",", ":"))
    rev = hashlib.sha256(payload.encode()).hexdigest()
    write_atomic(
        LIB / "index.js",
        ('window.pianoIndex={version:"' + rev + '",songs:' + payload + "};\n").encode(),
    )
    write_atomic(LIB / "version.js", ('window.pianoVersion="' + rev + '";\n').encode())
    print(f"曲库已更新，共 {len(entries)} 首 MIDI。", flush=True)


def migrate():
    old = HERE / "results"
    for p in sorted(old.glob("*/**/score.mid"), key=lambda x: x.stat().st_mtime_ns):
        if (p.parent / ".no-library").exists():
            continue
        report = p.parent / "review.txt"
        name = (
            report.read_text().split("　")[0].splitlines()[0]
            if report.is_file()
            else re.sub(r"-\d{8}-\d{6}-\d{6}$", "", p.parent.name)
        )
        data = p.read_bytes()
        add_midi(name, data)
        if b"PianoBar" not in data:
            remember_bars(data, p.parent)
    make_index()


def publish(out, title, open_page):
    data = (out / "score.mid").read_bytes()
    path = add_midi(title, data)
    make_index()
    print("曲谱已保存：", path, flush=True)
    if open_page:
        url = (
            (HERE / "index.html").as_uri() + "#song=" + hashlib.sha256(data).hexdigest()
        )
        subprocess.run(["open", url], check=True)


def order_key(src):
    return [
        (1, int(x)) if x.isdigit() else (0, x.casefold())
        for x in re.split(r"(\d+)", src.name)
    ]


def join_pages(pages, names):
    combined = dict(
        notes=[], bars=[], meters={}, length=0, tempo=None, issues=[], pages=[]
    )
    for idx, (page, name) in enumerate(zip(pages, names), 1):
        tick = combined["length"]
        offset = len(combined["bars"])
        if not page["notes"] or not page["bars"]:
            raise ValueError(f"第 {idx} 页没有音符或小节")
        combined["pages"].append(
            dict(file=name, start=offset + 1, end=offset + len(page["bars"]), tick=tick)
        )
        combined["bars"].extend(tick + t for t in page["bars"])
        combined["meters"].update({tick + int(t): m for t, m in page["meters"].items()})
        for n in page["notes"]:
            combined["notes"].append(
                dict(n, bar=n["bar"] + offset, tick=n["tick"] + tick)
            )
        combined["length"] += max(
            page["length"], max(n["tick"] + n["duration"] for n in page["notes"])
        )
        combined["issues"].extend(f"第 {idx} 页 ｜ {x}" for x in page["issues"])
        if page["tempo"] and combined["tempo"] and page["tempo"] != combined["tempo"]:
            combined["issues"].append(f"第 {idx} 页速度变化，整曲沿用首个速度。")
        combined["tempo"] = combined["tempo"] or page["tempo"]
    return combined


def read_page(src, out, args, meter):
    if not src.is_file():
        raise ValueError("找不到文件")
    title = src.stem
    if src.suffix.lower() == ".json":
        score = json.loads(src.read_text())
        score["meters"] = {int(k): v for k, v in score["meters"].items()}
    else:
        xml = recognize(src, out, args.scale)
        score = read_score(xml, meter)
        if not args.raw:
            edits = args.edits or src.with_suffix(".edits.json")
            if not edits.exists() and not args.edits:
                edits = (
                    HERE
                    / "corrections"
                    / (hashlib.sha256(src.read_bytes()).hexdigest() + ".json")
                )
            if edits.exists() or args.edits:
                changes = json.loads(edits.read_text())
                (out / "raw-notes.json").write_text(
                    json.dumps(score, ensure_ascii=False, indent=2)
                )
                apply_edits(score, changes)
                title = changes.get("title", title)
                print("已读取人工校对记录", edits.name, flush=True)
    return score, title


def convert(sources, args):
    title = args.title or (
        re.sub(r"[\s._-]*\d+$", "", sources[0].stem).strip() or "整首练习"
        if len(sources) > 1
        else sources[0].stem
    )
    slug = slugify(title)
    out = args.out.resolve() / (
        slug + "-" + datetime.datetime.now().strftime("%Y%m%d-%H%M%S-%f")
    )
    out.mkdir(parents=True)
    print("输出目录", out, flush=True)
    names = [src.name for src in sources]
    (out / "order.txt").write_text(
        "\n".join(f"{i}. {n}" for i, n in enumerate(names, 1))
    )
    pages = []
    meter = (4, 4)
    for idx, src in enumerate(sources, 1):
        print(f"[{idx}/{len(sources)}] 识别 {src.name}", flush=True)
        folder = out if len(sources) == 1 else out / "pages" / f"{idx:03d}"
        folder.mkdir(parents=True, exist_ok=True)
        try:
            page, label = read_page(src, folder, args, meter)
            if len(sources) == 1:
                title = args.title or label
            else:
                (folder / "notes.json").write_text(
                    json.dumps(page, ensure_ascii=False, indent=2)
                )
            if page["meters"]:
                meter = page["meters"][max(page["meters"])]
            pages.append(page)
        except Exception as exc:
            msg = f"第 {idx} 页 {src.name} 失败，未生成不完整的曲谱。{exc}"
            (out / "error.txt").write_text(msg)
            raise ValueError(msg) from exc
    score = join_pages(pages, names) if len(pages) > 1 else pages[0]
    if len(pages) > 1 and not args.raw:
        digest = hashlib.sha256(
            b"".join(hashlib.sha256(x.read_bytes()).digest() for x in sources)
        ).hexdigest()
        review = HERE / "corrections" / (digest + ".book.json")
        if review.is_file():
            print("已匹配整曲人工校对稿，另存原始识别结果。")
            (out / "raw-notes.json").write_text(json.dumps(score, ensure_ascii=False))
            book = json.loads(review.read_text())
            score = book["score"]
            title = args.title or book["title"]
    if score.get("pages"):
        (out / "order.txt").write_text(
            "\n".join(
                f"{j}. {a['file']}　→　第 {a['start']}–{a['end']} 小节"
                for j, a in enumerate(score["pages"], 1)
            )
        )
    save(score, out, title, args.bpm or score["tempo"] or 72)
    publish(out, title, args.open)
    return out


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("images", type=Path, nargs="*")
    cli.add_argument("--out", type=Path, default=HERE / "results")
    cli.add_argument("--bpm", type=int, choices=range(20, 301), metavar="20-300")
    cli.add_argument("--scale", type=float, help="图片放大倍数，默认自动")
    cli.add_argument("--edits", type=Path, help="可选人工校对文件")
    cli.add_argument("--raw", action="store_true", help="跳过已有的人工校对记录")
    cli.add_argument("--open", action="store_true")
    cli.add_argument("--title", help="曲名")
    cli.add_argument("--separate", action="store_true", help="各文件独立成曲")
    cli.add_argument("--keep-order", action="store_true", help="按照输入顺序合并")
    cli.add_argument("--confirm", action="store_true", help="在终端确认顺序和曲名")
    cli.add_argument("--reindex", action="store_true", help="重新扫描曲库中的 MIDI")
    cli.add_argument("--migrate", action="store_true", help="收录以前识别结果中的 MIDI")
    args = cli.parse_args()
    if args.migrate:
        migrate()
        return 0
    if args.reindex:
        make_index()
        return 0
    if not args.images:
        cli.error("请提供谱图或使用 --reindex")
    if args.scale is not None and not 0.5 <= args.scale <= 5:
        cli.error("放大倍数应在 0.5 至 5 之间")
    sources = [src.expanduser().resolve() for src in args.images]
    if len(set(sources)) != len(sources):
        cli.error("选择了重复文件，请检查页序")
    if len(sources) > 1 and args.edits:
        cli.error("多页请使用每页对应的 .edits.json")
    if not args.keep_order:
        sources.sort(key=lambda p: (order_key(p), order_key(p.parent)))
    if args.confirm and len(sources) > 1 and not args.separate:
        print("以下图片将拼成一首曲子：")
        for i, p in enumerate(sources, 1):
            print(f"  {i}. {p.name}")
        while True:
            order = input(
                "直接按回车确认顺序，或输入新的顺序（例如 2 1 3），输入 q 取消："
            ).strip()
            if not order:
                break
            if order.lower() == "q":
                return 0
            try:
                numbers = list(map(int, re.split(r"[，,\s]+", order)))
                if sorted(numbers) == list(range(1, len(sources) + 1)):
                    sources = [sources[n - 1] for n in numbers]
                    break
            except ValueError:
                pass
            print("请完整输入每一页的序号，每个序号只出现一次。")
        args.title = input("输入曲名，直接按回车使用文件名：").strip() or args.title
    failed = False
    for batch in [[x] for x in sources] if args.separate else [sources]:
        try:
            convert(batch, args)
        except Exception as exc:
            print(f"转换失败：{exc}", file=sys.stderr)
            failed = True
    return int(failed)


if __name__ == "__main__":
    sys.exit(main())
