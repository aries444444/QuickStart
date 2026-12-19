# 留数、实积分与零点计数

## 留数定理与计算

孤立奇点 $a$ 的留数为洛朗系数 $c_{-1}$。设 $\Gamma$ 为正向分段光滑简单闭曲线，$f$ 在曲线及内部的开邻域除内部有限个孤立奇点 $a_j$ 外全纯。挖去互不相交的小圆盘，内边界方向与外边界相反，故
$$\int_\Gamma f(z)\,dz=2\pi i\sum_j\operatorname{Res}_{a_j}f.$$
若 $a$ 为 $m$ 阶极点，展开 $(z-a)^m f(z)$ 得
$$\operatorname{Res}_a f=\frac1{(m-1)!}\left.\frac{d^{m-1}}{dz^{m-1}}\big[(z-a)^m f(z)\big]\right|_{z=a}.$$
例如 $e^z/z^3$ 在零点留数为 $1/2$。若 $g,h$ 全纯，$h(a)=0,\ h'(a)\ne0$，则 $g/h$ 在 $a$ 的留数为 $g(a)/h'(a)$。留数为零不能推出可去，如 $1/z^2$。

## 半圆路径与傅里叶积分

设 $b>0$。沿实轴从 $-R$ 到 $R$，再走上半圆，取 $R>b$。对 $1/(z^2+b^2)$，弧上积分模不超过 $\pi R/(R^2-b^2)$，内部只有 $ib$，留数为 $1/(2ib)$，故实线积分为 $\pi/b$。

加因子 $e^{itz}$ 后，$t>0$ 时上半平面有 $|e^{itz}|=e^{-t\operatorname{Im}z}$。若 函数 $g$ 在充分大的上半圆弧上连续，且 $M_R=\max_{\text{上半圆}}|g|\to0$，由对称性及 $0\le\theta\le\pi/2$ 时 $\sin\theta\ge2\theta/\pi$ 得约当引理的估计
$$\left|\int_{\text{上半圆}}e^{itz}g(z)\,dz\right|\le2RM_R\int_0^{\pi/2}e^{-2tR\theta/\pi}\,d\theta\le\frac{\pi M_R}{t}.$$
取 $g(z)=1/(z^2+b^2)$，留数多出因子 $e^{-bt}$。$t<0$ 时沿下半圆顺时针闭合，取实部合并得
$$\int_{-\infty}^\infty\frac{\cos(tx)}{x^2+b^2}\,dx=\frac{\pi}{b}e^{-b|t|}.$$
若实轴上有极点，须另算绕行小弧，不能把对称主值直接当作广义积分。

## 辐角原理与鲁歇定理

设 $f$ 在 $\Gamma$ 及内部的邻域亚纯，路径上无零点和极点。局部写成 $f=(z-a)^m u$，$u$ 全纯非零，极点取负阶数。则 $f'/f=m/(z-a)+u'/u$，故
$$\frac1{2\pi}\Delta_\Gamma\arg f=\frac1{2\pi i}\int_\Gamma\frac{f'}f\,dz=N-P,$$
其中零点数 $N$ 和极点数 $P$ 均计重数。若 $f,g$ 全纯且边界上 $|g|<|f|$，则 $f+sg$ 在 $0\le s\le1$ 间不穿过边界零点，上式连续且取整数，故 $f+g$ 与 $f$ 在内部零点数相同。单位圆上 $|z^5+1|\le2<|3z|$，所以 $z^5+3z+1$ 在单位圆内恰有一个零点。
