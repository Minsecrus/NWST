# apt、pip、npm 太慢

多半是在连国外的服务器。换成[镜像站](mirrors.lug.nwst.edu.cn)，校园网内能跑满你的网卡，而且不算外网流量。

最常用的一条：

```
pip config set global.index-url https://mirrors.lug.nwst.edu.cn/pypi/web/simple
```

其他的在镜像站点对应的目录名，每个都写了怎么配。

换完提示找不到某个包的最新版，可能是刚发布还没同步过来，等几个小时，或者临时指回官方源：

```
pip install -i https://pypi.org/simple 包名
```

换源之前先看一眼原来的配置长什么样，备份一份。这句话适用于所有配置文件。
