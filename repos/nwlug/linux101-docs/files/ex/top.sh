#!/bin/sh
# 谁来得最多。用法：./top.sh access.txt [前几名]

if [ ! -f "$1" ]; then
    echo "找不到 $1" >&2
    exit 1
fi

cut -d' ' -f1 "$1" | sort | uniq -c | sort -rn | head -n "${2:-5}"
