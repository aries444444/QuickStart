# 测地线与高斯–博内定理

## 沿曲面求导

沿曲面上的曲线 $\gamma(t)$ 给定切向量场 $V(t)$。空间导数可能有法向分量，把它正交投影到切平面，得到协变导数

$$
\frac{DV}{dt}=V'-\langle V',N\rangle N.
$$

若 $DV/dt=0$，称 $V$ 沿曲线平行。给定初值，这个方程唯一确定沿指定路径的平行移动。两个平行场的内积不变，因为求导时两个空间导数都沿法向。路径改变时，终点处的向量可能不同。

速度场自身平行的曲线叫测地线，即 $D\dot\gamma/dt=0$。它的速率恒定，加速度只沿法向。球面上匀速大圆的加速度指向球心，故是测地线。非赤道的纬圈加速度指向地轴，含有切向分量。测地线的充分短小段最短，沿大圆走过半圈后就有更短的弧连接两端。

## 从度量写出测地线方程

设坐标为 $x^1,x^2$，记 $X_i=\partial_i X$，$g_{ij}=\langle X_i,X_j\rangle$，逆矩阵的元素为 $g^{ij}$。下式对重复的上下指标求和。把 $\partial_i X_j$ 的切向部分写成 $\Gamma^k_{ij}X_k$。对 $g_{ij}$ 求偏导并轮换指标，得克里斯托费尔符号

$$
\Gamma^k_{ij}=\frac12 g^{k\ell}
(\partial_i g_{j\ell}+\partial_j g_{i\ell}-\partial_\ell g_{ij}).
$$

将 $V=V^j X_j$ 代入协变导数，再取 $V=\dot\gamma$，分别得到

$$
\left(\frac{DV}{dt}\right)^k=\dot V^k+\Gamma^k_{ij}\dot x^i V^j,\qquad
\ddot x^k+\Gamma^k_{ij}\dot x^i\dot x^j=0.
$$

在平面极坐标中，$r>0$ 且 $ds^2=dr^2+r^2d\theta^2$。非零项为 $\Gamma^r_{\theta\theta}=-r$ 与 $\Gamma^\theta_{r\theta}=\Gamma^\theta_{\theta r}=1/r$。方程化为 $\ddot r-r\dot\theta^2=0$ 和 $(r^2\dot\theta)'=0$。平面曲率为零，这些系数却不全为零，可见它们依赖坐标。

## 测地三角形的内角和

给曲面选定法向 $N$，沿区域的正向边界行走时区域在左侧。光滑边上用弧长作参数，单位切向量为 $T$，有向测地曲率为 $k_g=\langle DT/ds,N\times T\rangle$。在角点记从入边切向到出边切向的有向外角为 $\varepsilon_j$，左转为正。

若紧区域 $D$ 同胚于闭圆盘，边界分段光滑且各段正则，局部高斯–博内公式为

$$
\int_D K\,dA+\int_{\partial D}k_g\,ds+\sum_j\varepsilon_j=2\pi.
$$

测地三角形各边的 $k_g=0$，逐角代入 $\varepsilon_j=\pi-\alpha_j$，得到 $\alpha_1+\alpha_2+\alpha_3-\pi=\int_D K\,dA$。半径为 $R$ 的球面被三个坐标平面分成八块。每块有三个直角，角盈为 $\pi/2$，恰等于面积 $4\pi R^2/8$ 乘以 $1/R^2$。

## 从三角剖分到整体公式

对紧致定向无边界曲面 $M$ 作光滑三角剖分，顶点数、边数、面数分别记为 $V,E,F$。各面正向走过公共边时方向相反，测地曲率积分抵消。每个顶点周围内角之和为 $2\pi$，所以全部外角之和为 $3\pi F-2\pi V$。相加并用 $3F=2E$，得到整体高斯–博内定理

$$
\int_M K\,dA=2\pi V-\pi F=2\pi\chi(M),\qquad \chi(M)=V-E+F.
$$

这里 $\chi$ 是欧拉示性数。球面上 $\chi=2$，总曲率为 $4\pi$。环面上 $\chi=0$，总曲率为零，仍可有正曲率区和负曲率区。对有边界的曲面，须保留边界积分和角点项。
