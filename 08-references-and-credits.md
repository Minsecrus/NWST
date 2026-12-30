# 08 · 参考文献、延伸阅读与致谢（References & Acknowledgements）

> **展示位置约定**：本页内容仅呈现于**通关后解锁的《`CS1000A.00` 课后复盘与延伸阅读》**以及网站页脚低调的 `[关于与致谢]` 弹窗中，游戏进程内不出现任何真实高校外链，以免打破 `nwst.edu.cn` 的架空沉浸感。
>
> **合规与非隶属声明**：本项目（“南梧科学技术大学 / `CS1000A.00`”）为独立架空互动解谜作品，纯属虚构。以下链接与文献均为现实世界中的公开开源学习资料、经典学术著作及高校开源文化灵感致敬，本项目与所涉真实高校、机构及学生组织无任何官方隶属、授权或背书关系。

---

## 一、高校开源社区与实用技术入门（灵感致敬 & 延伸学习）

玩家在解谜中亲手接触过的 Linux 命令行、Git 审计、镜像站校验与校园 CTF 思维，均可直达以下优质开源社区继续深入：

1. **USTCLUG《Linux 101》在线讲义**
   - 在线阅读：https://101.lug.ustc.edu.cn
   - 开源文档仓库：https://github.com/ustclug/Linux101-docs
   - *对应设定*：开物开源协会（`NWLUG`）《Linux 101 新生生存手册》与 `shell.lug.nwst.edu.cn` Freeshell 沙盒实操。
2. **USTCLUG（中国科学技术大学 Linux 用户协会）**
   - 官方网站：https://lug.ustc.edu.cn
   - *对应设定*：致敬高校开源技术社团扁平民主的 CxO 管理架构、历届负责人公开存档（`history/staff`）、以及维护组传帮带与“运维黑板报（Servers Log）”文化。
3. **中国科学技术大学开源软件镜像站**
   - 镜像站主页：https://mirrors.ustc.edu.cn
   - *对应设定*：`mirrors.lug.nwst.edu.cn` 镜像站彩蛋与 SHA-256 文件完整性校验常识。
4. **USTC Hackergame（信息安全大赛）与历届开源题解**
   - 比赛平台：https://hack.lug.ustc.edu.cn
   - 历届官方及选手题解归档：https://github.com/USTC-Hackergame
   - *对应设定*：面向对校园硬核解谜、OSINT、逆向与信息安全意犹未尽的玩家，作为从本作走向真实趣味赛场的下一站。

---

## 二、课程与经典学术参考文献（按大学实验报告格式编排）

### 1. 控制论原典（对应东图 `O231` 书架与 `Project-04` 思想内核）
- **[1]** W. Ross Ashby, *An Introduction to Cybernetics*, Chapman & Hall, London, 1956（中译本：艾什比 著，张理京 译，《控制论导论》，科学出版社，1965）.
  - *对应设定*：本作馆藏索书号 **`O231 / A84 / 1965`** 的直接学术原型，系统探讨信息、反馈、调节与必要多样性定律（Law of Requisite Variety），其 1965 年版老书质感也与书后纸质借书期限卡及 2021 年转入地下密集书库的设定完全吻合。
- **[2]** Norbert Wiener, *Cybernetics: or Control and Communication in the Animal and the Machine*, MIT Press, 1948.
  - *对应设定*：控制论奠基作，探讨反馈回路、信息熵以及人机系统中的控制边界。

### 2. 计算机系统基础（对应 `CS1002A` 与 `CS1000A.00` 的概念互文）
- **[3]** Yale N. Patt & Sanjay J. Patel, *Introduction to Computing Systems: From Bits & Gates to C and Beyond* (ICS).
  - *对应设定*：本作 `CS1002A`（计算系统概论 A）所代表的“自底向上”系统观教材，也是排在它之前的第零课 `CS1000A.00`（看穿校园底层基础设施）的灵感互文。

### 3. 高性能计算与作业调度（对应“一〇八”算力平台与 Slurm 谜题）
- **[4]** SchedMD, *Slurm Workload Manager Documentation* (`sinfo`, `squeue`, `scontrol`): https://slurm.schedmd.com/documentation.html
  - *对应设定*：本作 `next.108.nwst.edu.cn` 公共队列排查与 `scontrol show job 184209` 运维审计命令。
- **[5]** 历史与教育致敬：本作“一〇八”算力平台（立意为 `107++`；校史设定源于 107 机研制成功后、1960 年底成立的“一〇八计算教研组”），旨在致敬由夏培肃先生等老一辈科学家主持研制的我国第一台自主设计通用电子计算机 **“107 机”**，以及当代高校建设本科生普惠算力平台（如基于 SCOW 与 Slurm 的教学科研算力环境）的实践精神。

### 4. 工程标准与信息规范（对应解谜工具箱与彩蛋）
- **[6]** 《中国图书馆分类法（第五版）》类目简表（`O` 数理科学与化学、`O231` 控制论、`TP3` 计算技术、计算机技术）。
- **[7]** NIST FIPS PUB 180-4, *Secure Hash Standard (SHS)*（SHA-256 哈希完整性校验原理）。
- **[8]** IETF RFC 2324 (*Hyper Text Coffee Pot Control Protocol*, `HTTP 418 I'm a teapot`；RFC 9110 *HTTP Semantics* §15.5.19 将 418 保留为 *Unused*) & RFC 7725 (*An HTTP Status Code to Report Legal Obstacles*, `HTTP 451 Unavailable For Legal Reasons`).
- **[9]** 三模冗余表决（Triple Modular Redundancy, TMR）与拜占庭将军问题（Lamport, Shostak, Pease, *The Byzantine Generals Problem*, 1982，$N \ge 3f+1$ 容错下界：对应本作第 2 幕《实验 0》中 4 节点含 1 个干扰节点恰处下界，无认证单轮简单多数因 `2:2` 死锁失效；引入带学号水印的网页原图构成签名凭证模型剔除无凭证节点后，即可对 3 份真实观测执行 TMR 2/3 多数表决）。

---

## 三、特别致谢

- 致敬所有在校园里默默维护开源镜像站、编写新生避坑指南、整理历年公开课程资料与出题举办趣味信息安全赛的高校学生技术社团志愿者；
- 致敬那些不满足于“清一下浏览器缓存”、依然保持好奇心并愿意亲手核实原始数据的每一位大一新生。
