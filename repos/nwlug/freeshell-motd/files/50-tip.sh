#!/bin/sh
# 放在 /etc/update-motd.d/ 下，每次登录随机说一句
shuf -n 1 /usr/share/freeshell-motd/tips.txt
