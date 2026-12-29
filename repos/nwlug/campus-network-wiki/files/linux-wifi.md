# 不用图形界面连 WiFi

1. 装 `wpasupplicant`。
2. 把下面的内容写进 `/etc/wpa_supplicant/wpa_supplicant.conf`。
3. `wpa_supplicant -B -i wlan0 -c /etc/wpa_supplicant/wpa_supplicant.conf`
4. `dhclient wlan0`
5. 能上网了。不能的话从第 1 步开始看你漏了哪一步。

```
network={
    ssid="NWST-WLAN"
    key_mgmt=WPA-EAP
    eap=PEAP
    identity="你的学号"
    password="统一认证的密码"
    phase2="auth=MSCHAPV2"
}
```

密码是明文写在这个文件里的，所以：

```
chmod 600 /etc/wpa_supplicant/wpa_supplicant.conf
```
