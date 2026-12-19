# 空间曲线的曲率与挠率

## 用弧长作参数

设 $\alpha:I\to\mathbb R^3$ 三次连续可微，速度 $v(t)=\|\alpha'(t)\|$ 处处为正，称为正则曲线。选定起点 $t_0$，令

$$
s(t)=\int_{t_0}^t v(u)\,du,\qquad
\gamma(s)=\alpha(t(s)),\qquad
\frac{d}{ds}=\frac{1}{v}\frac{d}{dt}.
$$

由 $ds/dt=v>0$ 可反解 $t$。此时 $\|\gamma'(s)\|=1$，单位切向量 $T=\gamma'$ 满足 $\langle T',T\rangle=0$。一般参数下 $\alpha''=v'T+v^2\,dT/ds$，加速度的切向分量只反映速率的变化。

## 弗雷内标架与弗雷内–塞雷公式

以下撇号对弧长求导。曲率 $\kappa=\|T'\|$ 衡量单位弧长内切向量的转动。若 $\kappa>0$，取主法向量 $N=T'/\kappa$ 和副法向量 $B=T\times N$。挠率定义为 $\tau=-\langle B',N\rangle$，记录密切平面随弧长的转动。

对 $B=T\times N$ 求导可知 $B'$ 垂直于 $T$，又垂直于 $B$。再对标架各向量的内积求导，得到 Frenet–Serret 公式

$$
T'=\kappa N,\qquad N'=-\kappa T+\tau B,\qquad B'=-\tau N.
$$

在曲率处处为正的区间上，$\tau$ 恒为零等价于曲线落在固定平面内。此时 $B$ 为常向量，$\langle\gamma,B\rangle$ 也为常数。直线的曲率为零，以上构造无法选出主法向量。

## 从一般参数计算

改用对 $t$ 的导数。由 $\alpha'\times\alpha''=v^3\kappa B$ 得

$$
\kappa=\frac{\|\alpha'\times\alpha''\|}{\|\alpha'\|^3},
\qquad
\tau=\frac{\langle\alpha'\times\alpha'',\alpha'''\rangle}
{\|\alpha'\times\alpha''\|^2}.
$$

第二式用到 $\alpha'''$ 在 $B$ 方向的分量为 $v^3\kappa\tau$，分母须非零。取圆螺线 $\alpha(t)=(a\cos t,a\sin t,bt)$，其中 $a>0$。从 $t=0$ 起算，$s=t\sqrt{a^2+b^2}$，而 $\alpha'\times\alpha''=(ab\sin t,-ab\cos t,a^2)$。代入得

$$
\kappa=\frac{a}{a^2+b^2},\qquad \tau=\frac{b}{a^2+b^2}.
$$

令 $b=0$ 就得到半径为 $a$ 的圆。将 $b$ 换成 $-b$ 相当于关于水平面反射，曲率不变，挠率变号。

## 空间曲线基本定理

在区间上给定光滑函数 $\kappa>0$ 和 $\tau$，存在以弧长为参数的空间曲线以它们为曲率和挠率。指定一点的位置与该点的右手正交单位标架后，曲线唯一。因此一般情形下只差一个平移和一个保持定向的旋转。

证明时先解标架满足的线性常微分方程组。系数矩阵反对称，故标架始终正交归一，定向由连续性保持。再积分 $\gamma(s)=\gamma(s_0)+\int_{s_0}^s T(u)\,du$ 即得曲线。只给曲率则不能恢复空间曲线，例如单位圆与 $a=b=1/2$ 的螺线曲率都为 1。
