# 镜像站状态检查

每小时看一遍每个源多久没更新了。太久就写信给维护组。

    0 * * * * mirror cd /srv/status && ./check.sh | mail -E -s '镜像站' root

`mirrors.conf` 一行一个源，后面是容忍的小时数。加新源的时候别忘了加进来，忘了就等于没人管。
