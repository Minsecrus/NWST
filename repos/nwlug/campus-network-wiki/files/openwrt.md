# 宿舍路由器刷 OpenWrt

官方固件够用就别刷。想刷，先确认型号在支持列表里，再确认你能接受它变成砖。

## 改成 AP 模式！

宿舍里最合适的用法是 AP 模式：路由器只管发无线，地址由学校的 DHCP 来发。

编辑 `/etc/config/network`，把 `lan` 改成：

```
config interface 'lan'
	option type 'bridge'
	option ifname 'eth0.1 eth0.2'
	option proto 'dhcp'
```

然后**关掉自己的 DHCP**，这一步最重要！不关的话你会给整层楼发地址！

```
/etc/init.d/dnsmasq disable
/etc/init.d/firewall disable
reboot
```

重启以后它的地址是学校给的，找不到它的时候去看 MAC 地址。

## 救砖

大多数型号：断电，按住复位键，通电，数到五，松手。电脑设成 192.168.1.2，telnet 192.168.1.1。

我救回来过三次，没救回来一次！
