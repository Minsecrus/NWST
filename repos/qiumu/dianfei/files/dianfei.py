#!/usr/bin/env python3
# 宿舍电费快没了就给我发邮件
# crontab: 0 12,22 * * * python3 ~/dianfei/dianfei.py
import re
import smtplib
import sys
import urllib.request
from email.mime.text import MIMEText

import conf  # 抄一份 conf.example.py 改成 conf.py，里面有密码，不要提交

URL = "http://campus.nwst.edu.cn/dorm/power?building={}&room={}"


def balance(building, room):
    html = urllib.request.urlopen(URL.format(building, room), timeout=10).read().decode("gbk")
    m = re.search(r"剩余电量[^0-9]*([\d.]+)", html)
    return float(m[1])


def mail(text):
    msg = MIMEText(text)
    msg["Subject"] = text
    msg["From"] = msg["To"] = conf.USER
    s = smtplib.SMTP_SSL("smtp.mail.nwst.edu.cn", 465)
    s.login(conf.USER, conf.PASS)
    s.sendmail(conf.USER, conf.ROOMMATES, msg.as_string())


left = balance(conf.BUILDING, conf.ROOM)
print(left)
if left < conf.LIMIT:
    mail(f"还剩 {left} 度，谁去充一下")
