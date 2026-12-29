#!/usr/bin/env python3
"""最小二乘拟合直线，顺便给出不确定度。只用标准库。

用法：python3 fit.py data.txt
data.txt 每行两个数：x y
"""
import math
import sys


def read(path):
    rows = [line.split() for line in open(path) if line.strip() and not line.startswith("#")]
    return [float(r[0]) for r in rows], [float(r[1]) for r in rows]


def fit(x, y):
    n = len(x)
    if n < 3:
        sys.exit("至少要三个点，两个点谁都能连成一条线")
    mx, my = sum(x) / n, sum(y) / n
    sxx = sum((a - mx) ** 2 for a in x)
    syy = sum((b - my) ** 2 for b in y)
    sxy = sum((a - mx) * (b - my) for a, b in zip(x, y))
    k = sxy / sxx
    b = my - k * mx
    r = sxy / math.sqrt(sxx * syy)
    s = math.sqrt(sum((q - k * p - b) ** 2 for p, q in zip(x, y)) / (n - 2))
    uk = s / math.sqrt(sxx)
    ub = s * math.sqrt(1 / n + mx * mx / sxx)
    return k, uk, b, ub, r


def tidy(v, u):
    """按不确定度修约：u 留一位，首位是 1 时留两位"""
    if u == 0:
        return str(v), "0"
    e = math.floor(math.log10(u))
    if u / 10**e < 2:
        e -= 1
    d = max(0, -e)
    return f"{round(v, -e):.{d}f}", f"{round(u, -e):.{d}f}"


if __name__ == "__main__":
    k, uk, b, ub, r = fit(*read(sys.argv[1]))
    print("k = {} ± {}".format(*tidy(k, uk)))
    print("b = {} ± {}".format(*tidy(b, ub)))
    print(f"r = {r:.5f}")
