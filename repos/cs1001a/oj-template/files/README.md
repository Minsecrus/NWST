# 程序设计 OJ 模板

交作业之前先在自己电脑上跑对，再往 OJ 上交。这里有一份能直接用的模板，和一个替你比对输出的脚本。

```
gcc -O2 -Wall -o main main.c -lm
./run.sh
```

`run.sh` 会把 `data/` 里的每个 `.in` 喂给你的程序，和对应的 `.out` 比较。题目给的样例自己存成 `1.in`、`1.out` 放进去。

## 返回结果是什么意思

| 结果 | 意思 | 先看哪里 |
| :--- | :--- | :--- |
| Accepted | 对了 | 去做下一题 |
| Wrong Answer | 答案不对 | 边界：0、负数、最大值 |
| Presentation Error | 答案对，格式不对 | 多了空格，少了换行 |
| Time Limit Exceeded | 太慢 | 循环是不是停不下来 |
| Runtime Error | 跑到一半崩了 | 数组越界，除以零，`scanf` 少了 `&` |
| Compile Error | 没编译过 | 从第一条错误看起，不要从最后一条 |
