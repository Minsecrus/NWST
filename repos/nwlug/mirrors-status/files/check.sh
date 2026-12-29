#!/bin/sh
# 每个源同步完会 touch 一下 .lastsync，这里看它有多旧

ROOT=/srv/mirror

while read name hours; do
    case $name in
        ''|'#'*) continue ;;
    esac
    f=$ROOT/$name/.lastsync
    if [ ! -e $f ]; then
        echo "$name 从来没有同步成功过"
        continue
    fi
    age=$(( ($(date +%s) - $(stat -c %Y $f)) / 3600 ))
    if [ $age -gt $hours ]; then
        echo "$name 已经 $age 小时没更新了"
    fi
done < mirrors.conf
