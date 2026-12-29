#!/bin/sh
# 家目录用到八成才提醒，平时不说话
used=$(du -sk "$HOME" 2>/dev/null | cut -f1)
limit=$((1024 * 1024))

if [ "${used:-0}" -gt $((limit * 8 / 10)) ]; then
    echo "家目录用了 $((used * 100 / limit))%"
fi
