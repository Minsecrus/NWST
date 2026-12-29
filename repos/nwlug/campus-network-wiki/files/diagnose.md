# 网不通，一步一步查

从近往远。哪一步断了，问题就在哪一步，不用往下看。

## 1 自己

```
ip addr
```

有没有 10 开头的地址。没有就是没连上，或者 DHCP 没给。169.254 开头等于没有。

## 2 网关

```
ip route | grep default
ping -c 4 <上面那个地址>
```

网关不通，是线、墙上的口，或者楼里的交换机。

## 3 域名

```
cat /etc/resolv.conf
ping -c 4 <nameserver 后面那个地址>
nslookup lug.nwst.edu.cn
```

能 ping 通 DNS，解析不了，多半是 `/etc/resolv.conf` 被别的软件改过，填成了校外的 DNS。53 端口出不了校。

## 4 外面

```
traceroute -n mirrors.lug.nwst.edu.cn
```

出校的路上有几跳不回应是正常的，只要最后能到。连续三行星号而且到不了，才是断了。

## 报修的时候

把上面四步的结果贴上去。写“上不了网”，师傅会来问你这四件事，来回要两天。
