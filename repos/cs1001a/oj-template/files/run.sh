#!/bin/bash
# 用 data/ 里的样例测 ./main

ok=0
all=0
for in in data/*.in; do
    out=${in%.in}.out
    all=$((all + 1))
    if diff <(./main < $in) $out > /tmp/diff; then
        ok=$((ok + 1))
    else
        echo "$in 不对（< 是你的，> 是答案）："
        head -n 10 /tmp/diff
    fi
done
echo "$ok / $all"
