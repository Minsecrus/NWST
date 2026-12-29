#!/bin/sh
# 批 lab2。每份作业一个目录，里面有学生的 sim.c。用法：./grade.sh 作业目录
# 起一个 result.txt，谁过了几个点，没编译过的单独列出来

tests=$(cd "$(dirname "$0")" && pwd)/tests
: > result.txt

for dir in "$1"/*/; do
    id=$(basename "$dir")
    if ! gcc -O2 -o "$dir/sim" "$dir/sim.c" 2> "$dir/err.txt"; then
        echo "$id 没有编译过" >> result.txt
        continue
    fi
    ok=0
    for t in "$tests"/*.hex; do
        "$dir/sim" "$t" < /dev/null > "$dir/out.txt" 2>&1
        cmp -s "$dir/out.txt" "${t%.hex}.out" && ok=$((ok + 1))
    done
    echo "$id $ok" >> result.txt
done

sort result.txt
