#!/usr/bin/env python3
"""检查各镜像源的同步情况。

标准输出为 JSON，供镜像站首页读取。
超过期限的源另外写到标准错误，由 cron 发信。
"""
import json
import shutil
import sys
import time
from pathlib import Path

ROOT = Path("/srv/mirror")
DISK_LIMIT = 0.95


def sources(conf):
    for line in Path(conf).read_text().splitlines():
        line = line.split("#")[0].split()
        if line:
            yield line[0], int(line[1])


def age_hours(path):
    try:
        return (time.time() - path.stat().st_mtime) / 3600
    except FileNotFoundError:
        return None


def check(name, limit):
    synced = age_hours(ROOT / name / ".lastsync")
    locked = age_hours(ROOT / name / ".lock")
    if synced is None:
        problem = "从来没有同步成功过"
    elif locked is not None and locked > limit:
        problem = f"锁文件 {locked:.0f} 小时没有释放"
    elif synced > limit:
        problem = f"{synced:.0f} 小时没有更新"
    else:
        problem = None
    return {"name": name, "age": synced and round(synced, 1), "problem": problem}


def main():
    result = [check(name, limit) for name, limit in sources("mirrors.conf")]
    json.dump(result, sys.stdout, ensure_ascii=False, indent=1)
    for r in result:
        if r["problem"]:
            print(r["name"], r["problem"], file=sys.stderr)
    disk = shutil.disk_usage(ROOT)
    if disk.used / disk.total > DISK_LIMIT:
        print(f"磁盘用了 {disk.used / disk.total:.0%}", file=sys.stderr)


if __name__ == "__main__":
    main()
