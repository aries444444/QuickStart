# 哈密顿方程与正则变换

## 勒让德变换

由 $p_i=\partial L/\partial\dot q_i$ 解出速度。若速度的二阶偏导矩阵可逆，这一步局部可行。定义 $H(q,p,t)=\sum_i p_i\dot q_i-L$，代入速度后取全微分。含 $d\dot q_i$ 的两项抵消，再用欧拉拉格朗日方程得
$$dH=\sum_i(\dot q_i\,dp_i-\dot p_i\,dq_i)-\frac{\partial L}{\partial t}\,dt.$$
比较独立微分的系数得到哈密顿正则方程
$$\dot q_i=\frac{\partial H}{\partial p_i},\qquad \dot p_i=-\frac{\partial H}{\partial q_i}.$$
沿轨道 $dH/dt=\partial H/\partial t$。当动能是速度的二次齐次式、势能只依赖位置时，$H=T+V$。共轭动量由求导定义，不能一概写成质量乘速度。

## 相空间与刘维尔定理

有 $n$ 个自由度时，初态由相空间中的点 $(q,p)$ 给定。对光滑的 $H$，相流散度为
$$\sum_i\left(\frac{\partial\dot q_i}{\partial q_i}+\frac{\partial\dot p_i}{\partial p_i}\right)=\sum_i(H_{p_iq_i}-H_{q_ip_i})=0.$$
故随相流运动的区域体积不变，概率密度沿轨道保持原值。即使 $H$ 显含时间，这一结论仍成立。相空间中的区域可以拉长，投影到坐标轴上的长度不必守恒。

## 泊松括号与正则性

定义
$$\{f,g\}=\sum_i\left(\frac{\partial f}{\partial q_i}\frac{\partial g}{\partial p_i}-\frac{\partial f}{\partial p_i}\frac{\partial g}{\partial q_i}\right),\qquad \dot f=\partial_t f+\{f,H\}.$$
与时间无显式关系的量若与 $H$ 的泊松括号为零就守恒。正则变换保持基本括号 $\{Q_i,P_j\}=\delta_{ij}$，$\{Q_i,Q_j\}=\{P_i,P_j\}=0$。例如 $Q=aq,P=p/a$ 在常数 $a\ne0$ 时正则，若同时把坐标和动量加倍，括号变为 4。

## 作用量与角变量

一维周期轨道的作用量 $J=(2\pi)^{-1}\oint p\,dq$ 等于轨道围成的面积除以 $2\pi$。对谐振子 $H=p^2/(2m)+m\omega^2q^2/2$，等能椭圆的半轴分别是 $\sqrt{2mE}$ 与 $\sqrt{2E/(m\omega^2)}$。相乘即得 $J=E/\omega$。

取 $q=\sqrt{2J/(m\omega)}\sin\theta$，$p=\sqrt{2m\omega J}\cos\theta$。此时 $H=\omega J$，于是 $\dot J=0$，$\dot\theta=\omega$。多自由度可积系统在正则不变环面附近也可用一组作用量标记轨道所在的环面。
