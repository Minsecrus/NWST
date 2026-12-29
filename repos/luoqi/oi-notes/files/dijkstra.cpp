// 堆优化 dijkstra。边权不能有负的
#include <cstdio>
#include <cstring>
#include <queue>
#include <vector>
using namespace std;
typedef long long ll;
const int N = 100005;
vector<pair<int, int> > g[N];
ll d[N];
bool vis[N];

int main() {
    int n, m, s;
    scanf("%d%d%d", &n, &m, &s);
    while (m--) {
        int u, v, w;
        scanf("%d%d%d", &u, &v, &w);
        g[u].push_back(make_pair(v, w));
    }
    memset(d, 0x3f, sizeof d);
    priority_queue<pair<ll, int> > q;
    q.push(make_pair(d[s] = 0, s));
    while (!q.empty()) {
        int u = q.top().second;
        q.pop();
        if (vis[u]) continue;
        vis[u] = true;
        for (size_t i = 0; i < g[u].size(); i++) {
            int v = g[u][i].first, w = g[u][i].second;
            if (d[v] > d[u] + w) {
                d[v] = d[u] + w;
                q.push(make_pair(-d[v], v));
            }
        }
    }
    for (int i = 1; i <= n; i++) printf("%lld ", d[i]);
}
