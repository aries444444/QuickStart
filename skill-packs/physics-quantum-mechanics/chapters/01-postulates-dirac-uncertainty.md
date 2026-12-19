# 态矢量、测量与不确定关系

## 态与表象

纯态用归一化右矢 $|\psi\rangle$ 表示，$\langle\psi|\psi\rangle=1$。整体乘 $e^{i\phi}$ 不影响测量概率。选正交归一完备基 $\{|n\rangle\}$，插入单位算符得
$$|\psi\rangle=\sum_n|n\rangle\langle n|\psi\rangle,\qquad \sum_n|\langle n|\psi\rangle|^2=1.$$
坐标表象下 $\psi(x)=\langle x|\psi\rangle$，区间 $[a,b]$ 内找到粒子的概率为 $\int_a^b|\psi(x)|^2\,dx$。连续谱中 $|\psi(x)|^2$ 是概率密度。

## 玻恩规则与时间演化

可观测量用自伴算符表示，有限维时对应厄米矩阵。设 $A=\sum_a aP_a$，$P_a$ 投影到本征值 $a$ 的整个子空间。玻恩规则给出 $p(a)=\langle\psi|P_a|\psi\rangle$，平均值 $\langle A\rangle=\sum_a a\,p(a)$。理想投影测量得到 $a$ 后，态为 $P_a|\psi\rangle/\sqrt{p(a)}$。有简并时，一次测量未必选定其中某个基矢。

封闭系统服从薛定谔方程 $i\hbar\partial_t|\psi\rangle=H|\psi\rangle$。若 $H$ 不显含时间，本征态只添相位 $e^{-iE_nt/\hbar}$。两个不同能量分量的相对相位随时间变化，叠加态的概率密度可以振荡。

## 对易子与涨落

记 $[A,B]=AB-BA$，$\delta A=A-\langle A\rangle$，$(\Delta A)^2=\langle(\delta A)^2\rangle$。对 $\delta A|\psi\rangle$ 与 $\delta B|\psi\rangle$ 用柯西施瓦茨不等式，将内积分成实部和虚部，得罗伯逊薛定谔不确定关系
$$(\Delta A)^2(\Delta B)^2\ge\frac14|\langle[A,B]\rangle|^2+\frac14|\langle\delta A\delta B+\delta B\delta A\rangle|^2.$$
取 $p=-i\hbar\partial_x$，由乘积求导得 $[x,p]=i\hbar$，故 $\Delta x\Delta p\ge\hbar/2$。这里的宽度指同样制备的态上各自测量的统计分散。

## 埃伦费斯特定理

对期望值求导，用薛定谔方程分别替换左、右矢的导数，
$$\frac{d\langle A\rangle}{dt}=\frac{1}{i\hbar}\langle[A,H]\rangle+\langle\partial_t A\rangle.$$
若 $H=p^2/(2m)+V(x)$，则 $d\langle x\rangle/dt=\langle p\rangle/m$，$d\langle p\rangle/dt=-\langle V'(x)\rangle$。谐振子受力对位置线性，波包中心严格满足经典运动方程。一般势下 $\langle V'(x)\rangle$ 未必等于 $V'(\langle x\rangle)$。
