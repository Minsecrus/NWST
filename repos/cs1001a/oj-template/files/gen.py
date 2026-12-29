#!/usr/bin/env python3
"""随机造数据，拿一份慢但是肯定对的程序和你的程序对拍。

用法：./gen.py ./slow ./main
找到不一样的就停下来，把那组输入存进 data/bug.in。
"""
import random
import subprocess
import sys


def make():
    # 按题目改这里。先造小的，小的才看得出来哪里错
    n = random.randint(1, 6)
    return f"{n}\n" + " ".join(str(random.randint(-9, 9)) for _ in range(n)) + "\n"


def run(prog, text):
    return subprocess.run([prog], input=text, capture_output=True, text=True, timeout=2).stdout.split()


slow, fast = sys.argv[1:3]
for i in range(1000):
    text = make()
    a, b = run(slow, text), run(fast, text)
    if a != b:
        open("data/bug.in", "w").write(text)
        print(f"第 {i + 1} 组不一样")
        print(text, "应为", " ".join(a), "\n 得到", " ".join(b))
        break
else:
    print("一千组都一样")
