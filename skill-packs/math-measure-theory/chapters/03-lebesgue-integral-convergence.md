# 勒贝格积分与极限定理

## 从简单函数到一般函数

非负简单函数 $s=\sum_{j=1}^m a_j\mathbf1_{E_j}$ 的各 $E_j$ 可测且两两不交，定义 $\int s\,d\mu=\sum_j a_j\mu(E_j)$，约定 $0\cdot\infty=0$。把两种表示按交集加细，有限可加性保证结果相同。对非负可测函数定义
$$\int f\,d\mu=\sup\left\{\int s\,d\mu:0\le s\le f,\ s\text{ 为简单函数}\right\}.$$
若积分为零，则 $\mu(f>1/k)\le k\int f\,d\mu=0$，取可数并得 $f=0$ 几乎处处。

令 $f^+=\max(f,0),\ f^-=\max(-f,0)$。两部分积分至少一个有限时，可定义 $\int f=\int f^+-\int f^-$。二者都有限等价于 $\int|f|<\infty$，此时称可积。实线上 $f(x)=x$ 在每个 $[-R,R]$ 上积分为零，正负部分在全线上却都积分无穷。

## 单调收敛与法图引理

若 $0\le f_n\uparrow f$ 几乎处处，各项可测，则 $\int f_n\uparrow\int f$，允许无穷。由单调性只须证下界。取简单函数 $0\le s\le f$ 与 $0<c<1$，在 $E_n=\{f_n\ge cs\}$ 上有
$$\int f_n\ge c\int_{E_n}s,\qquad \lim_{n\to\infty}c\int_{E_n}s=c\int s.$$
因忽略公共零集后 $E_n\uparrow X$，末步只用各水平集的测度从下连续。令 $c\uparrow1$ 再对 $s$ 取上确界。分别取两个非负函数的递增简单逼近并相加，即可把积分的可加性推广到非负函数。

对非负可测列，$g_n=\inf_{k\ge n}f_k\uparrow\liminf f_n$ 且 $\int g_n\le\inf_{k\ge n}\int f_k$，故
$$\int\liminf f_n\le\liminf\int f_n.$$
这是法图引理。$[0,1]$ 上 $f_n=n\mathbf1_{(0,1/n)}$ 处处趋零，积分恒为 1，严格不等号确能出现。

## 控制收敛与黎曼积分

设可测实函数 $f_n\to f$ 几乎处处，$f$ 可测，且有同一 $g\in L^1$ 使 $|f_n|\le g$ 几乎处处。于是 $|f|\le g$ 几乎处处。对 $2g-|f_n-f|$ 用法图引理，消去有限的 $2\int g$ 得 $\limsup\int|f_n-f|\le0$，故积分收敛。上例说明只控制各项积分不够。

在 $[a,b]$ 上黎曼可积的有界函数勒贝格可积，积分相同。取上下和之差趋零的逐次加细分割，除去可数个分点，上下阶梯函数单调夹逼，两极限之差积分为零。由完备性得中间函数可测，再夹逼积分。反之 $[0,1]$ 上 $\mathbf1_{\mathbb Q}$ 勒贝格积分为零，黎曼上和却恒为 1。
