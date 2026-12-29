#!/bin/sh
# 今天吃什么。用法：./chi.sh [地点]

list=canteen.txt
[ -n "$1" ] && { grep "^$1" "$list" > /tmp/chi.$$; list=/tmp/chi.$$; }

if [ ! -s "$list" ]; then
    echo "没有叫“$1”的地方" >&2
    exit 1
fi

grep -v '^#' "$list" | shuf -n 1
