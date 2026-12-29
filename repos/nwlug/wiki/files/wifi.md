# 校园 WiFi 怎么连

认准 **NWST-WLAN**，教学楼、图书馆、食堂和宿舍公共区都有。账号是学号，密码是统一身份认证的密码。

- iPhone 和 Mac：弹出证书时看一眼颁发给谁，是 nwst.edu.cn 再点信任。
- Android：EAP 方法选 PEAP，阶段 2 选 MSCHAPV2，CA 证书选“使用系统证书”，域填 `nwst.edu.cn`。不要选“不验证”，选了以后随便谁架一个同名热点，你的手机都会把密码递过去。
- Windows：直接连，出证书提示时同上。
- Linux：NetworkManager 里照 Android 的填法。

```
nmcli con add type wifi con-name nwst ssid NWST-WLAN \
  wifi-sec.key-mgmt wpa-eap 802-1x.eap peap \
  802-1x.phase2-auth mschapv2 802-1x.identity 你的学号 \
  802-1x.system-ca-certs yes 802-1x.domain-suffix-match nwst.edu.cn
```

改过统一认证密码以后所有设备都会连不上，把旧的“忽略此网络”，重新连一次。这一条每年九月要回答两百遍。

开着“私有 WiFi 地址”会让每台手机隔一阵子就变成一台新设备，超过五台就连不上了。对 NWST-WLAN 把它关掉。
