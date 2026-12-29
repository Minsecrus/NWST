// 线段树，区间加，区间求和。下标从 1 开始
#include <cstdio>
typedef long long ll;
const int N = 100005;
ll s[N << 2], tag[N << 2];
int n, m;

void add(int p, int len, ll v) { s[p] += v * len; tag[p] += v; }
void down(int p, int l, int r) {
    if (!tag[p]) return;
    int mid = (l + r) >> 1;
    add(p << 1, mid - l + 1, tag[p]);
    add(p << 1 | 1, r - mid, tag[p]);
    tag[p] = 0;
}
void update(int p, int l, int r, int a, int b, ll v) {
    if (a <= l && r <= b) return add(p, r - l + 1, v);
    down(p, l, r);
    int mid = (l + r) >> 1;
    if (a <= mid) update(p << 1, l, mid, a, b, v);
    if (b > mid) update(p << 1 | 1, mid + 1, r, a, b, v);
    s[p] = s[p << 1] + s[p << 1 | 1];
}
ll query(int p, int l, int r, int a, int b) {
    if (a <= l && r <= b) return s[p];
    down(p, l, r);
    int mid = (l + r) >> 1;
    ll ans = 0;
    if (a <= mid) ans += query(p << 1, l, mid, a, b);
    if (b > mid) ans += query(p << 1 | 1, mid + 1, r, a, b);
    return ans;
}

int main() {
    scanf("%d%d", &n, &m);
    for (int i = 1; i <= n; i++) {
        int x;
        scanf("%d", &x);
        update(1, 1, n, i, i, x);
    }
    while (m--) {
        int op, a, b, v;
        scanf("%d%d%d", &op, &a, &b);
        if (op == 1) {
            scanf("%d", &v);
            update(1, 1, n, a, b, v);
        } else {
            printf("%lld\n", query(1, 1, n, a, b));
        }
    }
}
