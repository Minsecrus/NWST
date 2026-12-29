#!/usr/bin/env python3
"""把课表变成日历文件，手机和电脑的日历都能导入。

用法：python3 kebiao.py kebiao.csv > kebiao.ics

kebiao.csv 一行一门课：
    课程,教室,星期,节次,周次
    数学分析 A1,2101,1,1-2,1-18
    力学实验,二教,4,6-7,3-15单
"""
import csv
import re
import sys
from datetime import date, datetime, timedelta

# 第一周的周一，每学期改这里
START = date(2024, 9, 2)

# 每节课的起止时间
TIMES = {
    1: ("0750", "0835"), 2: ("0840", "0925"),
    3: ("0945", "1030"), 4: ("1035", "1120"), 5: ("1125", "1210"),
    6: ("1400", "1445"), 7: ("1450", "1535"),
    8: ("1555", "1640"), 9: ("1645", "1730"), 10: ("1735", "1820"),
    11: ("1930", "2015"), 12: ("2020", "2105"),
}


def weeks(text):
    """1-18、3-15单、1,3,8 都认"""
    out = []
    for part in text.split(","):
        m = re.fullmatch(r"(\d+)(?:-(\d+))?([单双]?)", part.strip())
        if not m:
            sys.exit(f"看不懂的周次：{part}")
        first, last = int(m[1]), int(m[2] or m[1])
        for w in range(first, last + 1):
            if m[3] == "单" and w % 2 == 0 or m[3] == "双" and w % 2 == 1:
                continue
            out.append(w)
    return out


def main(path):
    print("BEGIN:VCALENDAR")
    print("VERSION:2.0")
    print("PRODID:-//zhangke7//kebiao-ics//CN")
    for name, room, day, period, when in csv.reader(open(path, encoding="utf-8")):
        first, last = (int(x) for x in period.split("-"))
        for w in weeks(when):
            d = START + timedelta(weeks=w - 1, days=int(day) - 1)
            print("BEGIN:VEVENT")
            print(f"UID:{name}-{d:%Y%m%d}-{first}@kebiao-ics")
            print(f"SUMMARY:{name}")
            print(f"LOCATION:{room}")
            print(f"DTSTART;TZID=Asia/Shanghai:{d:%Y%m%d}T{TIMES[first][0]}00")
            print(f"DTEND;TZID=Asia/Shanghai:{d:%Y%m%d}T{TIMES[last][1]}00")
            print("END:VEVENT")
    print("END:VCALENDAR")


if __name__ == "__main__":
    main(sys.argv[1])
